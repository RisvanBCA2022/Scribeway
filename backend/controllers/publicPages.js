import { seriesLinks } from '../utils/series.js';
import { findCards } from './discovery.js';
import { authorPath, formatFromPath, formatPath, listingDetails, listingSchema, topicPath } from '../../shared/listings.js';
import { formatPlural } from '../../shared/formats.js';
import { topicName } from '../../shared/topics.js';
import { articleMetadata, articleSchema } from '../../shared/articleMetadata.js';
import { readFile } from 'node:fs/promises';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { cleanArticle, withoutBareLinks, withoutSpoilers, publicationOrigin, publishedArticles } from '../utils/publication.js';
import { publicSite } from '../utils/site.js';
import { scoringPage } from '../../shared/site.js';
import { enabled as readershipEnabled } from './readership.js';
import sanitizeHtml from 'sanitize-html';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const articlePath = slug => '/posts/' + encodeURIComponent(slug);
const plainText = html => sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim();

export function renderShell(template, title, metadata, markup) {
  const routeMeta = metadata.replace(/<(meta|link|script)\b/g, '<$1 data-publication-head');
  return template.replace(/<title>.*?<\/title>/s, () => '<title>' + escape(title) + '</title>')
    .replace(/<meta name="description"[^>]*>/, '')
    .replace('</head>', () => routeMeta + '</head>')
    .replace('<div id="root"></div>', () => '<div id="root">' + markup + '</div>');
}
const safeJson = value => JSON.stringify(value).replaceAll('<', '\\u003c');
// The built page with this site's name and settings filled in.
async function readTemplate() {
  const site = publicSite();
  const html = await readFile(new URL('../../client/dist/index.html', import.meta.url), 'utf8');
  return html.replace(/(type="application\/rss\+xml" title=")[^"]*/, (_, start) => start + escape(site.name))
    .replace('</head>', () => '<script type="application/json" id="site-settings">' + safeJson(site) + '</script></head>');
}
const pageTitle = title => title + ' | ' + publicSite().name;
// Screens drawn entirely in the browser.
export async function appPage(status, res) {
  const site = publicSite();
  if (!res.get('Cache-Control')) res.set('Cache-Control', 'no-cache');
  res.status(status).send(renderShell(await readTemplate(), site.name, '<meta name="description" content="' + escape(site.description) + '">', ''));
}
const link = (href, text, rel) => '<a href="' + escape(href) + '"' + (rel ? ' rel="' + rel + '"' : '') + '>' + escape(text) + '</a>';
const pageSize = 9;

export async function howWeScore(req, res, next) {
  try {
    const page = scoringPage(publicSite());
    if (!page) return await appPage(404, res);
    const url = publicationOrigin() + page.path;
    const meta = '<meta name="description" content="' + escape(page.description) + '"><link rel="canonical" href="' + escape(url) + '">' +
      Object.entries({ 'og:type':'website', 'og:title':page.title, 'og:description':page.description, 'og:url':url })
        .map(([key, content]) => '<meta property="' + key + '" content="' + escape(content) + '">').join('');
    res.set('Cache-Control', 'no-cache');
    res.send(renderShell(await readTemplate(), pageTitle(page.title), meta,
      '<main class="publication-about"><h1>' + escape(page.title) + '</h1><p class="whitespace-pre-line">' + escape(publicSite().scoring) + '</p></main>'));
  } catch (error) { next(error); }
}

