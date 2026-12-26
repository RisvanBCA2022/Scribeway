import T from 'prop-types';
import { Link } from 'react-router-dom';
import { articleShape } from '@/lib/articleShape';
import { coverColors } from '@/lib/coverColor';
import ArticleBody from './ArticleBody';
import ReaderHeading from './ReaderHeading';
import ReviewPanel, { ReviewFacts } from './ReviewPanel';

// The article itself. The public page and the private preview share it, so a preview matches what readers get.
export default function ArticleLayout({ post, tools, preview }) {
  const review = post.format === 'review' && post.review;
  const guide = ['guide','list'].includes(post.format);
  return <article style={coverColors(post.imageColor) || undefined} data-side={review ? 'review' : guide ? 'guide' : undefined}>
    <ReaderHeading post={post} />
    {tools}
    {post.imageCredit && <p className="cover-credit">{post.imageCredit}</p>}
    <div className="reader-columns">
      {review && <ReviewPanel review={review} />}
      {review ? <div className="reader-main"><ArticleBody post={post} preview={preview} /></div> : <ArticleBody post={post} sideOutline={guide} preview={preview} />}
      {review && <ReviewFacts review={review} />}
    </div>
    {post.tags?.length > 0 && <nav className="reading-column filter-list" aria-label="Article tags">{post.tags.map(tag=><Link key={tag} className="filter-chip" to={'/search?tag='+encodeURIComponent(tag)}>{tag}</Link>)}</nav>}
  </article>;
}
ArticleLayout.propTypes = { post:articleShape.isRequired, tools:T.node, preview:T.bool };
