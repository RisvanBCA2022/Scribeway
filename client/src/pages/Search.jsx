import T from 'prop-types';
import { useEffect, useState } from 'react';
import { Search as SearchIcon } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import PostCard from '@/components/PostCard';
import { Button } from '@/components/ui/button';
import { topics, topicName } from '@/lib/topics';

const pageSize = 9;

function SearchResults({ query }) {
  const [page, setPage] = useState(0);
  const [stories, setStories] = useState([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const request = new URLSearchParams(query);
    request.set('startIndex', String(page * pageSize));
    request.set('limit', String(pageSize + 1));
    async function load() {
      try {
        const response = await fetch('/api/post/cards?' + request, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { posts } = await response.json();
        if (controller.signal.aborted) return;
        setStories(previous => [...previous.slice(0, page * pageSize), ...posts.slice(0, pageSize)]);
        setMore(posts.length > pageSize);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    load();
    return () => controller.abort();
  }, [query, page, attempt]);

  return <>
    {stories.length > 0 && <p className="discovery-status" aria-live="polite">{stories.length} {stories.length === 1 ? 'story' : 'stories'} shown</p>}
    {stories.length > 0 && <div className="results-grid">{stories.map(post => <PostCard heading="h2" key={post._id} post={post} />)}</div>}
    {busy && <p className="notice" role="status">Loading stories…</p>}
    {error && <div className="notice" role="alert">Stories could not be loaded. <button className="text-action" onClick={() => {
      setError(false); setBusy(true); setAttempt(value => value + 1);
    }}>Try again</button></div>}
    {!busy && !error && !stories.length && <div className="notice">No stories match these filters.</div>}
    {!busy && !error && more && <div className="pagination-row"><Button variant="outline" onClick={() => {
      setBusy(true); setPage(value => value + 1);
    }}>Load more stories</Button></div>}
  </>;
}

export default function Search() {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const category = params.get('category') || '';
  const term = params.get('searchTerm') || '';
  const sort = params.get('order') || params.get('sort') || 'desc';
  const [available,setAvailable] = useState([]);
  useEffect(() => { const controller = new AbortController();
    fetch('/api/post/sections',{signal:controller.signal}).then(r=>r.json()).then(data=>setAvailable(data.sections || [])).catch(()=>{});
    return ()=>controller.abort(); },[]);
  const [filtersOpen,setFiltersOpen] = useState(() => !category);
  const filtered = Boolean(category || term || params.has('author') || params.has('tag') || sort === 'asc');

  function submit(event) {
    event.preventDefault();
    const next = new URLSearchParams();
    if (params.has('tag')) next.set('tag', params.get('tag'));
    if (params.has('author')) next.set('author', params.get('author'));
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (value.trim() && !(key === 'sort' && value === 'desc')) next.set(key, value.trim());
    }
    setParams(next);
  }

  return (
    <main id="main-content" tabIndex={-1} className="utility-page">
      <h1>{params.has('author') ? 'Articles by this author' : category ? topicName(category) : 'Browse stories'}</h1>
      <details className="filter-panel" open={filtersOpen} onToggle={event => setFiltersOpen(event.currentTarget.open)}><summary>Filter stories</summary>
      <form className="search-tools" key={'form-' + query} onSubmit={submit}>
        <label>Search<span className="search-input"><SearchIcon size={16} aria-hidden="true" />
          <input type="search" name="searchTerm" defaultValue={term} placeholder="Search articles" />
        </span></label>
        <label>Section<select name="category" defaultValue={category} onChange={event => event.currentTarget.form.requestSubmit()}>
          <option value="">All sections</option>
          {Array.from(new Set([...topics, ...available, category])).filter(Boolean).map(topic => <option key={topic} value={topic}>{topicName(topic)}</option>)}
        </select></label>
        <label>Order<select name="sort" defaultValue={sort}><option value="desc">Latest first</option><option value="asc">Oldest first</option></select></label>
        <button className="solid-action">Search</button>
      </form></details>
      {filtered && <div className="discovery-status"><div className="filter-list" aria-label="Active filters">

        {params.has('tag') && <span className="filter-chip">{params.get('tag')}</span>}
        {term && <span className="filter-chip">“{term}”</span>}
        {sort === 'asc' && <span className="filter-chip">Oldest first</span>}
      </div><Link className="text-action" to="/search">Clear filters</Link></div>}
      <SearchResults key={query} query={query} />
    </main>
  );
}

SearchResults.propTypes = { query:T.string.isRequired };
