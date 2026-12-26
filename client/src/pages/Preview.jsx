import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ArticleLayout from '@/components/ArticleLayout';
import Loading from '@/components/Loading';
import { useSite } from '@/lib/site';

function stage(post) {
  if (post.edits) return post.edits === 'submitted' ? 'These edits are waiting for review. Readers still see the live version.' : 'These edits are private. Readers still see the live version.';
  if (!post.status || post.status === 'published') return 'This article is live, and this is what readers see.';
  if (post.status === 'scheduled') return 'Readers will see this from ' + new Date(post.publishedAt).toLocaleString([], { dateStyle:'medium', timeStyle:'short' }) + '.';
  return post.status === 'pending' ? 'This is waiting for review. Readers can’t see it.' : 'Readers can’t see this.';
}

export default function Preview() {
  const { postId } = useParams();
  const site = useSite();
  const [post, setPost] = useState(null);
  const [state, setState] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/post/workspace?view=preview&postId=' + encodeURIComponent(postId), { signal:controller.signal });
        // A mistyped address is not worth retrying.
        const posts = response.ok ? (await response.json()).posts : response.status === 400 ? [] : null;
        if (!posts) throw Error();
        if (controller.signal.aborted) return;
        // The ID is left out so that ticks and visits are never recorded. An unpublished article is dated today.
        setPost(posts[0] ? { ...posts[0], _id:undefined, publishedAt:posts[0].publishedAt || (posts[0].status && posts[0].status !== 'published' ? new Date().toISOString() : undefined) } : null);
        setState(posts[0] ? 'ready' : 'missing');
      } catch { if (!controller.signal.aborted) setState(current => current === 'ready' ? current : 'error'); }
    }
    load();
    // Coming back from the editor's tab shows the newest save.
    window.addEventListener('focus', load);
    return () => { controller.abort(); window.removeEventListener('focus', load); };
  }, [postId, attempt]);
  const title = post?.title;
  useEffect(() => {
    if (!title) return;
    document.title = 'Preview: ' + title;
    return () => { document.title = site.name; };
  }, [title, site.name]);

  if (state === 'loading') return <main id="main-content" tabIndex={-1} className="reader-page"><Loading label="Loading preview" shape="article" /></main>;
  if (!post) return <main id="main-content" tabIndex={-1} className="utility-page">
    <h1>{state === 'error' ? 'Could not load this preview' : 'Article unavailable'}</h1>
    {state === 'error' && <button className="solid-action" onClick={() => { setState('loading'); setAttempt(n => n + 1); }}>Try again</button>}
    <Link className="story-link" to="/dashboard?tab=posts">Your articles</Link>
  </main>;
  return <main id="main-content" tabIndex={-1} className="reader-page">
    <aside className="preview-bar" aria-label="Private preview">
      <p><strong>Private preview.</strong> {stage(post)} <span>Saved <time dateTime={post.savedAt}>{new Date(post.savedAt).toLocaleString([], { dateStyle:'medium', timeStyle:'short' })}</time></span></p>
      <Link className="solid-action" to={'/update-post/' + postId}>Edit</Link>
    </aside>
    <ArticleLayout post={post} preview tools={<p className="reader-tools">Save, share and comments appear here once it is live.</p>} />
  </main>;
}
