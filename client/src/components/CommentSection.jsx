import T from 'prop-types';
import { useSelector } from 'react-redux';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Textarea } from './ui/textarea';
import { Button } from './ui/button';
import Comment from './Comment';

export default function CommentSection({ postId }) {
  const currentUser = useSelector(state => state.user.currentUser);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [comments, setComments] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();
  const returnState = { returnTo:useLocation().pathname + '#discussion' };

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/comment/getpostcomments/' + postId, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setComments(result);
      } catch {
        if (!controller.signal.aborted) setError('Comments could not be loaded.');
      }
    }
    load();
    return () => controller.abort();
  }, [postId, attempt]);

  async function submit(event) {
    event.preventDefault();
    if (!comment.trim() || !comments || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const response = await fetch('/api/comment/create', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: comment, postId, userId: currentUser._id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Could not post your comment.');
      setComment('');
      setComments(previous => [data, ...previous]);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function like(id) {
    if (!currentUser) return navigate('/sign-in',{state:returnState});
    setError('');
    try {
      const response = await fetch('/api/comment/likeComment/' + id, { method: 'PUT' });
      if (!response.ok) throw new Error();
      const { likes } = await response.json();
      setComments(previous => previous.map(item => item._id === id ? { ...item, likes, numberOfLikes: likes.length } : item));
    } catch {
      setError('Could not update this reaction.');
    }
  }

  return (
    <section id="discussion" className="discussion" aria-labelledby="discussion-title">
      <h2 id="discussion-title" className="discussion-title">Comments{comments && ' (' + comments.length + ')'}</h2>
      {!comments && !error && <p role="status" className="mt-4 text-muted-foreground">Loading comments…</p>}
      {error && <p role="alert" className="field-error my-4">{error} {!comments && <button className="text-action" onClick={() => {
        setError(''); setAttempt(value => value + 1);
      }}>Try again</button>}</p>}
      {currentUser ? (
        <form className="form-stack my-4" onSubmit={submit}>
          <label>Join the discussion<Textarea
            aria-label="New comment" value={comment} placeholder="Write a comment…" maxLength={200} rows={3}
            onChange={event => setComment(event.target.value)} /></label>
          <div className="flex flex-wrap justify-between items-center gap-2">
            <span className="text-sm text-muted-foreground">{200 - comment.length} characters remaining</span>
            <Button disabled={submitting || !comment.trim() || !comments}>{submitting ? 'Posting…' : 'Post comment'}</Button>
          </div>
        </form>
      ) : <p className="my-4 text-sm text-muted-foreground"><Link state={returnState} to="/sign-in" className="text-action">Sign in</Link> to join the discussion.</p>}
      {comments?.length === 0 && <p className="text-sm text-muted-foreground">No comments yet.</p>}
      <div className="grid gap-4">{comments?.map(item => <Comment key={item._id} comment={item} onLike={like}
        onEdit={content => setComments(previous => previous.map(candidate => candidate._id === item._id ? { ...candidate, content } : candidate))}
        onDelete={() => setComments(previous => previous.filter(candidate => candidate._id !== item._id))} />)}</div>
    </section>
  );
}

CommentSection.propTypes = { postId:T.string.isRequired };
