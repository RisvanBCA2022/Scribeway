import { seriesLinks } from '../utils/series.js';
import { featuredPage } from './discovery.js';
import { articleMetadata } from '../../shared/articleMetadata.js';
import { readFile } from 'node:fs/promises';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { cleanArticle, publicationOrigin, publishedArticles } from '../utils/publication.js';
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
export async function publicPage(req, res, next) {
  try {
    const slug = req.params.slug;
    const template = await readFile(new URL('../../client/dist/index.html', import.meta.url), 'utf8');
    res.set('Cache-Control', 'no-cache');
    const origin = publicationOrigin();
    if (!slug) {
      const posts = await Post.aggregate([...featuredPage(publishedArticles,-1,0,9),{$project:{title:1,slug:1}}]);
      const links = posts.map(post => '<li><a href="' + articlePath(post.slug) + '">' + escape(post.title) + '</a></li>').join('');
      return res.send(renderShell(template, 'Scribeway', '<meta name="description" content="Independent reviews, tutorials, essays and practical guides from Scribeway creators."><link rel="canonical" href="' + escape(origin) + '/">',
        '<main><h1>Scribeway</h1><ul>' + links + '</ul></main>'));
    }
    const post = await Post.findOne({ slug, ...publishedArticles }).lean();
    if (!post) return res.status(404).send(renderShell(template, 'Article unavailable | Scribeway',
      '<meta name="robots" content="noindex">', '<main><h1>Article unavailable</h1><a href="/">Browse articles</a></main>'));
    const author = /^[a-f0-9]{24}$/i.test(post.userId) ? await User.findById(post.userId).select('username').lean() : null;
    const byline = author?.username || 'Scribeway';
    const body = cleanArticle(post.content);
    const {title,description,published,modified} = articleMetadata(post, plainText(body).slice(0, 180));
    const url = new URL(articlePath(slug), origin).href;
    const schema = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: post.title,
      author: { '@type': author ? 'Person' : 'Organization', name: byline }, datePublished: published,
      dateModified: modified, image: post.image, mainEntityOfPage: url };
    const meta = '<meta name="description" content="' + escape(description) + '"><link rel="canonical" href="' + escape(url) + '">' +
      Object.entries({ 'og:type': 'article', 'og:title': title, 'og:description': description, 'og:url': url, 'og:image': post.image })
        .map(([key, value]) => '<meta property="' + key + '" content="' + escape(value) + '">').join('') +
      '<meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">' +
      JSON.stringify(schema).replaceAll('<', '\\u003c') + '</script>';
    const links = await seriesLinks(post);
    const seriesNav = post.series ? '<nav aria-label="Series">'+escape(post.series.name)+' - Part '+post.series.part+
      [links.previous,links.next].filter(Boolean).map(item=>' <a href="'+articlePath(item.slug)+'">'+escape(item.title)+'</a>').join('')+'</nav>' : '';
    const seed = { format:post.format, series:post.series, seriesLinks:links, seoTitle:post.seoTitle, seoDescription:post.seoDescription, userId:post.userId, _id:post._id, title:post.title, slug, tags:post.tags, category:post.category, image:post.image, imageAlt:post.imageAlt,
      imageCredit:post.imageCredit, byline, description:post.description, createdAt:post.createdAt, updatedAt:post.updatedAt, publishedAt:published, measureReads:readershipEnabled() };
    const initial = '<script type="application/json" id="initial-article">' + JSON.stringify(seed).replaceAll('<', '\\u003c') + '</script>';
    res.send(renderShell(template, title + ' | Scribeway', meta,
      '<main class="mx-auto max-w-2xl p-3"><a href="/">Scribeway</a><article><h1>' + escape(post.title) +
      '</h1><p>' + escape(byline) + '</p><div class="post-content">' + body + '</div>' + seriesNav + '</article></main>' + initial));
  } catch (err) { next(err); }
}
