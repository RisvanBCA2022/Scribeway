import T from 'prop-types';
import { useEffect, useState } from 'react';
import PostCard from '@/components/PostCard';
import { Button } from '@/components/ui/button';
import { articleShape } from '@/lib/articleShape';
import { formats } from '@/lib/formats';
import Loading from '@/components/Loading';

const pageSize = 9;

// Story cards for one query. Give it a new key when the query changes.
export default function StoryList({ query, start = null, initial, onAuthor, empty = 'No stories match these filters.' }) {
  const [after, setAfter] = useState(start);
  const [stories, setStories] = useState(() => initial?.slice(0, pageSize) || []);
  const [more, setMore] = useState(() => initial?.length > pageSize);
  const [busy, setBusy] = useState(!initial);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // The server already sent the first page of a listing.
    if (initial && after === start) return;
    const controller = new AbortController();
    const request = new URLSearchParams(query);
    request.delete('startIndex');
    request.delete('after');
    request.delete('featured');
    if (!formats.includes(request.get('format'))) request.delete('format');
    // Best matches have no date to continue from, so they continue from a position.
    const ranked = request.get('sort') === 'relevance';
    if (after) request.set(ranked ? 'startIndex' : 'after',after);
    request.set('limit', String(pageSize + 1));
    async function load() {
      try {
        const response = await fetch('/api/post/cards?' + request, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { posts,author } = await response.json();
        if (controller.signal.aborted) return;
        if (after === start) onAuthor?.(author);
        setStories(previous => {
          const seen = new Set(previous.map(post=>post._id));
          return [...previous, ...posts.slice(0,pageSize).filter(post=>!seen.has(post._id))];
        });
        setMore(posts.length > pageSize);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    load();
    return () => controller.abort();
  }, [query, after, attempt, start, initial, onAuthor]);

  return <>
    {stories.length > 0 && <p className="discovery-status" aria-live="polite">{stories.length} {stories.length === 1 ? 'story' : 'stories'} shown</p>}
    {stories.length > 0 && <div className="results-grid">{stories.map(post => <PostCard heading="h2" key={post._id} post={post} />)}</div>}
    {busy && (stories.length ? <Loading label="Loading more stories" /> : <Loading label="Loading stories" shape="cards" count={6} />)}
    {error && <div className="notice" role="alert">Stories could not be loaded. <button className="text-action" onClick={() => {
      setError(false); setBusy(true); setAttempt(value => value + 1);
    }}>Try again</button></div>}
    {!busy && !error && !stories.length && <div className="notice">{empty}</div>}
    {!busy && !error && more && <div className="pagination-row"><Button variant="outline" onClick={() => {
      const last = stories.at(-1);
      setBusy(true);
      const request = new URLSearchParams(query);
      setAfter(request.get('sort') === 'relevance' ? String(stories.length) : request.has('series') ? String(last.series.part) : new Date(last.publishedAt || last.createdAt).getTime()+'-'+last._id);
    }}>Load more stories</Button></div>}
  </>;
}

StoryList.propTypes = { query:T.string.isRequired, start:T.string, initial:T.arrayOf(articleShape), onAuthor:T.func, empty:T.string };
