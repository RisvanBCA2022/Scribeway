import Post from '../models/postModel.js';
import { subjectSlug } from '../../shared/subjects.js';
import { errorHandler } from '../utils/errorHandler.js';
import { publishedArticles } from '../utils/publication.js';
import { cardsFrom, releasePage } from './discovery.js';

const largest = 60;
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
