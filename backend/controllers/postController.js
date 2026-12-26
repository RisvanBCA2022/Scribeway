import { recordActivity } from './activity.js';
import { clearNotices, notify, notifyOwner } from './notifications.js';
import { seriesFields, seriesLinks } from '../utils/series.js';
import { reviewFields, subjectField, checkedField } from '../utils/review.js';
import { Progress } from './progress.js';
import { errorHandler } from "../utils/errorHandler.js";
import User from '../models/userModel.js';
import Post from "../models/postModel.js";

import { cleanArticle, effectiveStatus, publishedArticles } from '../utils/publication.js';
import { enabled as readershipEnabled } from './readership.js';
import { sectionCategories } from '../../shared/topics.js';
import { listEntries, listOrders, newEntry } from '../../shared/lists.js';
import { listMatches } from './subjects.js';
import { isColor } from '../../shared/coverColor.js';
import { formats } from '../../shared/formats.js';
import mongoose from 'mongoose';

function articleFields(body = {}) {
  if (!body || typeof body.title !== 'string' || !body.title.trim() || typeof body.content !== 'string')
    throw errorHandler(400, 'Enter a title and article content.');
  const content = cleanArticle(body.content);
  if (!content.trim()) throw errorHandler(400, 'Enter article content.');
  const fields = { title: body.title.trim(), content };
  for (const key of ['category', 'image', 'status', 'description', 'seoTitle', 'seoDescription', 'imageAlt', 'imageCredit']) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== 'string') throw errorHandler(400, 'Invalid article field.');
      fields[key] = body[key];
    }
  }
  if (body.imageColor !== undefined) {
    if (body.imageColor && !isColor(body.imageColor)) throw errorHandler(400, 'Invalid cover colour.');
    fields.imageColor = body.imageColor || '';
  }
  if (fields.status === 'scheduled') {
    const release = new Date(body.publishedAt);
    if (typeof body.publishedAt !== 'string' || !Number.isFinite(+release) ||
        release.toISOString() !== body.publishedAt || release <= new Date())
      throw errorHandler(400, 'Choose a future publication time.');
    fields.publishedAt = release;
  }
  if (fields.category !== undefined) {
    fields.category = fields.category.trim().toLowerCase() || 'uncategorized';
    if (fields.category.length > 50) throw errorHandler(400,'Use a section of up to 50 characters.');
  }
  if (body.format !== undefined) {
    if (!formats.includes(body.format)) throw errorHandler(400,'Choose a listed format.');
    fields.format = body.format;
  }
  if (body.subject !== undefined) fields.subject = subjectField(body.subject);
  if (body.checked !== undefined) fields.checked = checkedField(body.checked);
  // Other formats never show a score, so do not publish one they still carry.
  if (body.review !== undefined) fields.review = body.format === 'review' ? reviewFields(body.review) : null;
  if (body.listOrder !== undefined) {
    if (body.listOrder !== null && (typeof body.listOrder !== 'string' || !Object.hasOwn(listOrders, body.listOrder))) throw errorHandler(400,'Choose a listed order.');
    fields.listOrder = body.format === 'list' ? body.listOrder : null;
  }
  if (body.format === 'list' && ['published','scheduled','pending'].includes(fields.status) && listEntries(content).some(({ name }) => name === newEntry))
    throw errorHandler(400,'Name or remove the empty entries first.');
  if (body.series !== undefined) fields.series = seriesFields(body.series);
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags) || body.tags.length > 8 || body.tags.some(tag => typeof tag !== 'string' || tag.length > 40))
      throw errorHandler(400,'Use up to eight tags of up to 40 characters each.');
    fields.tags = [...new Set(body.tags.map(tag => tag.trim().toLowerCase()).filter(Boolean))];
  }
  if (typeof body.featured === 'boolean') fields.featured = body.featured;
  return fields;
}
const reviewRequired = () => errorHandler(403,'Your posts are reviewed before they go live. Submit this one for review.');
// A saved article as readers would see it, with any private edits applied. The caller has already checked access.
async function previewArticle(saved) {
  const { workingCopy, ...post } = saved;
  for (const key of ['previousRevision','olderRevisions','reviewNote']) delete post[key];
  const article = { ...post, savedAt:post.updatedAt };
  if (workingCopy) {
    const { _id, submittedAt, ...changes } = workingCopy;
    Object.assign(article, changes, { edits:submittedAt ? 'submitted' : 'private' });
  }
  if (mongoose.isObjectIdOrHexString(post.userId)) article.byline = (await User.findById(post.userId).select('username').lean())?.username;
  if (article.series) article.seriesLinks = await seriesLinks(article);
  if (article.format === 'list') article.listMatches = await listMatches(article);
  return { ...article, content:cleanArticle(article.content) };
}
const isPublic = status => status === 'published' || status === 'scheduled';

