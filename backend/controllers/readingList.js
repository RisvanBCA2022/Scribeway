import mongoose from 'mongoose';
import User from '../models/userModel.js';
import Post from '../models/postModel.js';
import { publishedArticles } from '../utils/publication.js';
import { errorHandler } from '../utils/errorHandler.js';

export async function readingList(req,res,next) {
  try {
    const account = await User.findById(req.user.id).select('bookmarks').lean();
    if (!account) throw errorHandler(404,'Account unavailable.');
    const ids = (account.bookmarks || []).map(String).reverse();
    if (req.query.postId !== undefined) {
      if (!mongoose.isObjectIdOrHexString(req.query.postId)) throw errorHandler(400,'Invalid article.');
      return res.json({ saved:ids.includes(req.query.postId.toLowerCase()) });
    }
    const articles = ids.length ? await Post.find({ _id:{$in:ids}, ...publishedArticles })
      .select('title slug category').lean() : [];
    const byId = new Map(articles.map(post=>[String(post._id),post]));
    // Keep unavailable entries removable without disclosing private metadata.
    res.json({ posts:ids.map(id=>byId.get(id) || { _id:id }) });
  } catch (error) { next(error); }
}

export async function changeBookmark(req,res,next) {
  try {
    const id = req.params.postId;
    if (!mongoose.isObjectIdOrHexString(id)) throw errorHandler(400,'Invalid article.');
    const saved = req.method === 'PUT';
    if (saved && !await Post.exists({_id:id, ...publishedArticles}))
      throw errorHandler(404,'Article unavailable.');
    const filter = { _id:req.user.id };
    if (saved) filter.$or = [{ bookmarks:id }, { 'bookmarks.99':{$exists:false} }];
    const result = await User.updateOne(filter, saved ? { $addToSet:{bookmarks:id} } : { $pull:{bookmarks:id} });
    if (!result.matchedCount) throw errorHandler(409,'Remove a story from your reading list before saving another.');
    res.json({ saved });
  } catch (error) { next(error); }
}
