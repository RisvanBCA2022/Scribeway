import { policyText, publicSite, savePolicies, saveSite } from '../utils/site.js';
import { cleanPolicy, policyKeys } from '../../shared/policies.js';
import { cleanSite } from '../../shared/site.js';
import { errorHandler } from '../utils/errorHandler.js';
import { cloudinaryStatus, signUpload, testStorage } from '../utils/imageStorage.js';
import { recordActivity } from './activity.js';

export const readSite = (req, res) => res.json(publicSite());

export async function updateSite(req, res, next) {
  try {
    try { cleanSite(req.body); } catch (error) { throw errorHandler(400, error.message); }
    // Checked only when switching, so other settings can still be saved if the variable is removed later.
    if (req.body.imageStorage === 'cloudinary' && publicSite().imageStorage !== 'cloudinary' && cloudinaryStatus().state !== 'ready')
      throw errorHandler(400, 'Add CLOUDINARY_URL to the server before choosing Cloudinary.');
    const site = await saveSite(req.body);
    await recordActivity(req.user, 'site', 'updated', req.user.id);
    res.json(site);
  } catch (error) { next(error); }
}

export const readStorage = (req, res) => res.set('Cache-Control', 'private, no-store').json({ cloudinary:cloudinaryStatus() });

export async function checkStorage(req, res, next) {
  try {
    if (!['cloudinary', 'firebase'].includes(req.body?.provider)) throw errorHandler(400, 'Choose where to store images.');
    let message;
    try { message = await testStorage(req.body.provider); }
    catch (error) {
      throw errorHandler(400, error.name === 'TimeoutError' || error instanceof TypeError ? 'Could not reach the image service. Try again.' : error.message);
    }
    res.json({ message });
  } catch (error) { next(error); }
}

// Tells the browser where the next image goes. Decided per upload, so a switch applies at once.
export function startUpload(req, res, next) {
  try {
    const kind = req.body?.kind;
    if (!['covers', 'avatars'].includes(kind)) throw errorHandler(400, 'Unknown image type.');
    if (kind === 'covers' && !req.user.isAdmin && req.user.role !== 'creator') throw errorHandler(403, 'You cannot add article images.');
    res.set('Cache-Control', 'private, no-store');
    if (publicSite().imageStorage !== 'cloudinary') return res.json({ provider:'firebase' });
    if (cloudinaryStatus().state !== 'ready') throw errorHandler(503, 'Image storage is not set up. Contact the site owner.');
    res.json({ provider:'cloudinary', ...signUpload(kind, req.user.id) });
  } catch (error) { next(error); }
}

export const readPolicies = (req, res) => res.set('Cache-Control', 'no-cache').json(Object.fromEntries(policyKeys.map(key => [key, policyText(key)])));

export async function updatePolicies(req, res, next) {
  try {
    try { policyKeys.forEach(key => cleanPolicy(req.body?.[key])); } catch (error) { throw errorHandler(400, error.message); }
    await savePolicies(req.body);
    await recordActivity(req.user, 'site', 'updated', req.user.id);
    res.json(publicSite());
  } catch (error) { next(error); }
}
