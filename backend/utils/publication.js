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
const boxes = ['box-note', 'box-spoiler'];
// A line that is only a web address is usually a video, which reads badly in a summary.
export const withoutBareLinks = html =>
  html.replace(/<p\b[^>]*>\s*(?:<a\b[^>]*>\s*)?https?:\/\/[^\s<]+\s*(?:<\/a>\s*)?<\/p>/gi, '');
// Excerpts and descriptions must not give away what a spoiler box hides.
// A cut-off snippet can end inside one, so an unclosed spoiler runs to the end.
export const withoutSpoilers = html =>
  html.replace(/<(p|li|h2|h3|blockquote)\b[^>]*\bbox-spoiler\b[^>]*>[\s\S]*?(?:<\/\1>|$)/g, '');
export const cleanArticle = html => sanitizeHtml(html, {
  allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img', 's', 'u', 'sub', 'sup'],
  allowedAttributes: { a: ['href', 'title'], img: ['src', 'alt', 'width', 'height', 'loading', 'decoding'], pre: ['class'],
    td: ['data-row'], th: ['scope', 'colspan', 'rowspan'], h2: ['class'], h3: ['class'], blockquote: ['class'],
    p: ['class'], span: ['class'], li: ['class', { name:'data-list', values:['checked','unchecked'] }] },
  transformTags: { img: sanitizeHtml.simpleTransform('img', { loading:'lazy', decoding:'async' }) },
  allowedClasses: { pre: ['ql-syntax'], p: ['ql-align-center', 'ql-align-right', 'ql-align-justify', 'box-gallery', ...boxes],
    h2: boxes, h3: boxes, blockquote: boxes,
    span: ['ql-size-small', 'ql-size-large', 'ql-size-huge'], li: [/^ql-indent-[1-8]$/, ...boxes] },
  allowedSchemes: ['https', 'http', 'mailto'], allowProtocolRelative: false,
});

// SITE_URL is the site's own domain. Render sets the other one by itself.
export const publicationOrigin = () => {
  const own = process.env.SITE_URL?.trim();
  if (own && URL.canParse(own) && /^https?:/.test(own)) return new URL(own).origin;
  return process.env.RENDER_EXTERNAL_URL || 'https://scribeway.onrender.com';
};
// The old host, once the site has moved to its own domain.
export function formerHost() {
  const old = process.env.RENDER_EXTERNAL_URL;
  if (!process.env.SITE_URL || !old || !URL.canParse(old)) return null;
  const host = new URL(old).hostname;
  return host === new URL(publicationOrigin()).hostname ? null : host;
}
