import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { updateSuccess } from '@/redux/user/userSlice';
import { useSite } from '@/lib/site';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';

export default function WriteForUs() {
  const { name } = useSite();
  const dispatch = useDispatch();
  const request = useSelector(state => state.user.currentUser.writeRequest);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(method, body) {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/user/write-request', { method, headers:{'Content-Type':'application/json'}, body:body && JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Could not send this. Try again.');
      dispatch(updateSuccess(data));
      setMessage('');
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  const alert = error && <p role="alert" className="field-error">{error}</p>;

  if (request?.state === 'waiting') return <section className="site-settings form-stack">
    <p role="status"><strong>Your request is waiting for the owner.</strong> When it is approved, New article appears in this menu.</p>
    <blockquote className="request-message">{request.message}</blockquote>
    {alert}
    <div><Button type="button" variant="outline" disabled={busy} onClick={() => send('DELETE')}>Withdraw request</Button></div>
  </section>;
  if (request?.state === 'declined') return <section className="site-settings">
    <p>Your last request was not accepted. You can ask again from {new Date(request.retryAt).toLocaleDateString()}.</p>
  </section>;
  return <form className="site-settings form-stack" onSubmit={event => { event.preventDefault(); if (!busy) send('POST', { message }); }}>
    <p>Want to write for {name}? Tell the owner what you would like to write about. The owner reviews your posts before they go live.</p>
    <label>Your message<Textarea name="message" required rows={5} maxLength={500} value={message} disabled={busy} onChange={event => setMessage(event.target.value)} />
      <small>Up to 500 characters. Links to things you have written help. Only the owner sees this and your email address.</small></label>
    {alert}
    <div><Button disabled={busy || !message.trim()}>{busy ? 'Sending…' : 'Send request'}</Button></div>
  </form>;
}
