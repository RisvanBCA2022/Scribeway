import { seriesName } from '../utils/series.js';
import { Types } from 'mongoose';
import sanitizeHtml from 'sanitize-html';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { publishedArticles, publicationOrigin, withoutBareLinks, withoutSpoilers } from '../utils/publication.js';
import { sections, editorialSection, sectionCategories } from '../../shared/topics.js';
import { publicSite } from '../utils/site.js';
import { articleFormat, formats } from '../../shared/formats.js';
import { cleanInterests, hasInterests } from '../../shared/interests.js';
import { errorHandler } from '../utils/errorHandler.js';

const escapeXml = value => String(value).replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const plain = html => sanitizeHtml(html || '', { allowedTags: [], allowedAttributes: {}, textFilter: text => text + ' ' })
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

// The first paragraph with words in it, since an article can open with a picture.
function firstText(html) {
  for (const [, paragraph] of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const text = plain(paragraph);
    if (text) return text;
  }
  return plain(html);
}

export async function availableSections(req, res, next) {
  try {
    // MongoDB's distinct planner can lose $$NOW when evaluating scheduled posts.
    const groups = await Post.aggregate([{ $match:publishedArticles },{ $group:{_id:{category:'$category',format:'$format'}} }]);
    const topics = groups.map(group=>group._id.category).filter(value=>typeof value === 'string');
    const used = new Set(groups.map(group=>articleFormat(group._id.format)));
    res.json({ formats:formats.filter(format=>used.has(format)), sections: [...new Set([...sections.filter(section => topics.some(topic => editorialSection(topic) === section)), ...topics.filter(Boolean).map(editorialSection).sort()])] });
  } catch (err) { next(err); }
}

// Limit each ordered stream before merging. Legacy articles use their creation
// date, and equal dates must paginate in the same order on both paths.
export function releasePage(match, direction, offset, limit, after) {
  const parts = typeof after === 'string' && /^(-?\d{1,15})-([a-f0-9]{24})$/.exec(after);
  if (after !== undefined && (!parts || offset))
    throw errorHandler(400,'Invalid story cursor.');
  const date = parts && new Date(Number(parts[1]));
  const id = parts && new Types.ObjectId(parts[2]);
  const comparison = direction === 1 ? '$gt' : '$lt';
  const stream = (field, publishedAt) => [
    { $match:{...match, publishedAt} },
    ...(parts ? [{ $match:{ $or:[
      { [field]:{[comparison]:date} }, { [field]:date, _id:{[comparison]:id} }
    ] } }] : []),
    { $sort:{[field]:direction,_id:direction} },
    { $limit:offset+limit },
    { $addFields:{releaseDate:'$'+field} },
  ];
  return [
    ...stream('publishedAt',{$type:'date'}),
    { $unionWith:{coll:Post.collection.name,pipeline:stream('createdAt',null)} },
    { $sort:{releaseDate:direction,_id:direction} }, { $skip:offset }, { $limit:limit }
  ];
}

// Both the initial HTML and React home page rank explicitly featured stories
// first. Treat legacy missing flags and explicit false values identically.
export function featuredPage(match, direction, offset, limit) {
  const group = featured => [
    ...releasePage({...match, featured:featured ? true : {$ne:true}},direction,0,offset+limit),
    { $addFields:{priority:{$literal:featured ? 1 : 0}} }
  ];
  return [
    ...group(true),
    { $unionWith:{coll:Post.collection.name,pipeline:group(false)} },
    { $sort:{priority:-1,releaseDate:direction,_id:direction} },
    { $skip:offset }, { $limit:limit }
  ];
}

// Every word must appear somewhere. Text inside HTML tags does not count.
const searched = ['title','subject','tags','description','content'];
export function searchWords(term) {
  return [...new Set(term.toLowerCase().trim().slice(0,120).split(/\s+/).filter(Boolean))].slice(0,8)
    .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
}
const inText = word => word + '(?![^<]*>)';
// Best match first: the whole phrase in the title, then words by where they appear.
export function relevancePage(match, words, offset, limit) {
  const found = (input, regex, points) => ({ $cond:[{ $regexMatch:{ input, regex, options:'i' } },points,0] });
  const text = field => ({ $ifNull:['$' + field,''] });
  const tags = { $reduce:{ input:{ $ifNull:['$tags',[]] }, initialValue:'', in:{ $concat:['$$value',' ','$$this'] } } };
  return [
    { $match:match },
    { $addFields:{ releaseDate:{ $ifNull:['$publishedAt','$createdAt'] }, relevance:{ $add:[
      found(text('title'),words.join('\\s+'),20),
      ...words.flatMap(word => [found(text('title'),'(^|[^\\p{L}\\p{N}])' + word,8), found(text('title'),word,4),
        found(text('subject'),word,6), found(tags,word,5), found(text('description'),word,2), found(text('content'),inText(word),1)]),
    ] } } },
    { $sort:{ relevance:-1, releaseDate:-1, _id:-1 } }, { $skip:offset }, { $limit:limit }
  ];
}

// Stories in any chosen topic or format, sent as comma-separated lists.
function interestFilter({ topics, formats:kinds }) {
  if (topics === undefined && kinds === undefined) return null;
  if ([topics, kinds].some(value => value !== undefined && (typeof value !== 'string' || value.length > 1200))) throw errorHandler(400,'Invalid interests.');
  const chosen = cleanInterests({ topics:topics?.split(','), formats:kinds?.split(',') });
  if (!hasInterests(chosen)) throw errorHandler(400,'Choose at least one interest.');
  return { $or:[
    ...(chosen.topics.length ? [{ category:{ $in:chosen.topics.flatMap(sectionCategories) } }] : []),
    ...(chosen.formats.length ? [{ format:{ $in:chosen.formats.flatMap(format => format === 'article' ? [null,'article'] : [format]) } }] : []),
  ] };
}

