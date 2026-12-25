import T from 'prop-types';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { PreferencesContext, applyPreferences, cleanPreferences, darkQuery, markUnsaved, readPreferences,
  storePreferences, unsavedAccount } from '@/lib/preferences';

const endpoint = '/api/user/preferences';

export default function PreferencesProvider({ children }) {
  const account = useSelector(state => state.user.currentUser?._id) || null;
  const [preferences, setPreferences] = useState(readPreferences);
  const [sync, setSync] = useState('local');
  const current = useRef(preferences);
  const activeAccount = useRef(account);
  const changes = useRef(0);
  const saves = useRef(0);
  const queue = useRef(Promise.resolve());

  useLayoutEffect(() => {
    applyPreferences(preferences);
    if (preferences.theme !== 'system') return;
    const device = window.matchMedia(darkQuery);
    const follow = () => applyPreferences(preferences);
    device.addEventListener('change', follow);
    return () => device.removeEventListener('change', follow);
  }, [preferences]);

  const update = useCallback(next => {
    current.current = next;
    storePreferences(next);
    setPreferences(next);
  }, []);

  // Send one request at a time so an earlier choice cannot land last.
  const save = useCallback(owner => {
    const turn = ++saves.current;
    markUnsaved(owner);
    setSync('saving');
    queue.current = queue.current.then(async () => {
      if (turn !== saves.current || activeAccount.current !== owner) return;
      let saved = false;
      try {
        const response = await fetch(endpoint, { method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify(current.current) });
        saved = response.ok;
      } catch { /* The unsaved marker retries on the next visit. */ }
      if (turn !== saves.current || activeAccount.current !== owner) return;
      if (saved) markUnsaved(null);
      setSync(saved ? 'saved' : 'failed');
    });
  }, []);

  useEffect(() => {
    activeAccount.current = account;
    setSync('local');
    if (!account) return;
    if (unsavedAccount() === account) { save(account); return; }
    const controller = new AbortController();
    const before = changes.current;
    async function load() {
      try {
        const response = await fetch(endpoint, { signal:controller.signal });
        if (!response.ok) return;
        const { preferences:remote } = await response.json();
        // A choice made while this was loading is newer than the account copy.
        if (controller.signal.aborted || changes.current !== before) return;
        if (!remote) return save(account);
        update(cleanPreferences(remote));
        setSync('saved');
      } catch { /* Keep using the copy in this browser. */ }
    }
    load();
    return () => controller.abort();
  }, [account, save, update]);

  const value = useMemo(() => ({
    preferences, sync,
    setPreference(key, choice) {
      changes.current += 1;
      update(cleanPreferences({ ...current.current, [key]:choice }));
      if (account) save(account);
    },
  }), [preferences, sync, account, save, update]);

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

PreferencesProvider.propTypes = { children:T.node };