// Scheduled posts go public by themselves, so a writer losing direct publishing must not leave any behind.
export const holdUpcoming = (userId,status) => Post.updateMany(
  {userId,status:'scheduled',$expr:{$gt:['$publishedAt','$$NOW']}},{$set:{status,publishedAt:null}});

export const createpost = async (req, res, next) => {
  if (req.user.role === 'user') {
    return next(errorHandler(403, "You are not allowed to create a post"));
  }
  if (!req.body?.title || !req.body.content) {
    return next(errorHandler(400, "Please provide all required fields"));
  }

  try {
    const fields = articleFields(req.body);
    if (!req.user.isAdmin) delete fields.featured;
    if (!req.user.canPublish && isPublic(fields.status)) throw reviewRequired();
    const customSlug = req.body.customSlug ?? '';
    if (typeof customSlug !== 'string' || customSlug.length > 100 ||
        (customSlug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(customSlug)))
      throw errorHandler(400, 'Use lowercase letters, numbers and single hyphens in the URL.');
    const slug = customSlug || fields.title
      .split(" ")
      .join("-")
      .toLowerCase()
      .replace(/[^a-zA-Z0-9-]/g, "");

    const newPost = new Post({
      ...fields,
      status: fields.status || 'draft',
      publishedAt: fields.status === 'published' ? new Date() : fields.publishedAt,
      image: fields.image || '',
      slug: slug || new mongoose.Types.ObjectId().toString(),
      userId: req.user.id,
    });
    const savedPost = await newPost.save();
    const action = {draft:'created',pending:'submitted'}[savedPost.status] || savedPost.status;
    await recordActivity(req.user,'article',action,savedPost._id);
    if (action === 'submitted') await notifyOwner('waiting',{actor:req.user.id,post:savedPost._id});
    res.status(201).json(savedPost);
  } catch (error) {
    if (error.keyPattern?.['series.part']) return next(errorHandler(409, 'This part number is taken. Choose a different one.'));
    if (error.code === 11000) return next(errorHandler(409, error.keyPattern?.slug ? "Choose a different article URL." : "Choose a different headline."));
    next(error);
  }
};

export const getposts = (req, res, next) => listPosts(req, res, next, publishedArticles);
export const workspacePosts = (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  const scope = req.user.isAdmin ? {} : { userId:req.user.id };
  const state = req.query.visibility;
  if (state === 'published') Object.assign(scope, publishedArticles);
  else if (state === 'scheduled') {
    scope.status = 'scheduled';
    scope.$expr = { $gt:['$publishedAt','$$NOW'] };
  } else if (state === 'pending') scope.$or = [{status:'pending'},{'workingCopy.submittedAt':{$type:'date'}}];
  else if (state === 'draft' || state === 'archived') scope.status = state;
  else if (state !== undefined) return next(errorHandler(400, 'Unknown article visibility.'));
  return listPosts(req, res, next, scope);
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
    if (req.query.postId && visibility !== publishedArticles) query.select('+previousRevision +olderRevisions +workingCopy +reviewNote');
    const compact = visibility !== publishedArticles && req.query.view === 'table' && !req.query.postId;
    if (compact) query.select('title slug category format status publishedAt updatedAt userId reviewNote workingCopy.savedAt workingCopy.submittedAt');
    const posts = await query.sort({updatedAt: sortDirection, _id:sortDirection}).skip(startIndex).limit(limit).lean();

    for (const post of posts) {
      if (post.status === 'scheduled') post.status = effectiveStatus(post);
    }
    if (req.query.view === 'preview' && req.query.postId && visibility !== publishedArticles)
      return res.json({ posts:await Promise.all(posts.map(previewArticle)) });
    if (compact) {
      const ids = req.user.isAdmin ? posts.map(post=>post.userId).filter(id=>mongoose.isObjectIdOrHexString(id)) : [];
      const authors = ids.length ? await User.find({_id:{$in:ids}}).select('username').lean() : [];
      const names = new Map(authors.map(user=>[String(user._id),user.username]));
      return res.json({ posts:posts.map(({userId,reviewNote,...post})=>({...post,
        ...(names.has(userId) && {author:names.get(userId)}), ...(reviewNote && {returned:true})})) });
    }
    let byline;
    if (req.query.slug && posts[0] && mongoose.isObjectIdOrHexString(posts[0].userId)) {
      byline = (await User.findById(posts[0].userId).select('username').lean())?.username;
    }
    if (req.query.slug && visibility === publishedArticles) {
      const links = posts[0]?.series ? await seriesLinks(posts[0]) : undefined;
      if (posts[0]?.format === 'list') posts[0].listMatches = await listMatches(posts[0]);
      return res.json({posts:posts.map(post=>({...post,byline,seriesLinks:links,
        measureReads:readershipEnabled(),content:cleanArticle(post.content)}))});
    }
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
        await Progress.deleteMany({postId:removed._id});
        await recordActivity(req.user,'article','deleted',removed._id);
        await clearNotices({post:removed._id});
        res.status(200).json('The post has been deleted')
    } catch (error) {
        next(error)
    }
}