export async function findCards(query) {
  const { category, searchTerm = '', sort, featured } = query;
  if ((category !== undefined && typeof category !== 'string') || typeof searchTerm !== 'string')
    throw errorHandler(400, 'Choose one category and search term.');
  const match = { ...publishedArticles };
  if (query.author !== undefined) {
    if (typeof query.author !== 'string' || !/^[a-f0-9]{24}$/i.test(query.author)) throw errorHandler(400,'Invalid author.');
    match.userId = query.author;
  }
  if (query.username !== undefined) {
    if (typeof query.username !== 'string' || !query.username || query.username.length > 200) throw errorHandler(400,'Invalid author.');
    const account = await User.findOne({username:query.username}).select('_id').lean();
    if (!account) return { posts:[] };
    match.userId = String(account._id);
  }
  const series = query.series !== undefined;
  if (series) {
    if (!match.userId) throw errorHandler(400,'Choose a series author.');
    match['series.key'] = seriesName(query.series).toLowerCase();
  }
  if (query.tag !== undefined) {
    if (typeof query.tag !== 'string' || query.tag.length > 40) throw errorHandler(400,'Invalid tag.');
    match.tags = query.tag.toLowerCase();
  }
  if (query.format !== undefined) {
    if (!formats.includes(query.format)) throw errorHandler(400,'Unknown format.');
    match.format = query.format === 'article' ? {$in:[null,'article']} : query.format;
  }
  if (query.subject !== undefined) {
    if (typeof query.subject !== 'string' || !query.subject.trim() || query.subject.length > 100)
      throw errorHandler(400,'Invalid subject.');
    match.subject = { $regex:'^' + query.subject.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', $options:'i' };
  }
  if (category) match.category = { $in: sectionCategories(category) };
  const words = searchWords(searchTerm);
  const conditions = words.map(word => ({ $or:searched.map(field =>
    ({ [field]:{ $regex:field === 'content' ? inText(word) : word, $options:'i' } })) }));
  const chosen = interestFilter(query);
  if (chosen) conditions.push(chosen);
  if (conditions.length) match.$and = conditions;
  const direction = sort === 'asc' ? 1 : -1;
  const limit = Math.min(50, Math.max(1, parseInt(query.limit) || 9));
  const offset = Math.max(0, parseInt(query.startIndex) || 0);
  if (!Number.isSafeInteger(offset+limit) || (featured === 'first' && query.after !== undefined))
    throw errorHandler(400,'Invalid story pagination.');
  let page;
  if (series) {
    if (query.after !== undefined) {
      if (offset || typeof query.after !== 'string' || !/^[1-9][0-9]{0,3}$/.test(query.after))
        throw errorHandler(400,'Invalid series cursor.');
      match['series.part'] = {$gt:Number(query.after)};
    }
    page = [{$match:match},{$sort:{'series.part':1}},{$skip:offset},{$limit:limit}];
  } else if (sort === 'relevance' && words.length) {
    if (query.after !== undefined) throw errorHandler(400,'Invalid story pagination.');
    page = relevancePage(match,words,offset,limit);
  } else {
    page = featured === 'first' ? featuredPage(match,direction,offset,limit)
      : releasePage(match,direction,offset,limit,query.after);
  }
  return cardsFrom(page, undefined, match.userId);
}

export async function cardsFrom(stages, extra, userId) {
  const posts = await Post.aggregate([
    ...stages,
    { $project: { ...extra, title:1, slug:1, format:1, score:'$review.score', series:1, userId:1, image:1, imageAlt:1, description:1, category:1, publishedAt:1, createdAt:1,
      snippet: { $substrCP: ['$content', 0, 6000] } } }
  ]);
  const ids = posts.map(p => p.userId).filter(id => /^[a-f0-9]{24}$/i.test(id));
  const authors = await User.find({ _id: { $in: ids } }).select(userId ? 'username bio profilePicture' : 'username').lean();
  const names = new Map(authors.map(author => [String(author._id), author.username]));
  // Only return a public profile when this page contains that author's live work.
  const author = userId && authors.find(item => String(item._id) === userId);
  return { ...(author && {author}), posts: posts.map(({ userId, snippet:raw, ...card }) => { const snippet = withoutBareLinks(withoutSpoilers(raw)); return {
    ...card, byline: names.get(userId) || publicSite().name, excerpt: firstText(snippet).slice(0, 300)
  }; }) };
}

export async function listCards(req, res, next) {
  try { res.json(await findCards(req.query)); } catch (err) { next(err); }
}

export async function feed(req, res, next) {
  try {
    const posts = await Post.aggregate([...releasePage(publishedArticles,-1,0,30),
      { $project:{ title:1,slug:1,date:'$releaseDate',description:1 } }]);
    const origin = publicationOrigin();
    const items = posts.map(post => {
      const url = escapeXml(new URL('/posts/' + encodeURIComponent(post.slug), origin).href);
      return '<item><title>' + escapeXml(post.title) + '</title><link>' + url + '</link><guid>' + url + '</guid><pubDate>' +
        new Date(post.date).toUTCString() + '</pubDate><description>' + escapeXml(post.description || post.title) + '</description></item>';
    });
    res.type('application/rss+xml').send('<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>' + escapeXml(publicSite().name) + '</title><link>' +
      escapeXml(origin) + '</link><description>' + escapeXml(publicSite().description) + '</description>' + items.join('') + '</channel></rss>');
  } catch (err) { next(err); }
}
