import mongoose from 'mongoose';
import Comment from '../models/commentModel.js';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { reportReasons } from '../../shared/comments.js';
import { errorHandler } from '../utils/errorHandler.js';
import { effectiveStatus, publishedArticles } from '../utils/publication.js';
import { recordActivity } from './activity.js';
import { clearNotices, notifyOwner } from './notifications.js';

const id = { type:mongoose.Schema.Types.ObjectId, required:true };
const reportSchema = new mongoose.Schema({ comment:id, reporter:id, reason:{ type:String, required:true }, details:{ type:String, maxlength:300 },
  time:{ type:Date, default:Date.now } }, { versionKey:false });
reportSchema.index({ comment:1, reporter:1 }, { unique:true });
export const Report = mongoose.model('CommentReport', reportSchema);

// The list skips reports whose comment is gone, so a failed cleanup must not undo a removal.
export async function clearReports(comment) {
  if (mongoose.connection.readyState !== 1) return;
  try { await Report.deleteMany({ comment }); }
  catch { console.warn(JSON.stringify({ event:'report_cleanup_failed' })); }
  await clearNotices({ kind:'report', comment });
}

export async function reportComment(req, res, next) {
  try {
    const { commentId } = req.params;
    const { reason, details = '' } = req.body || {};
    if (!mongoose.isObjectIdOrHexString(commentId)) throw errorHandler(400, 'Invalid comment.');
    if (typeof reason !== 'string' || !Object.hasOwn(reportReasons, reason)) throw errorHandler(400, 'Choose a reason.');
    if (typeof details !== 'string' || details.trim().length > 300) throw errorHandler(400, 'Keep the details to 300 characters.');
    const comment = await Comment.findOne({ _id:commentId, deleted:{ $ne:true } }).select('postId userId').lean();
    if (!comment || !mongoose.isObjectIdOrHexString(comment.postId) || !await Post.exists({ _id:comment.postId, ...publishedArticles }))
      throw errorHandler(404, 'That comment was removed.');
    if (comment.userId === req.user.id) throw errorHandler(400, 'You can edit or delete your own comment.');
    // Reporting again updates the first report.
    await Report.updateOne({ comment:comment._id, reporter:req.user.id }, { $set:{ reason, details:details.trim(), time:new Date() } }, { upsert:true });
    if (!req.user.isAdmin) await notifyOwner('report', { post:comment.postId, comment:comment._id });
    res.status(201).json({ reported:true });
  } catch (error) { next(error); }
}

export async function listReports(req, res, next) {
  try {
    const groups = await Report.aggregate([{ $sort:{ time:1, _id:1 } },
      { $group:{ _id:'$comment', count:{ $sum:1 }, first:{ $min:'$time' }, reports:{ $push:{ reason:'$reason', details:'$details', reporter:'$reporter' } } } },
      { $sort:{ first:1, _id:1 } }]);
    const comments = new Map((await Comment.find({ _id:{ $in:groups.map(group => group._id) }, deleted:{ $ne:true } }).select('content userId postId').lean())
      .map(comment => [String(comment._id), comment]));
    const waiting = groups.filter(group => comments.has(String(group._id)));
    const shown = waiting.slice(0, 20);
    const people = shown.flatMap(group => [comments.get(String(group._id)).userId, ...group.reports.slice(0, 10).map(report => report.reporter)])
      .filter(value => mongoose.isObjectIdOrHexString(value));
    const [users, posts] = await Promise.all([
      User.find({ _id:{ $in:people } }).select('username').lean(),
      Post.find({ _id:{ $in:shown.map(group => comments.get(String(group._id)).postId).filter(value => mongoose.isObjectIdOrHexString(value)) } }).select('title slug status publishedAt').lean(),
    ]);
    const names = new Map(users.map(user => [String(user._id), user.username]));
    const articles = new Map(posts.map(post => [String(post._id), post]));
    res.set('Cache-Control', 'private, no-store').json({ total:waiting.length, reports:shown.map(group => {
      const comment = comments.get(String(group._id));
      const post = articles.get(comment.postId);
      return { _id:group._id, count:group.count, content:comment.content, author:names.get(comment.userId) || 'Deleted account',
        title:post?.title, slug:post && effectiveStatus(post) === 'published' ? post.slug : undefined,
        reasons:group.reports.slice(0, 10).map(({ reason, details, reporter }) => ({ reason, details, by:names.get(String(reporter)) || 'Deleted account' })) };
    }) });
  } catch (error) { next(error); }
}

export async function dismissReports(req, res, next) {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.commentId)) throw errorHandler(400, 'Invalid comment.');
    await Report.deleteMany({ comment:req.params.commentId });
    await clearNotices({ kind:'report', comment:req.params.commentId });
    await recordActivity(req.user, 'comment', 'kept', req.params.commentId);
    res.json({ dismissed:true });
  } catch (error) { next(error); }
}
