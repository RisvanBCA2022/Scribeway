import T from 'prop-types';
import { articleShape } from '@/lib/articleShape';
import { Link } from 'react-router-dom';
import { topicName } from '@/lib/topics';
import ArticleMeta from './ArticleMeta';

export default function ReaderHeading({ post, preview = false }) {
  const Heading = preview ? 'h3' : 'h1';
  const category = post.category || 'uncategorized';
  return (
    <header className="reader-lead">
      {preview ? <span className="reader-section">{topicName(category)}</span> :
        <Link className="reader-section" to={'/search?category=' + encodeURIComponent(category)}>{topicName(category)}</Link>}
      <Heading>{post.title || 'Untitled draft'}</Heading>
      {(post.description || post.excerpt) && <p className="reader-intro">{post.description || post.excerpt}</p>}
      <ArticleMeta post={post} readingTime showUpdated={!preview} />
    </header>
  );
}

ReaderHeading.propTypes = { post:articleShape.isRequired, preview:T.bool };
