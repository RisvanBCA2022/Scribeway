import sanitizeHtml from 'sanitize-html';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { publishedArticles, publicationOrigin } from '../utils/publication.js';
import { sections, editorialSection, sectionCategories } from '../../shared/topics.js';
import { errorHandler } from '../utils/errorHandler.js';

const escapeXml = value => String(value).replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const plain = html => sanitizeHtml(html || '', { allowedTags: [], allowedAttributes: {}, textFilter: text => text + ' ' })
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

export async function availableSections(req, res, next) {
  try {
    const topics = await Post.distinct('category', publishedArticles);
    res.json({ sections: [...new Set([...sections.filter(section => topics.some(topic => editorialSection(topic) === section)), ...topics.filter(Boolean).map(editorialSection).sort()])] });
  } catch (err) { next(err); }
}

export async function listCards(req, res, next) {
  try {
    const { category, searchTerm = '', sort, featured } = req.query;
    if ((category !== undefined && typeof category !== 'string') || typeof searchTerm !== 'string')
      throw errorHandler(400, 'Choose one category and search term.');
    const match = { ...publishedArticles };
    if (req.query.author !== undefined) {
      if (typeof req.query.author !== 'string' || !/^[a-f0-9]{24}$/i.test(req.query.author)) throw errorHandler(400,'Invalid author.');
      match.userId = req.query.author;
    }
    if (req.query.tag !== undefined) {
      if (typeof req.query.tag !== 'string' || req.query.tag.length > 40) throw errorHandler(400,'Invalid tag.');
      match.tags = req.query.tag.toLowerCase();
    }
    if (category) match.category = { $in: sectionCategories(category) };
    if (searchTerm.trim()) {
      const escaped = searchTerm.trim().slice(0,120).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      match.$and = [{ $or: ['title','content'].map(field => ({ [field]: { $regex: escaped, $options:'i' } })) }];
    }
    const direction = sort === 'asc' ? 1 : -1;
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 9));
    const offset = Math.max(0, parseInt(req.query.startIndex) || 0);
    const order = featured === 'first' ? { featured: -1, releaseDate: direction, _id: direction } : { releaseDate: direction, _id: direction };
    const posts = await Post.aggregate([
      { $match: match }, { $addFields: { releaseDate: { $ifNull: ['$publishedAt', '$createdAt'] } } },
      { $sort: order }, { $skip: offset }, { $limit: limit },
      { $project: { title:1, slug:1, userId:1, image:1, imageAlt:1, description:1, category:1, publishedAt:1, createdAt:1,
        snippet: { $substrCP: ['$content', 0, 2500] } } }
    ]);
    const ids = posts.map(p => p.userId).filter(id => /^[a-f0-9]{24}$/i.test(id));
    const authors = await User.find({ _id: { $in: ids } }).select('username').lean();
    const names = new Map(authors.map(author => [String(author._id), author.username]));
    res.json({ posts: posts.map(({ userId, snippet, ...card }) => ({
      ...card, byline: names.get(userId) || 'Scribeway', excerpt: plain(snippet.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] || snippet).slice(0, 300)
    })) });
  } catch (err) { next(err); }
}

export async function feed(req, res, next) {
  try {
    const posts = await Post.aggregate([{ $match: publishedArticles }, { $addFields: { date: { $ifNull: ['$publishedAt','$createdAt'] } } },
      { $sort: { date:-1, _id:-1 } }, { $limit:30 }, { $project:{ title:1,slug:1,date:1,description:1 } }]);
    const origin = publicationOrigin();
    const items = posts.map(post => {
      const url = escapeXml(new URL('/posts/' + encodeURIComponent(post.slug), origin).href);
      return '<item><title>' + escapeXml(post.title) + '</title><link>' + url + '</link><guid>' + url + '</guid><pubDate>' +
        new Date(post.date).toUTCString() + '</pubDate><description>' + escapeXml(post.description || post.title) + '</description></item>';
    });
    res.type('application/rss+xml').send('<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Scribeway</title><link>' +
      escapeXml(origin) + '</link><description>New guides and stories from Scribeway</description>' + items.join('') + '</channel></rss>');
  } catch (err) { next(err); }
}
