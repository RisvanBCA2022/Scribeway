import { recordActivity } from './activity.js';
import { clearReports } from './commentReports.js';
import { clearNotices, notify } from './notifications.js';
import User from '../models/userModel.js';
import { errorHandler } from "../utils/errorHandler.js";
import Comment from "../models/commentModel.js";

import mongoose from 'mongoose';
import Post from '../models/postModel.js';
import { publishedArticles } from '../utils/publication.js';
import { commentLimit } from '../../shared/comments.js';

const live = { deleted:{$ne:true} };
const shownReplies = 3;
const cursor = row => row.createdAt.getTime()+'-'+row._id;
function readCursor(value) {
  const parts = typeof value === 'string' && /^(\d{1,15})-([a-f0-9]{24})$/.exec(value);
  if (!parts) throw errorHandler(400,'Invalid comment cursor.');
  return { createdAt:new Date(Number(parts[1])), id:parts[2] };
}
async function withAuthors(rows) {
  const ids = [...new Set(rows.flatMap(row=>[row.userId,row.replyTo]).filter(id=>mongoose.isObjectIdOrHexString(id)))];
  const authors = ids.length ? await User.find({_id:{$in:ids}}).select('username profilePicture').lean() : [];
  const profiles = new Map(authors.map(author=>[String(author._id),author]));
  return rows.map(row=>({...row,author:profiles.get(row.userId) || null,
    ...(row.replyTo && {replyToName:profiles.get(row.replyTo)?.username})}));
}

async function requirePublishedPost(id) {
  if (!mongoose.isObjectIdOrHexString(id) || !await Post.exists({ _id: id, ...publishedArticles }))
    throw errorHandler(404, 'Published article not found.');
}
function validateComment(content) {
  if (typeof content !== 'string' || !content.trim() || content.length > commentLimit)
    throw errorHandler(400, 'Enter a comment of 1 to ' + commentLimit + ' characters.');
}
export const createComment = async (req, res, next) => {
  try {
    const { content, postId, userId } = req.body;
    if (userId !== req.user.id) {
      return next(errorHandler(403, "You are not allowed to comment"));
    }
    await requirePublishedPost(postId);
    validateComment(content);
    const { replyingTo } = req.body;
    let target;
    if (replyingTo !== undefined) {
      if (!mongoose.isObjectIdOrHexString(replyingTo)) throw errorHandler(400,'Invalid comment.');
      target = await Comment.findOne({_id:replyingTo,postId,...live}).select('parentId userId').lean();
      if (!target) throw errorHandler(404,'That comment was removed.');
    }
    const newComment = new Comment({
      content: content.trim(),
      postId,
      userId,
      ...(target && {parentId:target.parentId || target._id}),
      ...(target?.parentId && {replyTo:target.userId}),
    });
    await newComment.save();
    // The thread may have been deleted while this reply was being saved.
    if (target && !await Comment.exists({_id:newComment.parentId})) {
      await Comment.deleteOne({_id:newComment._id});
      throw errorHandler(404,'That comment was removed.');
    }
    if (target) await notify(target.userId,'reply',{actor:req.user.id,post:postId,comment:newComment._id});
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
      return res.json(await Comment.find({...filter,...live}).sort(order));
    if (typeof limit !== 'string' || !/^[1-9][0-9]?$/.test(limit) || Number(limit)>50)
      throw errorHandler(400,'Use a page size from 1 to 50.');
    filter.parentId = null;
    if (before !== undefined) {
      const {createdAt,id} = readCursor(before);
      filter.$or = [{createdAt:{$lt:createdAt}}, {createdAt,_id:{$lt:id}}];
    }
    const rows = await Comment.find(filter).sort(order).limit(Number(limit)+1).lean();
    const more = rows.length > Number(limit);
    if (more) rows.pop();
    const [threads,total] = await Promise.all([
      rows.length ? Comment.aggregate([
        { $match:{parentId:{$in:rows.map(row=>row._id)}} }, { $sort:{createdAt:1,_id:1} },
        { $group:{_id:'$parentId',count:{$sum:1},rows:{$push:'$$ROOT'}} },
        { $project:{count:1,rows:{$slice:['$rows',shownReplies]}} },
      ]) : [],
      Comment.countDocuments({postId:req.params.postId,...live}),
    ]);
    const byParent = new Map(threads.map(thread=>[String(thread._id),thread]));
    const people = await withAuthors([...rows,...threads.flatMap(thread=>thread.rows)]);
    const roots = people.slice(0,rows.length);
    res.json({
      comments:roots.map(row=>{
        const thread = byParent.get(String(row._id));
        return {...row, replies:people.slice(rows.length).filter(reply=>String(reply.parentId)===String(row._id)),
          replyCount:thread?.count || 0,
          nextReply:thread?.count > shownReplies ? cursor(thread.rows.at(-1)) : null};
      }),
      total, next:more ? cursor(rows.at(-1)) : null,
    });
  } catch (error) {
    next(error);
  }
};
export const getreplies = async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.commentId)) throw errorHandler(400,'Invalid comment.');
    const root = await Comment.findById(req.params.commentId).select('postId').lean();
    if (!root) throw errorHandler(404,'Comment not found.');
    await requirePublishedPost(root.postId);
    const {createdAt,id} = readCursor(req.query.after);
    const rows = await Comment.find({parentId:root._id,$or:[{createdAt:{$gt:createdAt}},{createdAt,_id:{$gt:id}}]})
      .sort({createdAt:1,_id:1}).limit(21).lean();
    const more = rows.length > 20;
    if (more) rows.pop();
    res.json({ replies:await withAuthors(rows), nextReply:more ? cursor(rows.at(-1)) : null });
  } catch (error) { next(error); }
};
export const likecomment = async (req, res, next) => {
  try {
    const comment = await Comment.findOne({_id:req.params.commentId,...live}).select('postId').lean();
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
      {_id:comment._id,postId:comment.postId,...live},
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
    const comment = await Comment.findOne({_id:req.params.commentId,...live});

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
    const editedComment = await Comment.findOneAndUpdate(
      { _id:req.params.commentId, ...live },
      {
        content: req.body.content.trim(),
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
    const comment = await Comment.findOne({_id:req.params.commentId,...live});
    if (!comment) {
      return next(errorHandler(404, "Comment not found"));
    }
    if (comment.userId == req.user.id || req.user.isAdmin ) {
      // Keep an empty marker while others' replies still need it for context.
      const removed = await Comment.exists({parentId:comment._id})
        ? await Comment.findOneAndUpdate({_id:comment._id,...live},
          { $set:{deleted:true,content:'',userId:'deleted',likes:[],numberOfLikes:0} })
        : await Comment.findByIdAndDelete(comment._id);
      if (!removed) throw errorHandler(404,'Comment not found.');
      await clearNotices({comment:comment._id});
      await clearReports(comment._id);
      if (comment.parentId && !await Comment.exists({parentId:comment.parentId}))
        await Comment.deleteOne({_id:comment.parentId,deleted:true});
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

    const comments = await Comment.find(live)
    .sort({createdAt: sortDirection})
    .skip(startIndex)
    .limit(limit)
    const totalComments = await Comment.countDocuments(live)
    const now = new Date()
    const oneMonthAgo = new Date(now.getFullYear(),now.getMonth()-1,now.getDate())
    const lastMonthComments = await Comment.countDocuments({...live,createdAt: {$gte:oneMonthAgo}})
    res.status(200).json({
        comments,totalComments,lastMonthComments
    })
    
  } catch (error) {
    next(error);
  }
};
