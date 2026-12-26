import { Link } from 'react-router-dom';
import T from 'prop-types';
import { articleShape } from '@/lib/articleShape';
import { useSite } from '@/lib/site';
import { authorPath } from '@/lib/listings';
import { articleText, displayDate } from '@/lib/article';

export default function ArticleMeta({ post, readingTime = false, showUpdated = false }) {
  const site = useSite();
  const published = post.publishedAt || post.createdAt;
  const date = displayDate(published);
  const updated = displayDate(post.updatedAt);
  const text = readingTime ? articleText(post.content) : '';
  return (
    <ul className="article-meta" aria-label="Article details">
      <li className="article-author">{post.userId && post.byline && post.byline !== site.name ? <Link to={authorPath(post.byline)}>{post.byline}</Link> : post.byline || site.name}</li>
      {date && <li><time dateTime={published}>{date}</time></li>}
      {showUpdated && updated && updated !== date && new Date(post.updatedAt) > new Date(published) &&
        <li>Updated <time dateTime={post.updatedAt}>{updated}</time></li>}
      {text && <li>{Math.ceil(text.split(' ').length / 230)} min read</li>}
    </ul>
  );
}

ArticleMeta.propTypes = { post: articleShape.isRequired, readingTime: T.bool, showUpdated: T.bool };
