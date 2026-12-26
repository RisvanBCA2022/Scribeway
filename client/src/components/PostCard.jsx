import T from 'prop-types';
import { articleShape } from '@/lib/articleShape';
import { Link } from 'react-router-dom';
import { articleExcerpt, articlePath } from '@/lib/article';
import { articleFormat, formatName } from '@/lib/formats';
import { topicName } from '@/lib/topics';
import ArticleCover from './ArticleCover';
import ArticleMeta from './ArticleMeta';
import ScoreRing from './ScoreRing';

export default function PostCard({ post, heading: Heading = 'h3' }) {
  const excerpt = articleExcerpt(post, 120);
  return (
    <article className="story-card">
      <ArticleCover post={post} className="card-cover" fallback />
      <ScoreRing score={post.score} />
      <div className="story-card-content">
        <p className="card-kind"><span className="swatch" data-format={articleFormat(post.format)} aria-hidden="true" /><strong>{formatName(post.format)}</strong> <span>{topicName(post.category)}</span></p>
        {post.series && <p className="card-series">{post.series.name}, part {post.series.part}</p>}
        <Heading><Link to={articlePath(post.slug)}>{post.title}</Link></Heading>
        {excerpt && <p className="card-summary">{excerpt}</p>}
        <ArticleMeta post={post} />
      </div>
    </article>
  );
}

PostCard.propTypes = { post:articleShape.isRequired, heading:T.elementType };
