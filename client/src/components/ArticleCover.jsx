import T from 'prop-types';
import { articleShape } from '@/lib/articleShape';
import { useState } from 'react';
import { BookOpen, CircuitBoard, CodeXml, Gamepad2, Sparkles } from 'lucide-react';
import { editorialSection } from '@/lib/topics';

const defaultCover = 'https://www.hostinger.com/tutorials/wp-content/uploads/sites/2/2021/09/how-to-write-a-blog-post.png';

const illustrations = {
  ai: Sparkles,
  culture: BookOpen,
  development: CodeXml,
  gaming: Gamepad2,
  technology: CircuitBoard,
};

export default function ArticleCover({ post, priority = false, className = '' }) {
  const [result, setResult] = useState(null);
  const section = editorialSection(post.category);
  const Illustration = Object.hasOwn(illustrations, section) ? illustrations[section] : BookOpen;
  const source = typeof post.image === 'string' ? post.image.trim() : '';
  const hasCover = source !== defaultCover && /^(https?:\/\/|\/(?!\/))/i.test(source) && !(result?.source === source && result.status === 'failed');
  const loaded = result?.source === source && result.status === 'loaded';
  if (!hasCover && className === 'lead-cover' && /phases of the node\s*\.?\s*js event loop/i.test(post.title)) return (
    <figure className="event-loop-art" aria-label="Node.js event loop phases in cyclic order"><figcaption>Node.js event loop</figcaption>
      <ol>{['Timers','Pending callbacks','Idle / prepare','Poll','Check','Close callbacks'].map(phase => <li key={phase}>{phase}</li>)}</ol></figure>
  );
  if (!hasCover && className !== 'lead-cover' && className !== 'cover-thumb') return null;
  return (
    <div className={'article-cover ' + className} data-topic={section} data-loading={hasCover && !loaded}>
      {!loaded && (className === 'lead-cover' || className === 'cover-thumb') && <div className="cover-fallback" aria-hidden="true"><Illustration strokeWidth={1.35} /></div>}
      {hasCover && <img key={source} src={source} alt={post.imageAlt || ''} loading={priority ? 'eager' : 'lazy'}
        data-loaded={loaded}
        onLoad={() => setResult({ source, status: 'loaded' })}
        onError={() => setResult({ source, status: 'failed' })} />}
    </div>
  );
}

ArticleCover.propTypes = { post: articleShape.isRequired, priority: T.bool, className: T.string };
