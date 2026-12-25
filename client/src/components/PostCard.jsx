import T from 'prop-types';
import { articleShape } from '@/lib/articleShape';
import { Link } from 'react-router-dom';
import { articleExcerpt, articlePath } from '@/lib/article';
import { articleFormat, formatName } from '@/lib/formats';
import { topicName } from '@/lib/topics';
import ArticleCover from './ArticleCover';
import ArticleMeta from './ArticleMeta';

export default function PostCard({ post, heading: Heading = 'h3' }) {
  const excerpt = articleExcerpt(post, 120);
  return (
    <article className="story-card">
      <ArticleCover post={post} className="card-cover" fallback />
      <p className="card-band" data-format={articleFormat(post.format)}><strong>{formatName(post.format)}</strong> <span>{topicName(post.category)}</span>
        {typeof post.score === 'number' && <span className="card-score">{post.score}<span className="sr-only"> out of 10</span></span>}</p>
      <div className="story-card-content">
        {post.series && <p className="card-series">{post.series.name}, part {post.series.part}</p>}
        <Heading><Link to={articlePath(post.slug)}>{post.title}</Link></Heading>
        {excerpt && <p className="card-summary">{excerpt}</p>}
        <ArticleMeta post={post} />
      </div>
    </article>
  );
}

PostCard.propTypes = { post:articleShape.isRequired, heading:T.elementType };
