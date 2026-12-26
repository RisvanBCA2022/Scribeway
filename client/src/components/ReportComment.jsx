import T from 'prop-types';
import { useState } from 'react';
import { reportReasons } from '../../../shared/comments.js';
import PopupDialog from './PopupDialog';
import { Button } from './ui/button';

export default function ReportComment({ id, name, onClose, onReported }) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/comment/report/' + id, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ reason, details }) });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || 'Could not send your report.');
      onReported();
    } catch (failure) { setError(failure.message); setBusy(false); }
  }
  return <PopupDialog title={'Report ' + name + '’s comment'} onClose={onClose}>
    <fieldset className="choice-group" disabled={busy}><legend>What is wrong with it?</legend>
      <div className="choice-row">{Object.entries(reportReasons).map(([key, label]) => <label className="choice" key={key}>
        <input type="radio" name="report-reason" value={key} checked={reason === key} onChange={() => setReason(key)} /><span>{label}</span></label>)}</div></fieldset>
    <label>Anything to add? (optional)<input name="report-details" value={details} maxLength={300} disabled={busy} onChange={event => setDetails(event.target.value)} />
      <small>Only the site owner sees this. The writer is not told who reported them.</small></label>
    {error && <p role="alert" className="field-error">{error}</p>}
    <div><Button type="button" disabled={busy || !reason} onClick={send}>{busy ? 'Sending…' : 'Send report'}</Button></div>
  </PopupDialog>;
}
ReportComment.propTypes = { id:T.string.isRequired, name:T.string.isRequired, onClose:T.func.isRequired, onReported:T.func.isRequired };
