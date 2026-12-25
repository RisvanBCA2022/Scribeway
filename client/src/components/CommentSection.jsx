import T from 'prop-types';
import { useSelector } from 'react-redux';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import CommentForm from './CommentForm';
import Comment from './Comment';
import Loading from '@/components/Loading';

export default function CommentSection({ postId }) {
  const currentUser = useSelector(state => state.user.currentUser);
  const [error, setError] = useState('');
  const [comments, setComments] = useState(null);
  const [total,setTotal] = useState(0);
  const [opening,setOpening] = useState(null);
  const [next,setNext] = useState(null);
  const [before,setBefore] = useState(null);
  const [loading,setLoading] = useState(true);
  const [pageError,setPageError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();
  const returnState = { returnTo:useLocation().pathname + '#discussion' };

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const params = new URLSearchParams({limit:'15'});
        if (before) params.set('before',before);
        const response = await fetch('/api/comment/getpostcomments/' + postId + '?' + params, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (controller.signal.aborted) return;
        setNext(result.next);
        setTotal(result.total);
        setComments(previous => before ? [...previous, ...result.comments.filter(item => !previous.some(seen => seen._id === item._id))] : result.comments);
      } catch {
        if (!controller.signal.aborted) setPageError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [postId, before, attempt]);

  // Change one comment or reply wherever it sits in the list.
  function change(id, update) {
    setComments(previous => previous.map(item => item._id === id ? update(item) :
      { ...item, replies:item.replies.map(reply => reply._id === id ? update(reply) : reply) }));
  }

  async function send(content, target) {
    const response = await fetch('/api/comment/create', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, postId, userId: currentUser._id, ...(target && {replyingTo:target._id}) }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || 'Could not post your comment.');
    const added = { ...data, author:currentUser };
    setTotal(count => count + 1);
    if (!target) setComments(previous => [{ ...added, replies:[], replyCount:0, nextReply:null }, ...previous]);
    else {
      if (target.parentId) added.replyToName = target.author?.username;
      change(data.parentId, item => ({ ...item, replies:[...item.replies, added], replyCount:item.replyCount + 1 }));
    }
  }

  async function showReplies(item) {
    setError('');
    setOpening(item._id);
    try {
      const response = await fetch('/api/comment/replies/' + item._id + '?after=' + item.nextReply);
      if (!response.ok) throw new Error();
      const { replies, nextReply } = await response.json();
      change(item._id, current => {
        const seen = new Set(current.replies.map(reply => reply._id));
        const all = [...current.replies, ...replies.filter(reply => !seen.has(reply._id))]
          .sort((a,b) => new Date(a.createdAt) - new Date(b.createdAt) || (a._id < b._id ? -1 : 1));
        return { ...current, replies:all, nextReply, replyCount:nextReply ? Math.max(current.replyCount, all.length + 1) : all.length };
      });
    } catch {
      setError('Could not load the other replies.');
    } finally {
      setOpening(null);
    }
  }

  // Mirrors the server: a comment with replies stays as an empty marker.
  function removed(item) {
    setTotal(count => count - 1);
    setComments(previous => previous.flatMap(root => {
      if (root._id === item._id) return root.replyCount ? [{ ...root, deleted:true, content:'', author:null, userId:'deleted' }] : [];
      if (root._id !== item.parentId) return [root];
      const replyCount = root.replyCount - 1;
      return root.deleted && !replyCount ? [] : [{ ...root, replyCount, replies:root.replies.filter(reply => reply._id !== item._id) }];
    }));
  }

  async function like(id,liked) {
    if (!currentUser) return navigate('/sign-in',{state:returnState});
    setError('');
    try {
      const response = await fetch('/api/comment/likeComment/' + id, {
        method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({liked})
      });
      if (!response.ok) throw new Error();
      const { likes } = await response.json();
      change(id, item => ({ ...item, likes, numberOfLikes: likes.length }));
    } catch {
      setError('Could not update this reaction.');
    }
  }

  const show = item => <Comment key={item._id} comment={item} onLike={like} onReply={(target, content) => send(content, target)}
    onSignIn={() => navigate('/sign-in',{state:returnState})}
    onEdit={content => change(item._id, current => ({ ...current, content }))} onDelete={() => removed(item)} />;

  return (
    <section id="discussion" className="discussion" aria-labelledby="discussion-title">
      <h2 id="discussion-title" className="discussion-title">Comments{comments && ' (' + total + ')'}</h2>
      {error && <p role="alert" className="field-error my-4">{error}</p>}
      {currentUser ? (
        <div className="my-4"><CommentForm label="Join the discussion" name="New comment" placeholder="Write a comment…"
          action="Post comment" disabled={!comments} onSend={content => send(content)} /></div>
      ) : <p className="my-4 text-sm text-muted-foreground"><Link state={returnState} to="/sign-in" className="text-action">Sign in</Link> to join the discussion.</p>}
      {!next && comments?.length === 0 && <p className="text-sm text-muted-foreground">No comments yet.</p>}
      <div className="grid gap-4">{comments?.map(item => <div className="comment-thread" key={item._id}>
        {show(item)}
        {item.replyCount > 0 && <div className="comment-replies" role="group" aria-label={'Replies to ' + (item.author?.username || 'this comment')}>
          {item.replies.map(show)}
          {item.nextReply && <button type="button" className="text-action" disabled={opening === item._id} onClick={() => showReplies(item)}>
            {opening === item._id ? 'Loading replies…' : 'Show ' + (item.replyCount - item.replies.length) + ' more ' + (item.replyCount - item.replies.length === 1 ? 'reply' : 'replies')}</button>}
        </div>}
      </div>)}</div>
      {loading && <Loading label="Loading comments" shape={comments?.length ? 'blocks' : 'rows'} count={3} />}
      {pageError && <p role="alert">Comments could not be loaded. <button className="text-action" onClick={()=>{
        setPageError(false); setLoading(true); setAttempt(value=>value+1);
      }}>Try again</button></p>}
      {!loading && !pageError && next && <button className="text-action" onClick={()=>{
        setLoading(true); setBefore(next);
      }}>Load older comments</button>}
    </section>
  );
}

CommentSection.propTypes = { postId:T.string.isRequired };
