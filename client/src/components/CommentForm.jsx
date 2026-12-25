import T from 'prop-types';
import { useState } from 'react';
import { commentLimit } from '../../../shared/comments.js';
import { Textarea } from './ui/textarea';
import { Button } from './ui/button';

// onSend throws with a readable message when the comment was not saved.
export default function CommentForm({ label, name, initial = '', action, busyAction = 'Posting…', placeholder, disabled = false, autoFocus = false, onSend, onCancel }) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (!text.trim() || busy || disabled) return;
    setBusy(true);
    setError('');
    try {
      await onSend(text.trim());
      setText('');
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  return <form className="form-stack" onSubmit={submit}>
    <label>{label}<Textarea aria-label={name} value={text} placeholder={placeholder} maxLength={commentLimit} rows={4}
      autoFocus={autoFocus} onChange={event => setText(event.target.value)} /></label>
    {error && <p role="alert" className="field-error">{error}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <Button disabled={disabled || busy || !text.trim()}>{busy ? busyAction : action}</Button>
      {onCancel && <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>}
      <span className="text-sm text-muted-foreground">{(commentLimit - text.length).toLocaleString('en')} characters left</span>
    </div>
  </form>;
}

CommentForm.propTypes = { label:T.string, name:T.string.isRequired, initial:T.string, action:T.string.isRequired, busyAction:T.string,
  placeholder:T.string, disabled:T.bool, autoFocus:T.bool, onSend:T.func.isRequired, onCancel:T.func };
