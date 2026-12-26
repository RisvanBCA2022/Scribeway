import T from 'prop-types';
import { articleShape } from '@/lib/articleShape';
import { Link } from 'react-router-dom';
import { articleFormat, formatName } from '@/lib/formats';
import { formatPath, topicPath } from '@/lib/listings';
import { topicName } from '@/lib/topics';
import { subjectPath } from '../../../shared/subjects.js';
import ArticleCover from './ArticleCover';
import ArticleMeta from './ArticleMeta';
import ScoreRing from './ScoreRing';

export default function ReaderHeading({ post, preview = false }) {
  const Heading = preview ? 'h3' : 'h1';
  const category = post.category || 'uncategorized';
  const format = articleFormat(post.format);
  return (
    <header className="reader-lead">
      <ArticleCover post={post} priority className="lead-cover" fallback />
      <div className="reader-lead-copy">
      <p className="tile-kind"><span className="swatch" data-format={format} aria-hidden="true" /><strong>{preview ? formatName(format) : <Link to={formatPath(format)}>{formatName(format)}</Link>}</strong>{' '}
      {preview ? <span className="reader-section">{topicName(category)}</span> :
        <Link className="reader-section" to={topicPath(category)}>{topicName(category)}</Link>}{' '}
      {post.subject && (preview || !subjectPath(post.subject) ? <span className="reader-subject">{post.subject}</span> : <Link className="reader-subject" to={subjectPath(post.subject)}>{post.subject}</Link>)}</p>
      {post.series?.name && <div className="series-byline">
        {preview ? post.series.name : <Link to={'/search?'+new URLSearchParams({author:post.userId,series:post.series.name})}>{post.series.name}</Link>}
        {post.series.part && <span> / Part {post.series.part}</span>}
      </div>}
      <Heading>{post.title || 'Untitled draft'}</Heading>
      {(post.description || post.excerpt) && <p className="reader-intro">{post.description || post.excerpt}</p>}
      {post.checked && <p className="reader-checked">Checked against {post.checked}</p>}
      <ArticleMeta post={post} readingTime showUpdated={!preview} />
      {format === 'review' && <ScoreRing score={post.review?.score} />}
    </div></header>
  );
}

ReaderHeading.propTypes = { post:articleShape.isRequired, preview:T.bool };
