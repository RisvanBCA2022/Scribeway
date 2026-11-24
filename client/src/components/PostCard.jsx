import T from 'prop-types';
import { articleShape } from '@/lib/articleShape';
import { Link } from 'react-router-dom';
import { articleExcerpt, articlePath } from '@/lib/article';
import { topicName } from '@/lib/topics';
import ArticleCover from './ArticleCover';
import ArticleMeta from './ArticleMeta';

export default function PostCard({ post, heading: Heading = 'h3' }) {
  const excerpt = articleExcerpt(post, 120);
  return (
    <article className="story-card">
      <ArticleCover post={post} />
      <div className="story-card-content">
        <span className="reader-section">{topicName(post.category)}</span>
        <Heading><Link to={articlePath(post.slug)}>{post.title}</Link></Heading>
        {excerpt && <p className="card-summary">{excerpt}</p>}
        <ArticleMeta post={post} />
      </div>
    </article>
  );
}

PostCard.propTypes = { post:articleShape.isRequired, heading:T.elementType };
