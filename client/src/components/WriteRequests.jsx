import { useEffect, useState } from 'react';
import { Button } from './ui/button';
import Loading from '@/components/Loading';

export default function WriteRequests() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/user/write-requests', { signal:controller.signal })
      .then(response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(setData)
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [retry]);

  async function decide(person, approve) {
    if (!approve && !window.confirm('Decline ' + person.username + '? They can ask again in 30 days.')) return;
    setBusy(person._id); setError(''); setNotice('');
    try {
      const response = await fetch(approve ? '/api/user/creator/' + person._id : '/api/user/write-requests/' + person._id + '/decline',
        { method:approve ? 'PUT' : 'POST', headers:{'Content-Type':'application/json'}, body:approve ? JSON.stringify({ approved:true }) : undefined });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || 'Could not save your decision.');
      setNotice(approve ? person.username + ' can now write. Their posts wait for your review.' : 'Declined ' + person.username + '.');
      window.dispatchEvent(new Event('scribeway:queues'));
    } catch (reason) { setError(reason.message); }
    finally { setBusy(''); setRetry(value => value + 1); }
  }

  return <section>
    <p role="status" className={notice ? 'field-success' : undefined}>{notice}</p>
    {error && <p role="alert" className="field-error">{error}</p>}
    {failed ? <p role="alert">Could not load requests. <button className="text-action" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>Try again</button></p>
      : !data ? <Loading label="Loading requests" shape="rows" />
      : !data.requests.length ? <p>No one is waiting to write.</p>
      : <><ul className="request-list">{data.requests.map(person => <li key={person._id}>
        <h2>{person.username}</h2>
        <p><small>{person.email} · joined {new Date(person.createdAt).toLocaleDateString()} · asked {new Date(person.askedAt).toLocaleDateString()}</small></p>
        <blockquote className="request-message">{person.message}</blockquote>
        <div className="flex flex-wrap gap-3">
          <Button type="button" disabled={Boolean(busy)} aria-label={'Approve ' + person.username} onClick={() => decide(person, true)}>Approve</Button>
          <Button type="button" variant="outline" disabled={Boolean(busy)} aria-label={'Decline ' + person.username} onClick={() => decide(person, false)}>Decline</Button>
        </div>
      </li>)}</ul>
      {data.total > data.requests.length && <p>Showing the oldest {data.requests.length} of {data.total}. More appear as you answer these.</p>}</>}
  </section>;
}
