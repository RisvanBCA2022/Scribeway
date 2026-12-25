import { useEffect, useMemo, useRef, useState } from 'react';

// Ticks are kept per account in this browser. "unsent" holds the changes the
// account copy does not have yet, so a failed save is sent again later.
const storageKey = account => 'scribeway-progress:' + (account || 'guest');
const memory = {};
function readAll(account) {
  const key = storageKey(account);
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    return {};
  } catch { return memory[key] || {}; }
}
function writeAll(account, entries) {
  const key = storageKey(account);
  memory[key] = entries;
  try {
    if (Object.keys(entries).length) localStorage.setItem(key,JSON.stringify(entries));
    else localStorage.removeItem(key);
  } catch { /* Keep the ticks until this page closes. */ }
}
function readEntry(account, id) {
  const saved = readAll(account)[id];
  return { ...saved, done:Array.isArray(saved?.done) ? saved.done : [], unsent:{ ...saved?.unsent } };
}
function writeEntry(account, id, entry) {
  const entries = readAll(account);
  if (entry) entries[id] = entry; else delete entries[id];
  writeAll(account,entries);
}
const applyUnsent = (done, unsent) => {
  const next = new Set(done);
  for (const [id,checked] of Object.entries(unsent)) next[checked ? 'add' : 'delete'](id);
  return [...next];
};

async function request(path = '', options) {
  const response = await fetch('/api/user/progress' + path,options);
  if (!response.ok) throw Object.assign(new Error('Progress unavailable.'),{status:response.status});
  return response.json();
}

// Ticks made before signing in join the account once.
function claimGuest(account, only) {
  for (const [id,guest] of Object.entries(readAll(null))) {
    if ((only && id !== only) || !Array.isArray(guest?.done)) continue;
    const entry = readEntry(account,id);
    const unsent = { ...entry.unsent, ...Object.fromEntries(guest.done.map(item => [item,true])) };
    writeEntry(account,id,{ ...guest, done:applyUnsent(entry.done,unsent), unsent });
    writeEntry(null,id,null);
  }
}

async function sendUnsent(account, id, keepalive = false) {
  const { unsent, total } = readEntry(account,id);
  const items = Object.entries(unsent);
  if (!items.length) return;
  await request('/' + id,{ method:'PUT', keepalive, headers:{'Content-Type':'application/json'}, body:JSON.stringify({ total,
    add:items.filter(([,checked]) => checked).map(([item]) => item),
    remove:items.filter(([,checked]) => !checked).map(([item]) => item) }) });
  // Keep anything ticked again while the request was on its way.
  const latest = readEntry(account,id);
  for (const [item,checked] of items) if (latest.unsent[item] === checked) delete latest.unsent[item];
  writeEntry(account,id,latest);
}

export function useChecklist(post, checklists, account) {
  const items = useMemo(() => checklists.flat(),[checklists]);
  const [done,setDone] = useState(() => new Set(readEntry(account,post._id).done));
  const [failed,setFailed] = useState(false);
  const change = useRef(() => {});
  const { _id:id, slug, title } = post;

  useEffect(() => {
    if (!items.length || !id) return;
    let active = true, loaded = !account, sending = false, timer;
    const show = entry => { if (active) setDone(new Set(entry.done)); };
    async function send() {
      clearTimeout(timer);
      if (!account || !loaded || sending) return;
      sending = true;
      try {
        await sendUnsent(account,id);
        if (active) setFailed(false);
        if (active && Object.keys(readEntry(account,id).unsent).length) timer = setTimeout(send,600);
      } catch { if (active) setFailed(true); }
      finally { sending = false; }
    }
    change.current = changes => {
      const entry = readEntry(account,id);
      const unsent = { ...entry.unsent, ...changes };
      const next = { slug, title, total:items.length, at:Date.now(), done:applyUnsent(entry.done,unsent), unsent:account ? unsent : {} };
      if (!account && !next.done.length) writeEntry(null,id,null);
      else writeEntry(account,id,next);
      show(next);
      clearTimeout(timer);
      timer = setTimeout(send,600);
    };
    async function load() {
      claimGuest(account,id);
      show(readEntry(account,id));
      try {
        const remote = await request('/' + id);
        const entry = readEntry(account,id);
        const next = { ...entry, slug, title, total:items.length, done:applyUnsent(remote.done,entry.unsent) };
        writeEntry(account,id,next.done.length || Object.keys(next.unsent).length ? next : null);
        show(next);
      } catch { if (active) setFailed(true); }
      loaded = true;
      send();
    }
    if (account) load(); else show(readEntry(null,id));
    // Send the last tick when the page closes before the timer runs.
    const leave = () => { if (account && loaded) sendUnsent(account,id,true).catch(() => {}); };
    const other = event => { if (event.key === storageKey(account)) show(readEntry(account,id)); };
    window.addEventListener('pagehide',leave);
    window.addEventListener('storage',other);
    return () => {
      active = false;
      clearTimeout(timer);
      leave();
      change.current = () => {};
      window.removeEventListener('pagehide',leave);
      window.removeEventListener('storage',other);
    };
  },[account,id,slug,title,items]);

  return { done, failed, items,
    tick:(item,checked) => change.current({[item]:checked}),
    clear:() => change.current(Object.fromEntries([...done].map(item => [item,false]))) };
}

export async function unfinishedGuides(account) {
  if (!account) return Object.entries(readAll(null)).map(([_id,entry]) => ({ ...entry, _id, done:entry?.done?.length }))
    .filter(guide => guide.slug && guide.title && guide.done > 0 && guide.done < guide.total)
    .sort((a,b) => b.at - a.at).slice(0,3);
  claimGuest(account);
  for (const [id,entry] of Object.entries(readAll(account))) {
    if (!Object.keys(entry?.unsent || {}).length) continue;
    // A removed post can no longer keep progress. Other failures are tried again later.
    await sendUnsent(account,id).catch(error => { if (error.status === 404) writeEntry(account,id,null); });
  }
  const { guides } = await request();
  return guides.filter(guide => guide.done < guide.total).slice(0,3);
}
