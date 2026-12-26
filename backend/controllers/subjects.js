import Post from '../models/postModel.js';
import { articleFormat, formats } from '../../shared/formats.js';
import { editorialSection } from '../../shared/topics.js';
import { listEntries } from '../../shared/lists.js';
import { subjectSlug } from '../../shared/subjects.js';
import { errorHandler } from '../utils/errorHandler.js';
import { publishedArticles } from '../utils/publication.js';
import { publicSite } from '../utils/site.js';
import { cardsFrom, releasePage } from './discovery.js';

const largest = 60;
const menuSize = 6;
const capitals = text => (text.match(/\p{Lu}/gu) || []).length;
// Every public subject, with the spellings that share one address.
export async function publicSubjects() {
  const groups = await Post.aggregate([{ $match:{ $and:[publishedArticles, { subject:{ $type:'string', $ne:'' } }] } }, { $group:{ _id:'$subject', count:{ $sum:1 } } }]);
  const subjects = new Map();
  for (const { _id:name, count } of groups) {
    const slug = subjectSlug(name);
    if (!slug) continue;
    const subject = subjects.get(slug) || { slug, names:[], most:0 };
    subject.names.push(name);
    // Show the most common spelling, and the one with more capitals when they are equal.
    if (count > subject.most || (count === subject.most && capitals(name) > capitals(subject.name))) Object.assign(subject, { name, most:count });
    subjects.set(slug, subject);
  }
  return subjects;
}

// Null when no public post is about it.
export async function findSubject(value) {
  const subject = (await publicSubjects()).get(subjectSlug(value));
  if (!subject) return null;
  const { posts } = await cardsFrom(releasePage({ ...publishedArticles, subject:{ $in:subject.names } }, -1, 0, largest),
    { reviewKind:'$review.kind', verdict:'$review.verdict' });
  if (!posts.length) return null;
  const review = posts.find(post => typeof post.score === 'number');
  return { slug:subject.slug, name:subject.name, ...(review && { score:review.score, verdict:review.verdict, kind:review.reviewKind }),
    posts:posts.map(({ reviewKind:_kind, verdict:_verdict, ...post }) => post) };
}

export async function readSubject(req, res, next) {
  try {
    const subject = await findSubject(req.params.subject);
    if (!subject) throw errorHandler(404, 'Nothing published about this yet.');
    res.json(subject);
  } catch (error) { next(error); }
}

// Which entries of a list have a page here, and the newest score each one got.
export async function listMatches(post) {
  const wanted = new Set(listEntries(post.content).map(({ name }) => subjectSlug(name)).filter(Boolean));
  if (!wanted.size) return {};
  const rows = await Post.aggregate([{ $match:{ $and:[publishedArticles, { subject:{ $type:'string', $ne:'' }, _id:{ $ne:post._id } }] } },
    { $project:{ subject:1, score:'$review.score', date:{ $ifNull:['$publishedAt','$createdAt'] } } }, { $sort:{ date:1, _id:1 } }]);
  const matches = {};
  for (const { subject, score } of rows) {
    const slug = subjectSlug(subject);
    if (wanted.has(slug)) matches[slug] = { ...matches[slug], ...(typeof score === 'number' && { score }) };
  }
  return matches;
}

// What the header offers: used formats and topics, and the newest subjects in each format.
export async function publicMenu() {
  const rows = await Post.aggregate([{ $match:publishedArticles },
    { $project:{ format:1, category:1, subject:1, score:'$review.score', date:{ $ifNull:['$publishedAt','$createdAt'] } } },
    { $sort:{ date:1, _id:1 } },
    { $group:{ _id:{ format:'$format', category:'$category', subject:'$subject' }, count:{ $sum:1 }, date:{ $last:'$date' }, score:{ $last:'$score' } } }]);
  const { menuPins, menuHidden } = publicSite();
  const pins = menuPins.map(subjectSlug), hidden = new Set(menuHidden.map(subjectSlug));
  const used = new Set(), topics = new Set(), subjects = new Map();
  for (const { _id:{ format:saved, category, subject:name }, count, date, score } of rows) {
    const format = articleFormat(saved), slug = subjectSlug(name);
    used.add(format);
    if (typeof category === 'string' && category && category !== 'uncategorized') topics.add(editorialSection(category));
    if (!slug || hidden.has(slug)) continue;
    const subject = subjects.get(slug) || { slug, spellings:new Map(), formats:{} };
    subject.spellings.set(name, (subject.spellings.get(name) || 0) + count);
    const seen = subject.formats[format];
    if (!seen || date > seen.date) subject.formats[format] = { date, score };
    subjects.set(slug, subject);
  }
  const place = slug => { const index = pins.indexOf(slug); return index < 0 ? pins.length : index; };
  const menus = Object.fromEntries(formats.filter(format => used.has(format)).map(format => [format, [...subjects.values()].filter(subject => subject.formats[format])
    .sort((a, b) => place(a.slug) - place(b.slug) || b.formats[format].date - a.formats[format].date || (a.slug < b.slug ? -1 : 1)).slice(0, menuSize)
    .map(({ slug, spellings, formats:own }) => ({ slug, name:[...spellings].sort((a, b) => b[1] - a[1] || capitals(b[0]) - capitals(a[0]))[0][0],
      ...(format === 'review' && typeof own.review.score === 'number' && { score:own.review.score }) }))]));
  if (menus.list) menus.list = (await Post.aggregate([...releasePage({ ...publishedArticles, format:'list' }, -1, 0, menuSize), { $project:{ title:1, slug:1 } }]))
    .map(({ title, slug }) => ({ slug, name:title, post:true }));
  return { formats:Object.keys(menus), menus, topics:[...topics].sort() };
}

export async function readMenu(req, res, next) {
  try { res.set('Cache-Control', 'no-cache').json(await publicMenu()); } catch (error) { next(error); }
}
