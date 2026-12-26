import mongoose from 'mongoose';
import Post from '../models/postModel.js';
import { publicSite } from '../utils/site.js';
import { publishedArticles } from '../utils/publication.js';

const visitSchema = new mongoose.Schema({
  _id: String,
  postId: mongoose.Schema.Types.ObjectId,
  relatedPostId: mongoose.Schema.Types.ObjectId,
  engaged: Boolean,
  createdAt: { type: Date, expires: '31d' },
}, { versionKey: false, autoCreate: false, autoIndex: false });
const Visit = mongoose.model('ArticleVisit', visitSchema);
let indexes;
function ready() {
  indexes ??= Visit.createIndexes().catch(error => { indexes = undefined; throw error; });
  return indexes;
}

export const enabled = () => publicSite().readership;
export async function record(req, res, next) {
  try {
    if (!enabled()) return res.sendStatus(204);
    const { visit, event, postId, target } = req.body;
    if (!/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(visit) ||
      !['view','engaged','next'].includes(event) || !mongoose.isObjectIdOrHexString(postId)) return res.sendStatus(400);
    if (!await Post.exists({ _id:postId, ...publishedArticles })) return res.sendStatus(404);
    await ready();
    const filter = { _id:visit, postId };
    if (event === 'view') {
      await Visit.updateOne(filter, { $setOnInsert:{ createdAt:new Date() } }, { upsert:true });
    } else if (event === 'engaged') {
      await Visit.updateOne(filter, { $set:{ engaged:true } });
    } else {
      if (target === postId || !mongoose.isObjectIdOrHexString(target) || !await Post.exists({ _id:target, ...publishedArticles })) return res.sendStatus(400);
      await Visit.updateOne({ ...filter, relatedPostId:{ $exists:false } }, { $set:{ relatedPostId:target } });
    }
    res.sendStatus(204);
  } catch (err) { if (err.code === 11000) return res.sendStatus(204); next(err); }
}

export async function report(req, res, next) {
  try {
    if (!enabled()) return res.json({ enabled:false, rows:[] });
    await ready();
    const rows = await Visit.aggregate([
      { $match:{ createdAt:{ $gte:new Date(Date.now() - 30 * 86400000) } } },
      { $group:{ _id:'$postId', views:{ $sum:1 }, reads:{ $sum:{ $cond:['$engaged',1,0] } },
        nextClicks:{ $sum:{ $cond:['$relatedPostId',1,0] } } } },
      { $lookup:{ from:Post.collection.name, localField:'_id', foreignField:'_id', as:'post' } },
      ...(req.user.isAdmin ? [] : [{ $match:{ 'post.userId':req.user.id } }]),
      { $sort:{ views:-1, _id:1 } }, { $limit:50 },
      { $project:{ views:1, reads:1, nextClicks:1, title:{ $arrayElemAt:['$post.title',0] } } },
    ]);
    res.set('Cache-Control','private, no-store').json({ enabled:true,rows });
  } catch (err) { next(err); }
}
