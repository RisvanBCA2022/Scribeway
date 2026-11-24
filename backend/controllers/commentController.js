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
    const commments = await Comment.find({ postId: req.params.postId }).sort({
      createdAt: -1,
    });
    res.status(200).json(commments);
  } catch (error) {
    next(error);
  }
};
export const likecomment = async (req, res, next) => {
  try {
    const comment = await Comment.findById(req.params.commentId);
    if (!comment) {
      return next(errorHandler(404, "Comment not found"));
    }

    await requirePublishedPost(comment.postId);
    const userIndex = comment.likes.indexOf(req.user.id);
    if (userIndex === -1) {
      comment.numberOfLikes += 1;
      comment.likes.push(req.user.id);
    } else {
      comment.numberOfLikes -= 1;
      comment.likes.splice(userIndex, 1);
    }
    await comment.save();
    res.status(200).json(comment);
  } catch (error) {
    next(error);
  }
};

export const editcomment = async (req, res, next) => {
  try {
    const comment = await Comment.findById(req.params.commentId);

    if (!comment) {
      return next(errorHandler(404, "Comment not founc"));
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
      { new: true }
    );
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
      await Comment.findByIdAndDelete(req.params.commentId);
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
    const startIndex = parseInt(req.query.startIndex) || 0;
    const limit=parseInt(req.query.limit) || 9;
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
