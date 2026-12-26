import mongoose from 'mongoose';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { errorHandler } from '../utils/errorHandler.js';

const activitySchema = new mongoose.Schema({
  actor:{type:mongoose.Schema.Types.ObjectId,required:true},
  target:{type:mongoose.Schema.Types.ObjectId,required:true},
  kind:{type:String,enum:['article','creator','comment','site'],required:true},
  action:{type:String,enum:['created','published','scheduled','archived','unpublished','updated','deleted','granted','revoked','edited','submitted','returned','trusted','reviewed','declined','kept'],required:true},
  time:{type:Date,default:Date.now,expires:90*86400}
},{versionKey:false});
activitySchema.index({kind:1,_id:-1});
export const Activity = mongoose.model('Activity',activitySchema);

// A log failure must not report an already completed mutation as unsuccessful.
// Store references only. Resolve current names and titles at read time.
export async function recordActivity(user,kind,action,target) {
  try {
    await Activity.create({actor:user.id,kind,action,target});
  } catch {
    console.warn(JSON.stringify({event:'activity_write_failed',kind,action}));
  }
}

export async function listActivity(req,res,next) {
  try {
    const {before,kind} = req.query;
    const filter = {time:{$gte:new Date(Date.now()-90*86400000)}};
    if (kind !== undefined) {
      if (!['article','creator','comment','site'].includes(kind)) throw errorHandler(400,'Invalid activity type.');
      filter.kind = kind;
    }
    if (before !== undefined) {
      if (!mongoose.isObjectIdOrHexString(before)) throw errorHandler(400,'Invalid activity cursor.');
      filter._id = {$lt:before};
    }
    const rows = await Activity.find(filter).sort({_id:-1}).limit(21).lean();
    const more = rows.length>20;
    if (more) rows.pop();
    const users = rows.flatMap(row=>row.kind==='creator' ? [row.actor,row.target] : [row.actor]);
    const posts = rows.filter(row=>row.kind==='article').map(row=>row.target);
    const [people,articles] = await Promise.all([
      User.find({_id:{$in:users}}).select('username').lean(),
      Post.find({_id:{$in:posts}}).select('title').lean()
    ]);
    const names = new Map(people.map(user=>[String(user._id),user.username]));
    const titles = new Map(articles.map(post=>[String(post._id),post.title]));
    res.set('Cache-Control','private, no-store').json({
      events:rows.map(row=>({
        ...row,actorName:names.get(String(row.actor)),
        targetName:row.kind==='site' ? 'Site settings' : row.kind==='creator' ? names.get(String(row.target)) : titles.get(String(row.target))
      })),
      next:more ? rows.at(-1)._id : null
    });
  } catch (error) { next(error); }
}
