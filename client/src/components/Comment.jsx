import T from 'prop-types';
import { ThumbsUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { displayDate } from '@/lib/article';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { Textarea } from './ui/textarea';
import { Button } from './ui/button';
import ConfirmRemoval from './ConfirmRemoval';

export default function Comment({ comment, onLike, onEdit, onDelete }) {
  const currentUser = useSelector(state => state.user.currentUser);
  const [user, setUser] = useState(null);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(comment.content);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const liked = Boolean(currentUser && comment.likes?.includes(currentUser._id));

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/user/' + comment.userId, { signal: controller.signal });
        if (response.ok) setUser(await response.json());
      } catch {
        // The comment can still be read when its author's profile is unavailable.
      }
    }
    load();
    return () => controller.abort();
  }, [comment.userId]);

  async function save(event) {
    event.preventDefault();
    if (!text.trim() || saving) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/comment/editcomment/' + comment._id, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: text }),
      });
      if (!response.ok) throw new Error((await response.json()).message || 'Could not save your changes.');
      setEditing(false);
      onEdit(text);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="comment-card">
      <header className="flex flex-wrap items-center gap-2 text-sm mb-2">
        <Avatar className="h-8 w-8"><AvatarImage src={user?.profilePicture} alt="" />
          <AvatarFallback>{user?.username?.slice(0, 1).toUpperCase() || 'S'}</AvatarFallback></Avatar>
        <strong>{user?.username || 'Reader'}</strong>
        <time className="text-muted-foreground" dateTime={comment.createdAt}>{displayDate(comment.createdAt)}</time>
      </header>
      {editing ? <form className="form-stack" onSubmit={save}>
        <Textarea aria-label="Edit comment" rows={3} maxLength={200} value={text} onChange={event => setText(event.target.value)} />
        {error && <p role="alert" className="field-error">{error}</p>}
        <div className="flex flex-wrap gap-2"><Button disabled={saving || !text.trim()}>{saving ? 'Saving…' : 'Save comment'}</Button>
          <Button type="button" variant="outline" disabled={saving} onClick={() => setEditing(false)}>Cancel</Button></div>
      </form> : <>
        <p>{comment.content}</p>
        <div className="comment-actions">
          <button type="button" className="icon-action" aria-label="Like comment" aria-pressed={liked} onClick={() => onLike(comment._id)}><ThumbsUp size={17} /></button>
          {comment.numberOfLikes > 0 && <span className="text-muted-foreground">{comment.numberOfLikes} {comment.numberOfLikes === 1 ? 'like' : 'likes'}</span>}
          {currentUser?._id === comment.userId && <>
            <button type="button" className="text-action" onClick={() => {
              setText(comment.content); setError(''); setEditing(true);
            }}>Edit</button>
            <ConfirmRemoval entity="comment" name={comment.content} endpoint={'/api/comment/deletecomment/' + comment._id} onRemoved={onDelete} />
          </>}
        </div>
      </>}
    </article>
  );
}

Comment.propTypes = { comment: T.shape({ _id:T.string, content:T.string, likes:T.arrayOf(T.string), userId:T.string, createdAt:T.string, numberOfLikes:T.number }).isRequired, onLike:T.func, onEdit:T.func, onDelete:T.func };
