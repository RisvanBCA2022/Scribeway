import T from 'prop-types';
import { useEffect, useState } from 'react';
import { Search as SearchIcon } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import PostCard from '@/components/PostCard';
import { Button } from '@/components/ui/button';
import { formatName, formatPlural, formats } from '@/lib/formats';
import { topics, topicName } from '@/lib/topics';

const pageSize = 9;

function SearchResults({ query }) {
  const [after, setAfter] = useState(null);
  const [author,setAuthor] = useState(null);
  const [stories, setStories] = useState([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const request = new URLSearchParams(query);
    request.delete('startIndex');
    request.delete('after');
    request.delete('featured');
    if (!formats.includes(request.get('format'))) request.delete('format');
    if (after) request.set('after',after);
    request.set('limit', String(pageSize + 1));
    async function load() {
      try {
        const response = await fetch('/api/post/cards?' + request, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { posts,author:profile } = await response.json();
        if (controller.signal.aborted) return;
        if (!after) setAuthor(profile);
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
  }, [query, after, attempt]);

  return <>
    {author && <header className="author-profile">
      {author.profilePicture && <img src={author.profilePicture} alt="" width="64" height="64" referrerPolicy="no-referrer"/>}
      <div><h2>{author.username}</h2>{author.bio && <p>{author.bio}</p>}</div>
    </header>}
    {stories.length > 0 && <p className="discovery-status" aria-live="polite">{stories.length} {stories.length === 1 ? 'story' : 'stories'} shown</p>}
    {stories.length > 0 && <div className="results-grid">{stories.map(post => <PostCard heading="h2" key={post._id} post={post} />)}</div>}
    {busy && <p className="notice" role="status">Loading stories…</p>}
    {error && <div className="notice" role="alert">Stories could not be loaded. <button className="text-action" onClick={() => {
      setError(false); setBusy(true); setAttempt(value => value + 1);
    }}>Try again</button></div>}
    {!busy && !error && !stories.length && <div className="notice">No stories match these filters.</div>}
    {!busy && !error && more && <div className="pagination-row"><Button variant="outline" onClick={() => {
      const last = stories.at(-1);
      setBusy(true);
      setAfter(new URLSearchParams(query).has('series') ? String(last.series.part) : new Date(last.publishedAt || last.createdAt).getTime()+'-'+last._id);
    }}>Load more stories</Button></div>}
  </>;
}

export default function Search() {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const category = params.get('category') || '';
  const format = formats.includes(params.get('format')) ? params.get('format') : '';
  const series = params.get('series');
  const subject = params.get('subject')?.trim();
  const term = params.get('searchTerm') || '';
  const sort = params.get('order') || params.get('sort') || 'desc';
  const [available,setAvailable] = useState([]);
  useEffect(() => { const controller = new AbortController();
    fetch('/api/post/sections',{signal:controller.signal}).then(r=>r.json()).then(data=>setAvailable(data.sections || [])).catch(()=>{});
    return ()=>controller.abort(); },[]);
  const [filtersOpen,setFiltersOpen] = useState(() => !category && !format);
  const filtered = Boolean(category || format || subject || term || params.has('author') || params.has('tag') || sort === 'asc');

  function submit(event) {
    event.preventDefault();
    const next = new URLSearchParams();
    if (series) next.set('series',series);
    if (subject) next.set('subject',subject);
    if (params.has('tag')) next.set('tag', params.get('tag'));
    if (params.has('author')) next.set('author', params.get('author'));
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (value.trim() && !(key === 'sort' && value === 'desc')) next.set(key, value.trim());
    }
    setParams(next);
  }

  return (
    <main id="main-content" tabIndex={-1} className="utility-page">
      <h1>{series || (subject ? subject + (format ? ' ' + formatPlural(format).toLowerCase() : '') : params.has('author') ? 'Articles by this author' : category && format ? topicName(category) + ' ' + formatPlural(format).toLowerCase() :
        format ? formatPlural(format) : category ? topicName(category) : 'Browse stories')}</h1>
      <details className="filter-panel" open={filtersOpen} onToggle={event => setFiltersOpen(event.currentTarget.open)}><summary>Filter stories</summary>
      <form className="search-tools" key={'form-' + query} onSubmit={submit}>
        <label>Search<span className="search-input"><SearchIcon size={16} aria-hidden="true" />
          <input type="search" name="searchTerm" defaultValue={term} placeholder="Search articles" />
        </span></label>
        <label>Format<select name="format" defaultValue={format} onChange={event => event.currentTarget.form.requestSubmit()}>
          <option value="">All formats</option>
          {formats.map(key => <option key={key} value={key}>{formatName(key)}</option>)}
        </select></label>
        <label>Section<select name="category" defaultValue={category} onChange={event => event.currentTarget.form.requestSubmit()}>
          <option value="">All sections</option>
          {Array.from(new Set([...topics, ...available, category])).filter(Boolean).map(topic => <option key={topic} value={topic}>{topicName(topic)}</option>)}
        </select></label>
        {!series && <label>Order<select name="sort" defaultValue={sort}><option value="desc">Latest first</option><option value="asc">Oldest first</option></select></label>}
        <button className="solid-action">Search</button>
      </form></details>
      {filtered && <div className="discovery-status"><div className="filter-list" aria-label="Active filters">

        {series && <Link className="filter-chip" to={'/search?author='+encodeURIComponent(params.get('author'))}>All stories by this author</Link>}
        {subject && <span className="filter-chip">{subject}</span>}
        {params.has('tag') && <span className="filter-chip">{params.get('tag')}</span>}
        {term && <span className="filter-chip">“{term}”</span>}
        {sort === 'asc' && <span className="filter-chip">Oldest first</span>}
      </div><Link className="text-action" to="/search">Clear filters</Link></div>}
      <SearchResults key={query} query={query} />
    </main>
  );
}

SearchResults.propTypes = { query:T.string.isRequired };
