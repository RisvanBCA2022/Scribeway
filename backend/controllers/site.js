import { publicSite, saveSite } from '../utils/site.js';
import { cleanSite } from '../../shared/site.js';
import { errorHandler } from '../utils/errorHandler.js';
import { recordActivity } from './activity.js';

export const readSite = (req, res) => res.json(publicSite());

export async function updateSite(req, res, next) {
  try {
    try { cleanSite(req.body); } catch (error) { throw errorHandler(400, error.message); }
    const site = await saveSite(req.body);
    await recordActivity(req.user, 'site', 'updated', req.user.id);
    res.json(site);
  } catch (error) { next(error); }
}
