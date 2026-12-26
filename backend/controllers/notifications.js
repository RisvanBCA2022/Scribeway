import mongoose from 'mongoose';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { errorHandler } from '../utils/errorHandler.js';
import { effectiveStatus } from '../utils/publication.js';
import { ownerEmail } from '../utils/site.js';

const id = mongoose.Schema.Types.ObjectId;
const noticeSchema = new mongoose.Schema({
  user:{type:id,required:true},
  kind:{type:String,enum:['waiting','request','approved','returned','reply','accepted','declined','report'],required:true},
  actor:id, post:id, comment:id,
  read:{type:Boolean,default:false},
  time:{type:Date,default:Date.now,expires:90*86400},
},{versionKey:false});
noticeSchema.index({user:1,time:-1,_id:-1});
noticeSchema.index({user:1,read:1});
noticeSchema.index({post:1});
export const Notice = mongoose.model('Notice',noticeSchema);

// A notice is a courtesy, so a failure must never undo or delay the action it describes.
async function quietly(work) {
  if (mongoose.connection.readyState !== 1) return;
  try { await work(); }
  catch { console.warn(JSON.stringify({event:'notice_failed'})); }
}

export const notify = (user,kind,about) => quietly(async () => {
  if (!mongoose.isObjectIdOrHexString(user) || String(user) === String(about.actor)) return;
  await Notice.updateOne({user,kind,read:false,...about},{$set:{time:new Date()}},{upsert:true});
});
export const notifyOwner = (kind,about) => quietly(async () => {
  const owner = await User.findOne({email:ownerEmail()}).select('_id').lean();
  if (owner) await notify(owner._id,kind,about);
});
export const clearNotices = filter => quietly(() => Notice.deleteMany(filter));

export async function countNotices(req,res,next) {
  try {
    res.set('Cache-Control','private, no-store').json({unread:await Notice.countDocuments({user:req.user.id,read:false},{limit:100})});
  } catch (error) { next(error); }
}

export async function listNotices(req,res,next) {
  try {
    const filter = {user:req.user.id};
    const {before} = req.query;
    if (before !== undefined) {
      const parts = typeof before === 'string' && /^(\d{1,15})-([a-f0-9]{24})$/.exec(before);
      if (!parts) throw errorHandler(400,'Invalid notification cursor.');
      const time = new Date(Number(parts[1]));
      filter.$or = [{time:{$lt:time}},{time,_id:{$lt:parts[2]}}];
    }
    const rows = await Notice.find(filter).sort({time:-1,_id:-1}).limit(21).lean();
    const more = rows.length > 20;
    if (more) rows.pop();
    const [people,posts] = await Promise.all([
      User.find({_id:{$in:rows.map(row=>row.actor).filter(Boolean)}}).select('username').lean(),
      Post.find({_id:{$in:rows.map(row=>row.post).filter(Boolean)}}).select('title slug status publishedAt').lean(),
    ]);
    const names = new Map(people.map(user=>[String(user._id),user.username]));
    const articles = new Map(posts.map(post=>[String(post._id),post]));
    res.set('Cache-Control','private, no-store').json({
      items:rows.map(({_id,kind,read,time,actor,post})=>{
        const article = articles.get(String(post));
        const live = Boolean(article) && effectiveStatus(article) === 'published';
        // A reader who replied earlier must not learn the title of a post made private since.
        const visible = article && (live || kind !== 'reply');
        return {_id,kind,read,time,actorName:names.get(String(actor)),
          ...(visible && {post,title:article.title,...(live && {slug:article.slug})})};
      }),
      next:more ? rows.at(-1).time.getTime()+'-'+rows.at(-1)._id : null
    });
  } catch (error) { next(error); }
}

export async function readNotices(req,res,next) {
  try {
    const until = new Date(typeof req.body?.until === 'string' ? req.body.until : NaN);
    if (!Number.isFinite(+until)) throw errorHandler(400,'Choose which notifications to mark as read.');
    await Notice.updateMany({user:req.user.id,read:false,time:{$lte:until}},{$set:{read:true}});
    res.json({read:true});
  } catch (error) { next(error); }
}
