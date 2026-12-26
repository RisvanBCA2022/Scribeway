import User from '../models/userModel.js';
import { cleanPreferences, validPreferences } from '../../shared/readingPreferences.js';
import { errorHandler } from '../utils/errorHandler.js';

export async function readPreferences(req, res, next) {
  try {
    const account = await User.findById(req.user.id).select('preferences').lean();
    if (!account) throw errorHandler(404,'Account unavailable.');
    res.json({ preferences:account.preferences ? cleanPreferences(account.preferences) : null });
  } catch (error) { next(error); }
}

export async function savePreferences(req, res, next) {
  try {
    if (!validPreferences(req.body)) throw errorHandler(400,'Choose listed reading settings.');
    const preferences = cleanPreferences(req.body);
    const result = await User.updateOne({ _id:req.user.id },{ $set:{preferences} });
    if (!result.matchedCount) throw errorHandler(404,'Account unavailable.');
    res.json({ preferences });
  } catch (error) { next(error); }
}
