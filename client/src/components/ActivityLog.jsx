import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Loading from '@/components/Loading';

const filters = { all:'All activity', article:'Articles', creator:'Creator access', comment:'Moderation', site:'Site settings' };
const actions = {
  created:'Created draft', published:'Published article', scheduled:'Scheduled publication',
  archived:'Archived article', unpublished:'Moved to draft', updated:'Edited article',
  granted:'Granted access', revoked:'Revoked access', edited:'Edited comment',
  submitted:'Submitted for review', returned:'Sent back', trusted:'Allowed direct publishing', reviewed:'Required review', declined:'Declined write request', kept:'Kept reported comment'
};

export default function ActivityLog() {
  const [kind,setKind] = useState('all');
  const [events,setEvents] = useState([]);
  const [before,setBefore] = useState(null);
  const [next,setNext] = useState(null);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState(false);
  const [retry,setRetry] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    async function load() {
      try {
        const query = new URLSearchParams();
        if (before) query.set('before',before);
        if (kind !== 'all') query.set('kind',kind);
        const response = await fetch('/api/user/activity?'+query,{signal:controller.signal});
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        setEvents(previous=>before ? [...previous,...data.events] : data.events);
        setNext(data.next);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    load();
    return ()=>controller.abort();
  },[kind,before,retry]);
  return <section aria-label="Recent publication activity">
    <p className="mb-4">Last 90 days. Names and titles reflect the current records.</p>
    <div role="group" aria-label="Filter activity" className="filter-list">
      {Object.entries(filters).map(([key,label])=><button key={key} aria-pressed={kind===key}
        className="filter-chip" onClick={()=>{
          if (kind===key) return;
          setBusy(true); setEvents([]); setBefore(null); setNext(null); setError(false); setKind(key);
        }}>{label}</button>)}
    </div>
    {events.length>0 && <div className="table-scroll" tabIndex={0} role="region" aria-label="Publication activity table">
      <table><thead><tr>{['When','By','Action','Record'].map(header=><th key={header} scope="col">{header}</th>)}</tr></thead>
        <tbody>{events.map(event=><tr key={event._id}>
          <td><time dateTime={event.time}>{new Date(event.time).toLocaleString()}</time></td>
          <td>{event.actorName || 'Former account'}</td>
          <td>{event.kind==='site' ? 'Changed settings' : actions[event.action] || (event.kind==='article' ? 'Deleted article' : 'Deleted comment')}</td>
          <td>{event.kind==='article' && event.targetName
            ? <Link to={'/update-post/'+event.target}>{event.targetName}</Link>
            : event.targetName || event.target}</td>
        </tr>)}</tbody>
      </table>
    </div>}
    {busy ? <Loading label="Loading activity" shape="rows" count={6} /> : error ? <p role="alert">Could not load activity. <button className="text-action"
      onClick={()=>{setBusy(true); setError(false); setRetry(value=>value+1);}}>Try again</button></p>
      : !events.length ? <p role="status">No matching activity in the last 90 days.</p>
      : next && <button className="text-action" onClick={()=>{setBusy(true); setBefore(next);}}>Load older activity</button>}
  </section>;
}
