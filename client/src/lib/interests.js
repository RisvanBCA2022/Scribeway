import { useEffect, useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';
import { cleanInterests, hasInterests, noInterests } from '../../../shared/interests.js';

export { hasInterests };
const storageKey = 'scribeway-interests', unsavedKey = 'scribeway-interests-unsaved', endpoint = '/api/user/interests';
const stored = key => { try { return localStorage.getItem(key); } catch { return null; } };
function store(key, value) {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* Keep the choice for this page. */ }
}
function read() { try { return cleanInterests(JSON.parse(stored(storageKey))); } catch { return noInterests; } }

let state = { interests:read(), sync:'local' }, syncedFor = null, changes = 0, queue = Promise.resolve();
const listeners = new Set();
function set(next) { state = { ...state, ...next }; listeners.forEach(listener => listener()); }

// One request at a time, so an earlier choice cannot land last.
function save(account) {
  const turn = changes;
  store(unsavedKey, account);
  set({ sync:'saving' });
  queue = queue.then(async () => {
    if (turn !== changes || syncedFor !== account) return;
    let saved = false;
    try { saved = (await fetch(endpoint, { method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify(state.interests) })).ok; }
    catch { /* The unsaved marker retries on the next visit. */ }
    if (turn !== changes || syncedFor !== account) return;
    if (saved) store(unsavedKey, null);
    set({ sync:saved ? 'saved' : 'failed' });
  });
}
async function load(account) {
  syncedFor = account;
  if (stored(unsavedKey) === account) return save(account);
  const before = changes;
  try {
    const response = await fetch(endpoint);
    if (!response.ok) return;
    const { interests } = await response.json();
    // A choice made while this was loading is newer than the account copy.
    if (syncedFor !== account || changes !== before) return;
    if (!interests) { if (hasInterests(state.interests)) save(account); return; }
    store(storageKey, JSON.stringify(interests));
    set({ interests:cleanInterests(interests), sync:'saved' });
  } catch { /* Keep using the copy in this browser. */ }
}

export function useInterests() {
  const account = useSelector(root => root.user.currentUser?._id) || null;
  const current = useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener); }, () => state);
  useEffect(() => {
    if (!account) { syncedFor = null; if (state.sync !== 'local') set({ sync:'local' }); }
    else if (syncedFor !== account) load(account);
  }, [account]);
  return { ...current, toggle(kind, value) {
    const list = state.interests[kind];
    changes += 1;
    const interests = cleanInterests({ ...state.interests, [kind]:list.includes(value) ? list.filter(item => item !== value) : [...list, value] });
    store(storageKey, JSON.stringify(interests));
    set({ interests });
    if (account) save(account);
  } };
}
