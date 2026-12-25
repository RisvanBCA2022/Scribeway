import { recordActivity } from './activity.js';
import User from '../models/userModel.js';
import { errorHandler } from "../utils/errorHandler.js";
import Comment from "../models/commentModel.js";

import mongoose from 'mongoose';
import Post from '../models/postModel.js';
import { publishedArticles } from '../utils/publication.js';

async function requirePublishedPost(id) {
  if (!mongoose.isObjectIdOrHexString(id) || !await Post.exists({ _id: id, ...publishedArticles }))
    throw errorHandler(404, 'Published article not found.');
}
function validateComment(content) {
  if (typeof content !== 'string' || !content.trim() || content.length > 200)
    throw errorHandler(400, 'Enter a comment of 1 to 200 characters.');
}
export const createComment = async (req, res, next) => {
  try {
    const { content, postId, userId } = req.body;
    if (userId !== req.user.id) {
      return next(errorHandler(403, "You are not allowed to comment"));
    }
    await requirePublishedPost(postId);
    validateComment(content);
    const newComment = new Comment({
      content,
      postId,
      userId,
    });
    await newComment.save();
    res.status(200).json(newComment);
  } catch (error) {
    next(error);
  }
};
export const getpostcomments = async (req, res, next) => {
  try {
    await requirePublishedPost(req.params.postId);
    const filter = { postId:req.params.postId };
    const { limit, before } = req.query;
    const order = {createdAt:-1,_id:-1};
    // Preserve the array response for existing integrations.
    if (limit === undefined && before === undefined)
      return res.json(await Comment.find(filter).sort(order));
    if (typeof limit !== 'string' || !/^[1-9][0-9]?$/.test(limit) || Number(limit)>50)
      throw errorHandler(400,'Use a page size from 1 to 50.');
    if (before !== undefined) {
      const parts = typeof before === 'string' && /^(\d{1,15})-([a-f0-9]{24})$/.exec(before);
      if (!parts) throw errorHandler(400,'Invalid comment cursor.');
      const createdAt = new Date(Number(parts[1]));
      filter.$or = [{createdAt:{$lt:createdAt}}, {createdAt,_id:{$lt:parts[2]}}];
    }
    const rows = await Comment.find(filter).sort(order).limit(Number(limit)+1).lean();
    const more = rows.length > Number(limit);
    if (more) rows.pop();
    const last = rows.at(-1);
    const ids = [...new Set(rows.map(row=>row.userId).filter(id=>mongoose.isObjectIdOrHexString(id)))];
    const authors = ids.length ? await User.find({_id:{$in:ids}}).select('username profilePicture').lean() : [];
    const profiles = new Map(authors.map(author=>[String(author._id),author]));
    res.json({
      comments:rows.map(row=>({...row,author:profiles.get(row.userId) || null})),
      next:more ? last.createdAt.getTime()+'-'+last._id : null,
    });
  } catch (error) {
    next(error);
  }
};
export const likecomment = async (req, res, next) => {
  try {
    const comment = await Comment.findById(req.params.commentId).select('postId').lean();
    if (!comment) {
      return next(errorHandler(404, "Comment not found"));
    }

    await requirePublishedPost(comment.postId);
    const desired = req.body?.liked;
    if (desired !== undefined && typeof desired !== 'boolean')
      throw errorHandler(400,'Choose whether to like this comment.');
    const userId = req.user.id;
    const likes = { $ifNull:['$likes',[]] };
    // Older clients toggle. Newer clients request an explicit state so retrying
    // an interrupted request cannot accidentally undo a reaction.
    const add = desired ?? { $not:[{ $in:[userId,likes] }] };
    const updated = await Comment.findOneAndUpdate(
      {_id:comment._id,postId:comment.postId},
      [
        {$set:{likes:{$cond:[add,{$setUnion:[likes,[userId]]},{$setDifference:[likes,[userId]]}]}}},
        {$set:{numberOfLikes:{$size:'$likes'}}}
      ], {returnDocument:'after',updatePipeline:true}
    );
    if (!updated) throw errorHandler(404,'Comment not found.');
    res.json(updated);
  } catch (error) {
    next(error);
  }
};

export const editcomment = async (req, res, next) => {
  try {
    const comment = await Comment.findById(req.params.commentId);

    if (!comment) {
      return next(errorHandler(404, "Comment not found"));
    }
    if (comment.userId !== req.user.id && !req.user.isAdmin) {
      return next(
        errorHandler(403, "You are not allowed to edit this comment")
      );
    }

    await requirePublishedPost(comment.postId);
    validateComment(req.body.content);
    const editedComment = await Comment.findByIdAndUpdate(
      req.params.commentId,
      {
        content: req.body.content,
      },
      { returnDocument:'after' }
    );
    if (!editedComment) throw errorHandler(404,'Comment not found.');
    if (req.user.isAdmin) await recordActivity(req.user,'comment','edited',editedComment._id);
    res.status(200).json(editedComment);
  } catch (error) {
    next(error);
  }
};

export const deletecomment = async (req, res, next) => {
  try {
    const comment = await Comment.findById(req.params.commentId);
    if (!comment) {
      return next(errorHandler(404, "Comment not found"));
    }
    if (comment.userId == req.user.id || req.user.isAdmin ) {
      const removed = await Comment.findByIdAndDelete(req.params.commentId);
      if (!removed) throw errorHandler(404,'Comment not found.');
      if (req.user.isAdmin) await recordActivity(req.user,'comment','deleted',removed._id);
    res.status(200).json("Comment has been deleted"); 
    }else{

      return next(
        errorHandler(403, "You are not allowed to delete this comment")
      );
    }
    
  } catch (error) {
    next(error);
  }
};

export const getcomments = async (req, res, next) => {
  if (!req.user.isAdmin) return next(errorHandler(403, "Not allowed"));
  try {
    const startIndex = Math.max(0,parseInt(req.query.startIndex) || 0);
    const limit=Math.min(50,Math.max(1,parseInt(req.query.limit) || 9));
    const sortDirection = req.query.sort === 'desc' ? -1 : 1;

    const comments = await Comment.find()
    .sort({createdAt: sortDirection})
    .skip(startIndex)
    .limit(limit)
    const totalComments = await Comment.countDocuments()
    const now = new Date()
    const oneMonthAgo = new Date(now.getFullYear(),now.getMonth()-1,now.getDate())
    const lastMonthComments = await Comment.countDocuments({createdAt: {$gte:oneMonthAgo}})
    res.status(200).json({
        comments,totalComments,lastMonthComments
    })
    
  } catch (error) {
    next(error);
  }
};
