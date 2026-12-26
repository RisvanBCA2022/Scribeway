import T from 'prop-types';
import { ThumbsUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { displayDate } from '@/lib/article';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import CommentForm from './CommentForm';
import ConfirmRemoval from './ConfirmRemoval';
import ReportComment from './ReportComment';

export default function Comment({ comment, onLike, onReply, onEdit, onDelete, onSignIn }) {
  const currentUser = useSelector(state => state.user.currentUser);
  const user = comment.author;
  const name = user?.username || 'Reader';
  const [editing, setEditing] = useState(false);
  const [replying, setReplying] = useState(false);
  const [reacting,setReacting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const replyButton = useRef(null);
  const liked = Boolean(currentUser && comment.likes?.includes(currentUser._id));

  if (comment.deleted) return <article className="comment-card comment-removed"><p>Comment removed</p></article>;

  async function save(content) {
    const response = await fetch('/api/comment/editcomment/' + comment._id, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content }),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || 'Could not save your changes.');
    setEditing(false);
    onEdit(content);
  }
  function closeReply() {
    setReplying(false);
    replyButton.current?.focus();
  }

  return (
    <article className="comment-card">
      <header className="flex flex-wrap items-center gap-2 text-sm mb-2">
        <Avatar className="h-8 w-8"><AvatarImage src={user?.profilePicture} alt="" />
          <AvatarFallback>{user?.username?.slice(0, 1).toUpperCase() || 'S'}</AvatarFallback></Avatar>
        <strong>{name}</strong>
        {comment.replyToName && <span className="text-muted-foreground">to {comment.replyToName}</span>}
        <time className="text-muted-foreground" dateTime={comment.createdAt}>{displayDate(comment.createdAt)}</time>
      </header>
      {editing ? <CommentForm name="Edit comment" initial={comment.content} action="Save comment" busyAction="Saving…"
        autoFocus onSend={save} onCancel={() => setEditing(false)} /> : <>
        <p className="comment-text">{comment.content}</p>
        <div className="comment-actions">
          <button type="button" className="icon-action" aria-label="Like comment" aria-pressed={liked} disabled={reacting} onClick={async () => {
            setReacting(true);
            try { await onLike(comment._id,!liked); }
            finally { setReacting(false); }
          }}><ThumbsUp size={17} /></button>
          {comment.numberOfLikes > 0 && <span className="text-muted-foreground">{comment.numberOfLikes} {comment.numberOfLikes === 1 ? 'like' : 'likes'}</span>}
          <button type="button" className="text-action" ref={replyButton} aria-label={'Reply to ' + name} aria-expanded={replying}
            onClick={() => currentUser ? setReplying(value => !value) : onSignIn()}>Reply</button>
          {currentUser && !currentUser.isAdmin && currentUser._id !== comment.userId && (reported ? <span role="status" className="text-muted-foreground">Reported. Thank you.</span>
            : <button type="button" className="text-action" aria-label={'Report ' + name + '’s comment'} onClick={() => setReporting(true)}>Report</button>)}
          {reporting && <ReportComment id={comment._id} name={name} onClose={() => setReporting(false)} onReported={() => { setReporting(false); setReported(true); }} />}
          {currentUser?._id === comment.userId && <>
            <button type="button" className="text-action" onClick={() => setEditing(true)}>Edit</button>
            <ConfirmRemoval entity="comment" name={comment.content.length > 80 ? comment.content.slice(0,80) + '…' : comment.content} endpoint={'/api/comment/deletecomment/' + comment._id} onRemoved={onDelete} />
          </>}
        </div>
        {replying && currentUser && <CommentForm label={'Reply to ' + name} name={'Your reply to ' + name} action="Post reply" autoFocus
          onSend={async content => { await onReply(comment, content); closeReply(); }} onCancel={closeReply} />}
      </>}
    </article>
  );
}

Comment.propTypes = { comment: T.shape({ _id:T.string, content:T.string, deleted:T.bool, replyToName:T.string, author:T.shape({username:T.string,profilePicture:T.string}), likes:T.arrayOf(T.string), userId:T.string, createdAt:T.string, numberOfLikes:T.number }).isRequired,
  onLike:T.func, onReply:T.func, onEdit:T.func, onDelete:T.func, onSignIn:T.func };
