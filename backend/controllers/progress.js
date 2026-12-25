import mongoose from 'mongoose';
import Post from '../models/postModel.js';
import { publishedArticles } from '../utils/publication.js';
import { errorHandler } from '../utils/errorHandler.js';

const maxItems = 1000;
const { ObjectId } = mongoose.Schema.Types;
const progressSchema = new mongoose.Schema({
  userId: { type:ObjectId, required:true },
  postId: { type:ObjectId, required:true, index:true },
  done: [String],
  total: Number,
  updatedAt: Date,
});
progressSchema.index({ userId:1, postId:1 }, { unique:true });
progressSchema.index({ userId:1, updatedAt:-1 });
export const Progress = mongoose.model('GuideProgress', progressSchema);

const validItems = value => Array.isArray(value) && value.length <= maxItems &&
  value.every(item => typeof item === 'string' && /^[a-z0-9]{1,16}$/.test(item));

export async function listProgress(req, res, next) {
  try {
    const rows = await Progress.find({ userId:req.user.id, 'done.0':{$exists:true} })
      .sort({updatedAt:-1}).limit(20).lean();
    const posts = rows.length ? await Post.find({ _id:{$in:rows.map(row => row.postId)}, ...publishedArticles })
      .select('title slug').lean() : [];
    const byId = new Map(posts.map(post => [String(post._id),post]));
    res.json({ guides:rows.filter(row => byId.has(String(row.postId))).map(row => ({
      ...byId.get(String(row.postId)), done:Math.min(row.done.length,row.total), total:row.total })) });
  } catch (error) { next(error); }
}

export async function readProgress(req, res, next) {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.postId)) throw errorHandler(400,'Invalid article.');
    const row = await Progress.findOne({ userId:req.user.id, postId:req.params.postId }).lean();
    res.json({ done:row?.done || [] });
  } catch (error) { next(error); }
}

export async function saveProgress(req, res, next) {
  try {
    const { postId } = req.params;
    const { add = [], remove = [], total } = req.body || {};
    if (!mongoose.isObjectIdOrHexString(postId)) throw errorHandler(400,'Invalid article.');
    if (!validItems(add) || !validItems(remove) || !Number.isInteger(total) || total < 1 || total > maxItems)
      throw errorHandler(400,'Invalid checklist progress.');
    if (!await Post.exists({ _id:postId, ...publishedArticles })) throw errorHandler(404,'Article unavailable.');
    // Send changes, not the whole list, so two devices cannot undo each other.
    const done = { $setUnion:[{ $setDifference:[{ $ifNull:['$done',[]] },remove] },add] };
    const write = () => Progress.updateOne({ userId:req.user.id, postId },
      [{ $set:{ done:{ $slice:[done,maxItems] }, total, updatedAt:'$$NOW' } }], { upsert:true, updatePipeline:true });
    try { await write(); } catch (error) {
      // Two first ticks can both try to create the record.
      if (error.code !== 11000) throw error;
      await write();
    }
    res.json({ saved:true });
  } catch (error) { next(error); }
}
