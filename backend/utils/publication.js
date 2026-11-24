import sanitizeHtml from 'sanitize-html';

// Articles created before publication states existed were already public.
export const publishedArticles = { $or: [{ status: 'published' }, { status: { $exists: false } }] };
export const cleanArticle = html => sanitizeHtml(html, {
  allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img', 's', 'u', 'sub', 'sup'],
  allowedAttributes: { a: ['href', 'title'], img: ['src', 'alt', 'width', 'height'], pre: ['class'],
    td: ['data-row'], th: ['scope', 'colspan', 'rowspan'],
    p: ['class'], span: ['class'], li: ['class'] },
  allowedClasses: { pre: ['ql-syntax'], p: ['ql-align-center', 'ql-align-right', 'ql-align-justify'],
    span: ['ql-size-small', 'ql-size-large', 'ql-size-huge'], li: [/^ql-indent-[1-8]$/] },
  allowedSchemes: ['https', 'http', 'mailto'], allowProtocolRelative: false,
});

export const publicationOrigin = () => process.env.RENDER_EXTERNAL_URL || 'https://scribeway.onrender.com';