function versionFilter(req) {
  const {workingVersion, updatedAt} = req.body;
  if (updatedAt != null && typeof updatedAt !== 'string')
    throw errorHandler(400,'Invalid article version.');
  if (workingVersion != null && !mongoose.isObjectIdOrHexString(workingVersion))
    throw errorHandler(400,'Invalid working copy version.');
  return {
    _id:req.params.postId,
    ...(req.user.isAdmin ? {} : {userId:req.user.id}),
    'workingCopy._id':workingVersion || {$exists:false},
  };
}

async function changeWorkingCopy(req,res) {
  const filter = versionFilter(req);
  const discard = req.body.intent === 'discardWorkingCopy';
  const submit = req.body.intent === 'submitWorkingCopy';
  if (!req.body.updatedAt || (discard && !req.body.workingVersion))
    throw errorHandler(400,'Load the latest version first.');
  let update;
  if (discard) {
    update = { $unset:{workingCopy:1,reviewNote:1} };
  } else {
    const copy = articleFields({...req.body,status:undefined});
    if (!req.user.isAdmin) delete copy.featured;
    update = { $set:{workingCopy:{...copy,_id:new mongoose.Types.ObjectId(),savedAt:new Date(),
      ...(submit && {submittedAt:new Date()})}}, ...(submit && {$unset:{reviewNote:1}}) };
  }
  // Keep public dates and revision history untouched until publication.
  const post = await Post.findOneAndUpdate(
    {...filter,updatedAt:req.body.updatedAt,...publishedArticles},update,
    { returnDocument:'after',runValidators:true,timestamps:false}
  ).select('+workingCopy +previousRevision +olderRevisions +reviewNote').lean();
  if (!post) throw errorHandler(409,'Article unavailable or changed. Reload before saving.');
  if (submit) {
    await recordActivity(req.user,'article','submitted',post._id);
    await notifyOwner('waiting',{actor:req.user.id,post:post._id});
  } else await clearNotices({kind:'waiting',post:post._id});
  res.json({...post,status:'published',content:cleanArticle(post.content)});
}

async function sendBack(req,res) {
  if (!req.user.isAdmin) throw errorHandler(403,'Only the owner can send a post back.');
  const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
  if (!note || note.length > 1000) throw errorHandler(400,'Write a note of up to 1,000 characters.');
  if (!req.body.updatedAt) throw errorHandler(400,'Load the latest version first.');
  const filter = {...versionFilter(req),updatedAt:req.body.updatedAt};
  // Edits to a live post stay as its private copy. A new post becomes a draft again.
  const edits = Boolean(req.body.workingVersion);
  const post = await Post.findOneAndUpdate(
    edits ? {...filter,...publishedArticles,'workingCopy.submittedAt':{$type:'date'}} : {...filter,status:'pending'},
    edits ? {$set:{reviewNote:note,'workingCopy._id':new mongoose.Types.ObjectId()},$unset:{'workingCopy.submittedAt':1}}
      : {$set:{status:'draft',reviewNote:note}},
    { returnDocument:'after',runValidators:true,timestamps:!edits }
  ).select('+workingCopy +previousRevision +olderRevisions +reviewNote').lean();
  if (!post) throw errorHandler(409,'This post is no longer waiting, or it changed. Reload it.');
  await recordActivity(req.user,'article','returned',post._id);
  await clearNotices({kind:'waiting',post:post._id});
  await notify(post.userId,'returned',{actor:req.user.id,post:post._id});
  res.json({...post,status:edits ? 'published' : post.status,content:cleanArticle(post.content)});
}

