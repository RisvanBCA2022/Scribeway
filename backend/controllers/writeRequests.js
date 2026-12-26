import User from '../models/userModel.js';
import { recordActivity } from './activity.js';
import { clearNotices, notify, notifyOwner } from './notifications.js';
import { errorHandler } from '../utils/errorHandler.js';
import { isOwnerEmail } from '../utils/site.js';
import { requestPause, sessionUser } from '../utils/session.js';

const waiting = { creatorApproved:{$ne:true}, 'writeRequest.askedAt':{$type:'date'}, 'writeRequest.declinedAt':{$exists:false} };

export async function askToWrite(req, res, next) {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message || message.length > 500) throw errorHandler(400, 'Write a message of up to 500 characters.');
    if (req.user.role !== 'user') throw errorHandler(409, 'You can already write here.');
    if (isOwnerEmail(req.user.email)) throw errorHandler(409, 'Sign in with Google to use the owner account.');
    const user = await User.findOneAndUpdate({ _id:req.user.id, creatorApproved:{$ne:true},
      $or:[{'writeRequest.declinedAt':{$exists:false}}, {'writeRequest.declinedAt':{$lte:new Date(Date.now() - requestPause)}}] },
    { $set:{writeRequest:{message, askedAt:new Date()}} }, { returnDocument:'after', runValidators:true });
    if (!user) throw errorHandler(409, 'You cannot send a request right now.');
    await notifyOwner('request', { actor:req.user.id });
    res.status(201).json(sessionUser(user));
  } catch (error) { next(error); }
}

export async function withdrawRequest(req, res, next) {
  try {
    const user = await User.findOneAndUpdate({ _id:req.user.id, ...waiting }, { $unset:{writeRequest:1} }, { returnDocument:'after' });
    if (!user) throw errorHandler(409, 'This request is no longer waiting.');
    await clearNotices({ kind:'request', actor:user._id });
    res.json(sessionUser(user));
  } catch (error) { next(error); }
}

export async function listRequests(req, res, next) {
  try {
    const [rows, total] = await Promise.all([
      User.find(waiting).sort({'writeRequest.askedAt':1, _id:1}).limit(50).select('username email createdAt writeRequest').lean(),
      User.countDocuments(waiting),
    ]);
    res.set('Cache-Control', 'private, no-store').json({ total,
      requests:rows.map(({writeRequest, ...user}) => ({...user, message:writeRequest.message, askedAt:writeRequest.askedAt})) });
  } catch (error) { next(error); }
}

export async function declineRequest(req, res, next) {
  try {
    const user = await User.findOneAndUpdate({ _id:req.params.userId, ...waiting }, { $set:{'writeRequest.declinedAt':new Date()} });
    if (!user) throw errorHandler(409, 'This request is no longer waiting.');
    await recordActivity(req.user, 'creator', 'declined', user._id);
    await clearNotices({ kind:'request', actor:user._id });
    await notify(user._id, 'declined', { actor:req.user.id });
    res.json({ declined:true });
  } catch (error) { next(error); }
}
