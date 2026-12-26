import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import ForYou from '@/components/ForYou';
import { InterestButton } from '@/components/InterestPicker';
import ContinueGuides from '@/components/ContinueGuides';
import PostCard from '@/components/PostCard';
import StoryTile from '@/components/StoryTile';
import { articlePath, displayDate } from '@/lib/article';
import { articleFormat, formatName } from '@/lib/formats';
import { topicPath } from '@/lib/listings';
import { editorialSection, topicName } from '@/lib/topics';
import Loading from '@/components/Loading';

// The server sends the first stories with the page. Later visits show the last ones while checking for new ones.
const seed = document.getElementById('initial-home');
let known = seed && JSON.parse(seed.textContent);
let fresh = Boolean(known);

export default function Home() {
  const [stories, setStories] = useState(known);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (fresh) { fresh = false; return; }
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/post/cards?limit=30&featured=first', { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { posts } = await response.json();
        if (!controller.signal.aborted) { known = posts; setStories(posts); }
      } catch {
        // Stories already on screen are better than an error.
        if (!controller.signal.aborted && !known) setFailed(true);
      }
    }
    load();
    return () => controller.abort();
  }, [attempt]);

  const [lead, ...rest] = stories || [];
  const others = rest.sort((a,b) => new Date(b.publishedAt || b.createdAt) - new Date(a.publishedAt || a.createdAt));
  const side = others.slice(0, 2);
  const recent = others.slice(2, 6);
  const latest = others.slice(6, 16);
  const topics = [...new Set((stories || []).map(post => editorialSection(post.category)).filter(topic => topic && topic !== 'uncategorized'))];

  function retry() {
    setFailed(false);
    setAttempt(previous => previous + 1);
  }

  return (
    <main id="main-content" tabIndex={-1} className="publication-home">
      {failed ? <div className="notice" role="alert">Stories could not be loaded. <button className="text-action" onClick={retry}>Try again</button></div>
        : !stories ? <Loading label="Loading stories" shape="home" />
        : !lead ? <div className="notice"><h1>Our first stories are on their way.</h1></div>
        : <>
          <div className="tile-grid" data-side={side.length}>
            <StoryTile post={lead} lead />
            {side.map(post => <StoryTile post={post} key={post._id} />)}
          </div>
          {topics.length > 0 && <nav className="home-topics" aria-labelledby="topics-heading">
            <h2 id="topics-heading">Topics</h2>
            <ul className="topic-list">{topics.map(topic => <li key={topic}><Link to={topicPath(topic)}>{topicName(topic)}</Link></li>)}</ul>
            <InterestButton />
          </nav>}
          <ForYou shown={[lead, ...side].map(post => post._id)} />
          <div className="home-lists">
            {recent.length > 0 && <section aria-labelledby="latest-heading">
              <div className="section-heading"><h2 id="latest-heading">Latest</h2><Link className="text-action" to="/search">Browse everything <ArrowRight size={16} aria-hidden="true" /></Link></div>
              <div className="results-grid recent-grid">{recent.map(post => <PostCard key={post._id} post={post} />)}</div>
              {latest.length > 0 && <ul className="latest-list">{latest.map(post => {
                const published = post.publishedAt || post.createdAt;
                return <li key={post._id}>
                  <span className="latest-format"><span className="swatch" data-format={articleFormat(post.format)} aria-hidden="true" />{formatName(post.format)}</span>
                  <Link to={articlePath(post.slug)}>{post.title}</Link>
                  <span className="latest-topic">{typeof post.score === 'number' && <strong>{post.score}<span className="sr-only"> out of 10</span></strong>} {topicName(post.category)}</span>
                  <time dateTime={published}>{displayDate(published)}</time>
                </li>;
              })}</ul>}
            </section>}
            <ContinueGuides />
          </div>
        </>}
    </main>
  );
}
