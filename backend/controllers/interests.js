import User from '../models/userModel.js';
import { cleanInterests } from '../../shared/interests.js';
import { errorHandler } from '../utils/errorHandler.js';

export async function readInterests(req, res, next) {
  try {
    const account = await User.findById(req.user.id).select('interests').lean();
    if (!account) throw errorHandler(404, 'Account unavailable.');
    res.json({ interests:account.interests ? cleanInterests(account.interests) : null });
  } catch (error) { next(error); }
}

export async function saveInterests(req, res, next) {
  try {
    if (!Array.isArray(req.body?.topics) || !Array.isArray(req.body.formats)) throw errorHandler(400, 'Choose topics and formats from the list.');
    const interests = cleanInterests(req.body);
    const { matchedCount } = await User.updateOne({ _id:req.user.id }, { $set:{ interests } });
    if (!matchedCount) throw errorHandler(404, 'Account unavailable.');
    res.json({ interests });
  } catch (error) { next(error); }
}