export const updatepost = async (req, res, next) => {
  if(req.user.id !== req.params.userId){
    return next(errorHandler(403,'You are not allowed to update this post'))
  }
  try {
    if (req.body?.intent !== undefined) {
      if (req.body.intent === 'sendBack') return await sendBack(req,res);
      if (!['saveWorkingCopy','submitWorkingCopy','discardWorkingCopy'].includes(req.body.intent))
        throw errorHandler(400,'Unknown editing action.');
      return await changeWorkingCopy(req,res);
    }
    const fields = articleFields(req.body);
    const filter = versionFilter(req);
    if (!req.user.isAdmin) delete fields.featured;
    const existing = await Post.findOne({ _id:req.params.postId, ...(req.user.isAdmin ? {} : {userId:req.user.id}) }).select('+previousRevision +olderRevisions +reviewNote +workingCopy').lean();
    if (!existing) throw errorHandler(404, 'Article not found.');
    const current = effectiveStatus(existing);
    if (!req.user.canPublish) {
      // Without a stated status an edit would apply to whatever is live.
      fields.status ??= current;
      if (isPublic(fields.status)) throw reviewRequired();
    }
    const answered = fields.status === 'pending' || isPublic(fields.status);
    if (current === 'published' && !existing.publishedAt && fields.status !== 'scheduled')
      fields.publishedAt = existing.createdAt;
    else if (fields.status === 'published' && (!existing.publishedAt || current === 'scheduled'))
      fields.publishedAt = new Date();
    if (current === 'scheduled' && ['draft', 'pending', 'archived'].includes(fields.status))
      fields.publishedAt = null;
    if (current === 'published') {
      // Keep the compatibility field and up to four earlier published snapshots.
      fields.olderRevisions = [existing.previousRevision, ...(existing.olderRevisions || [])]
        .filter(Boolean).slice(0, 4);
      fields.previousRevision = Object.fromEntries(['title','content','category','format','subject','checked','listOrder','review','series','tags','image','description','seoTitle','seoDescription','imageAlt','imageCredit','imageColor','featured','updatedAt'].filter(key => existing[key] != null).map(key => [key,existing[key]]));
    }
    const updatePost = await Post.findOneAndUpdate(
      { ...filter, updatedAt: req.body.updatedAt || existing.updatedAt },
      {
        $unset:{workingCopy:1,...(answered && {reviewNote:1})},
        $set: fields
      },{ returnDocument:'after', runValidators:true}
    )
    
    if (!updatePost) throw errorHandler(409, "Article changed. Reload before saving.");
    const changed = fields.status && fields.status !== current;
    const action = !changed ? 'updated' : fields.status === 'pending' ? 'submitted' :
      fields.status === 'draft' ? (isPublic(current) ? 'unpublished' : 'updated') : fields.status;
    await recordActivity(req.user,'article',action,existing._id);
    const waiting = existing.status === 'pending' || Boolean(existing.workingCopy?.submittedAt);
    if (action === 'submitted') await notifyOwner('waiting',{actor:req.user.id,post:existing._id});
    else if (waiting && fields.status !== undefined && fields.status !== 'pending') {
      await clearNotices({kind:'waiting',post:existing._id});
      if (isPublic(fields.status)) await notify(existing.userId,'approved',{actor:req.user.id,post:existing._id});
    }
    res.status(200).json({ ...updatePost.toObject(),
      reviewNote: answered ? undefined : existing.reviewNote,
      previousRevision: fields.previousRevision ?? existing.previousRevision,
      olderRevisions: fields.olderRevisions ?? existing.olderRevisions });
  } catch (error) {
    if (error.keyPattern?.['series.part']) return next(errorHandler(409, 'This part number is taken. Choose a different one.'));
    next(error)
  }

}

