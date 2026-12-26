import T from 'prop-types';
import { useState } from 'react';
import { Button } from './ui/button';

// Shown to the owner on a waiting post. Neither button is a submit button, so
// pressing Enter in the editor can never approve a post.
export default function ReviewDecision({ live, dirty, busy, onApprove, onSendBack }) {
  const [note,setNote] = useState('');
  return <section className="notice form-stack" aria-labelledby="review-title">
    <h3 id="review-title">{live ? 'Edits waiting for your review' : 'Waiting for your review'}</h3>
    <Button type="button" disabled={busy} onClick={event=>onApprove(event.currentTarget.form)}>{live ? 'Approve and update' : 'Approve and publish'}</Button>
    <label>Note to the writer
      <textarea name="reviewNote" rows={3} maxLength={1000} value={note} disabled={busy} onChange={event=>setNote(event.target.value)}/>
      <small>{dirty ? 'You have unsaved changes. Save them before sending this back.' : 'Needed to send it back. Only the writer sees it.'}</small>
    </label>
    <Button type="button" variant="outline" disabled={busy || dirty || !note.trim()} onClick={()=>onSendBack(note)}>Send back</Button>
  </section>;
}

ReviewDecision.propTypes = { live:T.bool, dirty:T.bool, busy:T.bool, onApprove:T.func.isRequired, onSendBack:T.func.isRequired };