export async function listingPage(req, res, next) {
  try {
    const { topic, author:name } = req.params;
    const format = formatFromPath(req.path);
    const kind = format ? 'format' : topic !== undefined ? 'topic' : 'author';
    const value = format || topic || name;
    const { after } = req.query;
    if (after !== undefined && !/^-?\d{1,15}-[a-f0-9]{24}$/.test(after)) return res.redirect(req.path);
    const filter = { format:{format}, topic:{category:topic}, author:{username:name} }[kind];
    const { posts, author } = await findCards({ ...filter, limit:String(pageSize + 1), ...(after && {after}) });
    const template = await readTemplate();
    res.set('Cache-Control', 'no-cache');
    if (kind !== 'format' && !posts.length) {
      const account = kind === 'author' && /^[a-f0-9]{24}$/i.test(name) && await User.findById(name).select('username').lean();
      if (account && account.username !== name) return res.redirect(authorPath(account.username));
      return res.status(404).send(renderShell(template, pageTitle('Page unavailable'), '<meta name="robots" content="noindex">',
        '<main><h1>No stories here</h1><a href="/">Browse articles</a></main>'));
    }
    // A header, because the browser replaces the head tags once it takes over.
    if (!posts.length) res.set('X-Robots-Tag', 'noindex');
    const more = posts.length > pageSize;
    const shown = posts.slice(0, pageSize);
    const last = shown.at(-1);
    const nextPage = more && '?after=' + new Date(last.publishedAt || last.createdAt).getTime() + '-' + last._id;
    const details = listingDetails(kind, value, author, publicSite().name);
    const url = new URL(details.path + (after ? '?after=' + after : ''), publicationOrigin()).href;
    const meta = '<meta name="description" content="' + escape(details.description) + '"><link rel="canonical" href="' + escape(url) + '">' +
      Object.entries({ 'og:type':kind === 'author' ? 'profile' : 'website', 'og:title':details.title, 'og:description':details.description, 'og:url':url })
        .map(([key, content]) => '<meta property="' + key + '" content="' + escape(content) + '">').join('') +
      '<script type="application/ld+json">' + safeJson(listingSchema(kind, details, url, author)) + '</script>';
    res.send(renderShell(template, pageTitle(details.title), meta,
      '<main class="utility-page"><a href="/">' + escape(publicSite().name) + '</a><h1>' + escape(details.title) + '</h1><p>' + escape(details.description) + '</p><ul>' +
      shown.map(post => '<li><h2>' + link(articlePath(post.slug), post.title) + '</h2><p>' + escape(post.description || post.excerpt) + '</p></li>').join('') +
      '</ul>' + (nextPage ? link(details.path + nextPage, 'Older stories', 'next') : '') + '</main>' +
      '<script type="application/json" id="initial-listing">' + safeJson({ kind, value, after:after || '', posts, author }) + '</script>'));
  } catch (err) { next(err); }
}
export async function publicPage(req, res, next) {
  try {
    const slug = req.params.slug;
    const template = await readTemplate();
    res.set('Cache-Control', 'no-cache');
    const origin = publicationOrigin();
    if (!slug) {
      const { posts } = await findCards({ limit:'30', featured:'first' });
      // Only the first story shows its summary on the home page.
      const seed = posts.map(({ excerpt, description, ...post }, index) => index ? post : { ...post, excerpt, description });
      const links = posts.slice(0, pageSize).map(post => '<li><a href="' + articlePath(post.slug) + '">' + escape(post.title) + '</a></li>').join('');
      return res.send(renderShell(template, publicSite().name, '<meta name="description" content="' + escape(publicSite().description) + '"><link rel="canonical" href="' + escape(origin) + '/">',
        '<main><h1>' + escape(publicSite().name) + '</h1><ul>' + links + '</ul></main><script type="application/json" id="initial-home">' + safeJson(seed) + '</script>'));
    }
    const post = await Post.findOne({ slug, ...publishedArticles }).lean();
    if (!post) return res.status(404).send(renderShell(template, pageTitle('Article unavailable'),
      '<meta name="robots" content="noindex">', '<main><h1>Article unavailable</h1><a href="/">Browse articles</a></main>'));
    const author = /^[a-f0-9]{24}$/i.test(post.userId) ? await User.findById(post.userId).select('username').lean() : null;
    const byline = author?.username || publicSite().name;
    const body = cleanArticle(post.content);
    const {title,description,published} = articleMetadata(post, plainText(withoutBareLinks(withoutSpoilers(body))).slice(0, 180));
    const url = new URL(articlePath(slug), origin).href;
    const schema = articleSchema(post, url, author?.username, publicSite().name);
    const meta = '<meta name="description" content="' + escape(description) + '"><link rel="canonical" href="' + escape(url) + '">' +
      Object.entries({ 'og:type': 'article', 'og:title': title, 'og:description': description, 'og:url': url, 'og:image': post.image })
        .map(([key, value]) => '<meta property="' + key + '" content="' + escape(value) + '">').join('') +
      '<meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">' +
      JSON.stringify(schema).replaceAll('<', '\\u003c') + '</script>';
    const links = await seriesLinks(post);
    const seriesNav = post.series ? '<nav aria-label="Series">'+escape(post.series.name)+' - Part '+post.series.part+
      [links.previous,links.next].filter(Boolean).map(item=>' <a href="'+articlePath(item.slug)+'">'+escape(item.title)+'</a>').join('')+'</nav>' : '';
    const seed = { format:post.format, subject:post.subject, checked:post.checked, review:post.review, series:post.series, seriesLinks:links, seoTitle:post.seoTitle, seoDescription:post.seoDescription, userId:post.userId, _id:post._id, title:post.title, slug, tags:post.tags, category:post.category, image:post.image, imageAlt:post.imageAlt,
      imageCredit:post.imageCredit, byline, description:post.description, createdAt:post.createdAt, updatedAt:post.updatedAt, publishedAt:published, measureReads:readershipEnabled() };
    const initial = '<script type="application/json" id="initial-article">' + JSON.stringify(seed).replaceAll('<', '\\u003c') + '</script>';
    res.send(renderShell(template, pageTitle(title), meta,
      '<main class="mx-auto max-w-2xl p-3"><a href="/">' + escape(publicSite().name) + '</a><article><h1>' + escape(post.title) +
      '</h1><p>' + (author ? link(authorPath(byline), byline) : escape(byline)) + ' ' + link(formatPath(post.format), formatPlural(post.format)) + ' ' +
      link(topicPath(post.category || 'uncategorized'), topicName(post.category)) + '</p><div class="post-content">' + body + '</div>' + seriesNav + '</article></main>' + initial));
  } catch (err) { next(err); }
}
