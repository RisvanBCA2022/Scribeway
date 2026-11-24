import { errorHandler } from "../utils/errorHandler.js";
import User from '../models/userModel.js';
import Post from "../models/postModel.js";

import { cleanArticle, publishedArticles } from '../utils/publication.js';
import { enabled as readershipEnabled } from './readership.js';
import { sectionCategories } from '../../shared/topics.js';
import mongoose from 'mongoose';

function articleFields(body) {
  if (typeof body.title !== 'string' || !body.title.trim() || typeof body.content !== 'string')
    throw errorHandler(400, 'Enter a title and article content.');
  const content = cleanArticle(body.content);
  if (!content.trim()) throw errorHandler(400, 'Enter article content.');
  const fields = { title: body.title.trim(), content };
  for (const key of ['category', 'image', 'status', 'description', 'imageAlt', 'imageCredit']) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== 'string') throw errorHandler(400, 'Invalid article field.');
      fields[key] = body[key];
    }
  }
  if (fields.category !== undefined) {
    fields.category = fields.category.trim().toLowerCase() || 'uncategorized';
    if (fields.category.length > 50) throw errorHandler(400,'Use a section of up to 50 characters.');
  }
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags) || body.tags.length > 8 || body.tags.some(tag => typeof tag !== 'string' || tag.length > 40))
      throw errorHandler(400,'Use up to eight tags of up to 40 characters each.');
    fields.tags = [...new Set(body.tags.map(tag => tag.trim().toLowerCase()).filter(Boolean))];
  }
  if (typeof body.featured === 'boolean') fields.featured = body.featured;
  return fields;
}
export const createpost = async (req, res, next) => {
  if (req.user.role === 'user') {
    return next(errorHandler(403, "You are not allowed to create a post"));
  }
  if (!req.body.title || !req.body.content) {
    return next(errorHandler(400, "Please provide all required fields"));
  }

  try {
    const fields = articleFields(req.body);
    if (!req.user.isAdmin) delete fields.featured;
    const slug = fields.title
      .split(" ")
      .join("-")
      .toLowerCase()
      .replace(/[^a-zA-Z0-9-]/g, "");

    const newPost = new Post({
      ...fields,
      status: fields.status || 'draft',
      publishedAt: fields.status === 'published' ? new Date() : undefined,
      image: fields.image || '',
      slug: slug || new mongoose.Types.ObjectId().toString(),
      userId: req.user.id,
    });
    const savedPost = await newPost.save();
    res.status(201).json(savedPost);
  } catch (error) {
    next(error);
  }
};

export const getposts = (req, res, next) => listPosts(req, res, next, publishedArticles);
export const workspacePosts = (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  return listPosts(req, res, next, req.user.isAdmin ? {} : {userId:req.user.id});
};
async function listPosts(req, res, next, visibility) {
  try {
    const startIndex = Math.max(0, parseInt(req.query.startIndex) || 0);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 9));
    const sortDirection = (req.query.order ?? req.query.sort) === "asc" ? 1 : -1;
    for (const key of ['category', 'slug', 'postId', 'searchTerm']) {
      if (req.query[key] !== undefined && typeof req.query[key] !== 'string') throw errorHandler(400, 'Invalid search filter.');
    }
    if (req.query.postId && !mongoose.isObjectIdOrHexString(req.query.postId)) throw errorHandler(400, 'Invalid article ID.');
    const search = (req.query.searchTerm || '').slice(0, 120).replace(/[.*+?^${}()|[\]\\]/g, char => '\\' + char);
    const query = Post.find({
      $and: [visibility],
      ...(req.query.category && { category: { $in: sectionCategories(req.query.category) } }),
      ...(req.query.slug && { slug: req.query.slug }),
      ...(req.query.postId && {_id: req.query.postId}),
      ...(req.query.searchTerm && {
        $or: [
            {title:{$regex:search, $options:'i'}},
            {content:{$regex:search, $options:'i'}},
        ]
      })
    });
    if (req.query.postId && visibility !== publishedArticles) query.select('+previousRevision');
    const posts = await query.sort({updatedAt: sortDirection}).skip(startIndex).limit(limit).lean();

    let byline;
    if (req.query.slug && posts[0] && mongoose.isObjectIdOrHexString(posts[0].userId)) {
      byline = (await User.findById(posts[0].userId).select('username').lean())?.username;
    }
    if (req.query.slug && visibility === publishedArticles) return res.json({ posts: posts.map(post => ({ ...post, byline, measureReads: readershipEnabled(), content: cleanArticle(post.content) })) });
    const totalPosts = await Post.countDocuments(visibility)

    const now = new Date()

    const oneMonthAgo = new Date(
        now.getFullYear(),
        now.getMonth() - 1,
        now.getDate()
    )

    const lastMonthPosts = await Post.countDocuments({
        ...visibility, createdAt: {$gte: oneMonthAgo}
    })

    res.status(200).json({
        posts: posts.map(post => ({ ...post, byline, content: cleanArticle(post.content) })),
        totalPosts,
        lastMonthPosts,
    })

  } catch (error) {
    next(error);
  }
};

export const deletepost = async (req, res, next) => {

    if(req.user.id !== req.params.userId){
        return next(errorHandler(403,'You are not allowed to delete this post'))
    }
    try {
        
        const removed = await Post.findOneAndDelete({ _id:req.params.postId, ...(req.user.isAdmin ? {} : {userId:req.user.id}) });
        if (!removed) throw errorHandler(404,'Article unavailable.');
        res.status(200).json('The post has been deleted')
    } catch (error) {
        next(error)
    }
}

export const updatepost = async (req, res, next) => {
  if(req.user.id !== req.params.userId){
    return next(errorHandler(403,'You are not allowed to update this post'))
  }
  try {
    const fields = articleFields(req.body);
    if (!req.user.isAdmin) delete fields.featured;
    const existing = await Post.findOne({ _id:req.params.postId, ...(req.user.isAdmin ? {} : {userId:req.user.id}) }).lean();
    if (!existing) throw errorHandler(404, 'Article not found.');
    if (fields.status === 'published' && !existing.publishedAt)
      fields.publishedAt = existing.status === 'draft' ? new Date() : existing.createdAt;
    if (existing.status !== 'draft') {
      fields.previousRevision = Object.fromEntries(['title','content','category','tags','image','description','imageAlt','imageCredit','featured','updatedAt'].filter(key => existing[key] != null).map(key => [key,existing[key]]));
    }
    const updatePost = await Post.findOneAndUpdate(
      { _id: existing._id, updatedAt: req.body.updatedAt || existing.updatedAt },
      {
        $set: fields
      },{new:true, runValidators:true}
    )
    
    if (!updatePost) throw errorHandler(409, "Article changed. Reload before saving.");
    res.status(200).json(updatePost)
  } catch (error) {
    next(error)
  }

}

