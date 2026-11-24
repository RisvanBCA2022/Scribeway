import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import ArticleCover from '@/components/ArticleCover';
import ArticleMeta from '@/components/ArticleMeta';
import PostCard from '@/components/PostCard';
import { articleExcerpt, articlePath } from '@/lib/article';
import { editorialSection, sections, topicName } from '@/lib/topics';

export default function Home() {
  const [stories, setStories] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/post/cards?limit=30&featured=first', { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { posts } = await response.json();
        if (!controller.signal.aborted) setStories(posts);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    load();
    return () => controller.abort();
  }, [attempt]);

  const [lead, ...rest] = stories || [];
  const others = rest.sort((a,b) => new Date(b.publishedAt || b.createdAt) - new Date(a.publishedAt || a.createdAt));
  const summary = lead ? articleExcerpt(lead, 220) : '';
  const latest = others.slice(0, 6);
  const remaining = others.slice(latest.length);
  const digest = [...new Set([...sections,...remaining.map(post => editorialSection(post.category)).filter(Boolean)])].map(section => ({
    section,
    posts: remaining.filter(post => editorialSection(post.category) === section).slice(0, 3),
  })).filter(group => group.posts.length >= 2);

  function retry() {
    setFailed(false);
    setAttempt(previous => previous + 1);
  }

  return (
    <main id="main-content" tabIndex={-1} className="publication-home">
      {failed ? <div className="notice" role="alert">Stories could not be loaded. <button className="text-action" onClick={retry}>Try again</button></div>
        : !stories ? <p className="notice" role="status">Loading stories…</p>
        : !lead ? <div className="notice"><h1>Our first stories are on their way.</h1></div>
        : <>
          <article className="publication-lead lead-grid">
            <div className="lead-copy">
              <Link className="reader-section" to={'/search?category=' + encodeURIComponent(lead.category || 'uncategorized')}>{topicName(lead.category)}</Link>
              <h1><Link to={articlePath(lead.slug)}>{lead.title}</Link></h1>
              {summary && <p className="lead-summary">{summary}</p>}
              <ArticleMeta post={lead} readingTime />
              <Link className="solid-action" to={articlePath(lead.slug)}>Read the story <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            <ArticleCover post={lead} priority className="lead-cover" />
          </article>
          {latest.length > 0 && <section className="story-section" aria-labelledby="latest-heading">
            <div className="section-heading"><h2 id="latest-heading">Latest stories</h2><Link className="text-action" to="/search">Browse all <ArrowRight size={16} aria-hidden="true" /></Link></div>
            <div className="results-grid">{latest.map(post => <PostCard post={post} key={post._id} />)}</div>
          </section>}
          {digest.map(({ section, posts }) => <section className="story-section" key={section} aria-labelledby={'heading-' + section}>
            <div className="section-heading"><h2 id={'heading-' + section}>{topicName(section)}</h2>
              <Link className="text-action" to={'/search?category=' + encodeURIComponent(section)}>More {topicName(section)} <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            <div className="results-grid">{posts.map(post => <PostCard post={post} key={post._id} />)}</div>
          </section>)}
        </>}
    </main>
  );
}
