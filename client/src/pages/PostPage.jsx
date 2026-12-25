import { articleMetadata, articleSchema } from '../../../shared/articleMetadata';
import T from 'prop-types';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ArticleCover from '@/components/ArticleCover';
import ArticleBody from '@/components/ArticleBody';
import CommentSection from '@/components/CommentSection';
import ReviewPanel from '@/components/ReviewPanel';
import SubjectLinks from '@/components/SubjectLinks';
import PostCard from '@/components/PostCard';
import { useReadership } from '@/lib/useReadership';
import ReaderTools from '@/components/ReaderTools';
import ReaderHeading from '@/components/ReaderHeading';
import { articlePath, articleText, openText } from '@/lib/article';

const initialCanonical = document.querySelector('link[rel="canonical"]')?.href;
const initialTitle = document.title;
const seed = document.getElementById('initial-article');
let bootArticle = seed && { ...JSON.parse(seed.textContent), content: document.querySelector('#root .post-content')?.innerHTML || '' };

function useArticleMetadata(post) {
  useEffect(() => {
    if (!post) return;
    const url = new URL(articlePath(post.slug), initialCanonical || location.origin).href;
    const {title,description} = articleMetadata(post, articleText(openText(post.content)).slice(0, 180));
    const existing = document.querySelectorAll('[data-publication-head], meta[name="description"]');
    existing.forEach(node => node.remove());
    const nodes = [];
    function add(tag, attributes, text) {
      const node = document.createElement(tag);
      node.dataset.publicationHead = '';
      Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
      if (text) node.textContent = text;
      document.head.append(node);
      nodes.push(node);
    }
    document.title = title + ' | Scribeway';
    add('link', { rel: 'canonical', href: url });
    add('meta', { name: 'description', content: description });
    add('meta', { name: 'twitter:card', content: 'summary_large_image' });
    const openGraph = { type: 'article', url, title, description, image: post.image };
    for (const [key, value] of Object.entries(openGraph)) {
      if (value) add('meta', { property: 'og:' + key, content: value });
    }
    add('script', { type: 'application/ld+json' }, JSON.stringify(articleSchema(post, url, post.byline === 'Scribeway' ? '' : post.byline)));
    return () => {
      nodes.forEach(node => node.remove());
      document.title = initialTitle.includes(' | Scribeway') ? 'Scribeway' : initialTitle;
    };
  }, [post]);
}

function ArticleReader({ slug }) {
  const [initial] = useState(() => bootArticle?.slug === slug ? bootArticle : null);
  const [post, setPost] = useState(initial);
  const [state, setState] = useState(initial ? 'ready' : 'loading');
  const [related, setRelated] = useState([]);
  const [attempt, setAttempt] = useState(0);
  useArticleMetadata(post);
  useReadership(post);

  useEffect(() => {
    bootArticle = null;
    if (initial && !attempt) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/post/getposts?slug=' + encodeURIComponent(slug), { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { posts } = await response.json();
        if (controller.signal.aborted) return;
        setPost(posts[0] || null);
        setState(posts.length ? 'ready' : 'missing');
      } catch {
        if (!controller.signal.aborted) setState('error');
      }
    }
    load();
    return () => controller.abort();
  }, [slug, attempt, initial]);

  useEffect(() => {
    if (!post) return;
    const controller = new AbortController();
    async function load() {
      try {
        const query = new URLSearchParams({ limit: '4' });
        if (post.category && post.category !== 'uncategorized') query.set('category', post.category);
        const getStories = async () => {
          const response = await fetch('/api/post/cards?' + query, { signal: controller.signal });
          if (!response.ok) throw Error('Recommendations unavailable');
          const { posts } = await response.json();
          return posts.filter(story => story.slug !== slug);
        };
        const sameSection = await getStories();
        if (sameSection.length < 3 && query.has('category')) {
          query.delete('category');
          const recent = await getStories();
          const seen = new Set(sameSection.map(story => story.slug));
          sameSection.push(...recent.filter(story => !seen.has(story.slug)));
        }
        if (!controller.signal.aborted) setRelated(sameSection.slice(0, 3));
      } catch {
        // Recommendations are optional. The article remains readable if the request fails.
      }
    }
    load();
    return () => controller.abort();
  }, [post, slug]);

  if (state === 'loading') return <main id="main-content" tabIndex={-1} className="utility-page"><p className="notice" role="status">Loading article…</p></main>;
  if (!post) return <main id="main-content" tabIndex={-1} className="utility-page">
    <h1>{state === 'error' ? 'Could not load this article' : 'Article unavailable'}</h1>
    {state === 'error' && <button className="solid-action" onClick={() => { setState('loading'); setAttempt(n => n + 1); }}>Try again</button>}
    <Link className="story-link" to="/search">Browse stories</Link>
  </main>;

  const review = post.format === 'review' && post.review;
  return (
    <main id="main-content" tabIndex={-1} className="reader-page">
      <article data-side={review ? 'review' : post.format === 'guide' ? 'guide' : undefined}>
        <ReaderHeading post={post} />
        <ReaderTools post={post}/>
        <ArticleCover post={post} priority className="reader-cover" />
        {post.imageCredit && <p className="cover-credit">{post.imageCredit}</p>}
        <div className="reader-columns">
          {review && <ReviewPanel review={review} />}
          <ArticleBody post={post} sideOutline={post.format === 'guide'} />
        </div>
        {post.tags?.length > 0 && <nav className="reading-column filter-list" aria-label="Article tags">{post.tags.map(tag=><Link key={tag} className="filter-chip" to={'/search?tag='+encodeURIComponent(tag)}>{tag}</Link>)}</nav>}
      </article>
      {post.subject && <SubjectLinks subject={post.subject} slug={post.slug} />}
      {post.series && <nav className="reading-column series-nav" aria-label="Article series">
        <Link className="story-link" to={'/search?'+new URLSearchParams({author:post.userId,series:post.series.name})}>All parts of {post.series.name}</Link>
        <div>{['previous','next'].map(direction=>{
          const item = post.seriesLinks?.[direction];
          return item && <Link key={direction} rel={direction==='next'?'next':'prev'} to={articlePath(item.slug)}>
            <span>{direction==='next'?'Next':'Previous'} / Part {item.series.part}</span>
            {item.title}
          </Link>;
        })}</div>
      </nav>}
      <nav className="reading-column next-article" aria-labelledby="next-article-heading">
        <h2 id="next-article-heading">Read next</h2>
        {related.length > 0 ? (
          <div data-related-id={related[0]._id}>
            <Link className="story-link" to={articlePath(related[0].slug)}>{related[0].title} <span aria-hidden="true">→</span></Link>
          </div>
        ) : <Link className="story-link" to="/search">Browse stories</Link>}
      </nav>
      {related.length > 1 && <section className="story-section" aria-labelledby="related-heading">
        <div className="section-heading"><h2 id="related-heading">More stories</h2></div>
        <div className="results-grid">{related.slice(1).map(story => <div key={story._id} data-related-id={story._id}><PostCard post={story} /></div>)}</div>
      </section>}
      <CommentSection postId={post._id} />
    </main>
  );
}

export default function PostPage() {
  const { postSlug } = useParams();
  return <ArticleReader key={postSlug} slug={postSlug} />;
}

ArticleReader.propTypes = { slug:T.string.isRequired };
