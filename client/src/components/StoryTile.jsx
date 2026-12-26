import T from 'prop-types';
import { Link } from 'react-router-dom';
import { articleShape } from '@/lib/articleShape';
import { articleExcerpt, articlePath } from '@/lib/article';
import { articleFormat, formatName } from '@/lib/formats';
import { topicName } from '@/lib/topics';
import ArticleCover from './ArticleCover';
import ArticleMeta from './ArticleMeta';

export default function StoryTile({ post, lead = false }) {
  const Heading = lead ? 'h1' : 'h2';
  const summary = lead ? articleExcerpt(post, 200) : '';
  return <article className={'story-tile' + (lead ? ' lead-tile' : '')} data-format={articleFormat(post.format)}>
    <ArticleCover post={post} priority className="tile-cover" fallback />
    <div className="tile-copy">
      <p className="tile-kind"><strong>{formatName(post.format)}</strong> <span>{topicName(post.category)}</span></p>
      <Heading><Link to={articlePath(post.slug)}>{post.title}</Link></Heading>
      {summary && <p className="lead-summary">{summary}</p>}
      {lead && <ArticleMeta post={post} />}
    </div>
    {typeof post.score === 'number' && <p className="tile-score">{post.score}<span className="sr-only"> out of 10</span></p>}
  </article>;
}

StoryTile.propTypes = { post:articleShape.isRequired, lead:T.bool };
