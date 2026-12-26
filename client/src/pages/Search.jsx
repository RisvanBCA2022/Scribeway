import { useEffect, useState } from 'react';
import { Search as SearchIcon } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthorProfile from '@/components/AuthorProfile';
import StoryList from '@/components/StoryList';
import { formatName, formatPlural, formats } from '@/lib/formats';
import { topics, topicName } from '@/lib/topics';

export default function Search() {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const category = params.get('category') || '';
  const format = formats.includes(params.get('format')) ? params.get('format') : '';
  const series = params.get('series');
  const subject = params.get('subject')?.trim();
  const term = params.get('searchTerm') || '';
  const chosen = params.get('order') || params.get('sort');
  const sort = ['asc','desc','relevance'].includes(chosen) && (term.trim() || chosen !== 'relevance') ? chosen : term.trim() && !series ? 'relevance' : 'desc';
  const listed = new URLSearchParams(params);
  if (sort === 'relevance') listed.set('sort',sort); else if (chosen === 'relevance') listed.delete('sort');
  const [author,setAuthor] = useState(null);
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
      if (value.trim() && key !== 'sort') next.set(key, value.trim());
    }
    // A new search starts with the best match. After that, keep the chosen order.
    const order = event.currentTarget.elements.sort?.value;
    const standard = next.has('searchTerm') ? 'relevance' : 'desc';
    if (order && order !== standard && !(order === 'relevance' && !next.has('searchTerm')) && !(order === 'desc' && !term.trim())) next.set('sort',order);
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
        {!series && <label>Order<select name="sort" defaultValue={sort}>{term.trim() && <option value="relevance">Best match</option>}<option value="desc">Latest first</option><option value="asc">Oldest first</option></select></label>}
        <button className="solid-action">Search</button>
      </form></details>
      {filtered && <div className="discovery-status"><div className="filter-list" aria-label="Active filters">

        {series && <Link className="filter-chip" to={'/search?author='+encodeURIComponent(params.get('author'))}>All stories by this author</Link>}
        {subject && <span className="filter-chip">{subject}</span>}
        {params.has('tag') && <span className="filter-chip">{params.get('tag')}</span>}
        {term && <span className="filter-chip">“{term}”</span>}
        {sort === 'asc' && <span className="filter-chip">Oldest first</span>}
      </div><Link className="text-action" to="/search">Clear filters</Link></div>}
      {author && params.has('author') && <AuthorProfile author={author} />}
      <StoryList key={query} query={listed.toString()} onAuthor={setAuthor} />
    </main>
  );
}
