import sanitizeHtml from 'sanitize-html';

// Articles created before publication states existed were already public.
export const publishedArticles = { $or: [{ status: 'published' }, { status: { $exists: false } },
  // Mongo evaluates the deadline on each read, including RSS and direct links.
  { status: 'scheduled', publishedAt: { $type: 'date' }, $expr: { $lte: ['$publishedAt', '$$NOW'] } }
] };

export function effectiveStatus(post, now = new Date()) {
  if (post.status === 'scheduled' && post.publishedAt instanceof Date && post.publishedAt <= now)
    return 'published';
  return post.status ?? 'published';
}
export const cleanArticle = html => sanitizeHtml(html, {
  allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img', 's', 'u', 'sub', 'sup'],
  allowedAttributes: { a: ['href', 'title'], img: ['src', 'alt', 'width', 'height', 'loading', 'decoding'], pre: ['class'],
    td: ['data-row'], th: ['scope', 'colspan', 'rowspan'],
    p: ['class'], span: ['class'], li: ['class'] },
  transformTags: { img: sanitizeHtml.simpleTransform('img', { loading:'lazy', decoding:'async' }) },
  allowedClasses: { pre: ['ql-syntax'], p: ['ql-align-center', 'ql-align-right', 'ql-align-justify'],
    span: ['ql-size-small', 'ql-size-large', 'ql-size-huge'], li: [/^ql-indent-[1-8]$/] },
  allowedSchemes: ['https', 'http', 'mailto'], allowProtocolRelative: false,
});

export const publicationOrigin = () => process.env.RENDER_EXTERNAL_URL || 'https://scribeway.onrender.com';
