import T from 'prop-types';
import { articleShape } from '@/lib/articleShape';
import { useLayoutEffect, useRef, useState } from 'react';
import { articleFormat } from '@/lib/formats';
import FormatArt from './FormatArt';

const defaultCover = 'https://www.hostinger.com/tutorials/wp-content/uploads/sites/2/2021/09/how-to-write-a-blog-post.png';

export default function ArticleCover({ post, priority = false, className = '', fallback = false }) {
  const [result, setResult] = useState(null);
  const picture = useRef(null);
  const source = typeof post.image === 'string' ? post.image.trim() : '';
  const hasCover = source !== defaultCover && /^(https?:\/\/|\/(?!\/))/i.test(source) && !(result?.source === source && result.status === 'failed');
  const loaded = result?.source === source && result.status === 'loaded';
  // A picture the browser already has appears at once, without a fade.
  useLayoutEffect(() => {
    if (picture.current?.complete && picture.current.naturalWidth) setResult({ source, status:'loaded' });
  },[source]);
  if (!hasCover && !fallback) return null;
  return (
    <div className={'article-cover ' + className} data-format={articleFormat(post.format)} data-art={fallback && !hasCover} data-loading={hasCover && !loaded}>
      {fallback && <FormatArt format={post.format} />}
      {hasCover && <img key={source} ref={picture} src={source} alt={post.imageAlt || ''} loading={priority ? 'eager' : 'lazy'}
        data-loaded={loaded}
        onLoad={() => setResult({ source, status: 'loaded' })}
        onError={() => setResult({ source, status: 'failed' })} />}
    </div>
  );
}

ArticleCover.propTypes = { post: articleShape.isRequired, priority: T.bool, className: T.string, fallback: T.bool };
