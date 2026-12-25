import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { readingRequest } from '@/lib/readingList';
import { articlePath } from '@/lib/article';
import { topicName } from '@/lib/topics';
import Loading from '@/components/Loading';

export default function ReadingList() {
  const [posts,setPosts] = useState(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState('');
  const [retry,setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    readingRequest('', { signal:controller.signal }).then(data=>setPosts(data.posts))
      .catch(() => { if (!controller.signal.aborted) setError('Could not load your list.'); });
    return () => controller.abort();
  },[retry]);

  async function remove(id) {
    setBusy(id);
    setError('');
    try {
      await readingRequest('/'+id, { method:'DELETE' });
      setPosts(items=>items.filter(item=>item._id !== id));
    } catch { setError('Could not remove the story. Try again.'); }
    finally { setBusy(''); }
  }
  return <section aria-label="Saved stories">
    {error && <p role="alert">{error} {!posts && <button className="text-action"
      onClick={()=>{ setError(''); setRetry(n=>n+1); }}>Retry</button>}</p>}
    {!posts && !error && <Loading label="Loading saved stories" shape="rows" />}
    {posts?.length === 0 && <p>Save an article to read it later. <Link className="story-link" to="/search">Browse stories</Link></p>}
    {Boolean(posts?.length) && <>
      <p role="status">{posts.length} of 100 saved</p>
      <ul className="saved-stories">{posts.map(post=><li key={post._id}>
        {post.slug ? <div><span className="reader-section">{topicName(post.category)}</span>
          <h2><Link to={articlePath(post.slug)}>{post.title}</Link></h2></div> : <span>Article unavailable</span>}
        <button disabled={Boolean(busy)} className="text-action" onClick={()=>remove(post._id)}
          aria-label={'Remove ' + (post.title || 'unavailable article')}>{busy === post._id ? 'Removing...' : 'Remove'}</button>
      </li>)}</ul>
    </>}
  </section>;
}
