import { randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import User from '../models/userModel.js';
import { isOwnerEmail, ownerEmail, publicSite } from '../utils/site.js';
import { publicationOrigin } from '../utils/publication.js';
import { errorHandler } from '../utils/errorHandler.js';

const digest = value => createHash('sha256').update(value).digest('hex');

export async function requestReset(req, res, next) {
  try {
    if (!process.env.RESEND_API_KEY || !process.env.RESET_EMAIL_FROM) throw errorHandler(503, 'Email recovery is unavailable. Google-linked readers can use Google sign-in.');
    const email = req.body.email;
    if (typeof email !== 'string' || email.length > 254 || !email.includes('@')) throw errorHandler(400, 'Enter your email address.');
    const address = email.trim().toLowerCase();
    res.status(202).json({ message:'If this address has an eligible account, a recovery email will arrive shortly.' });
    if (isOwnerEmail(address)) return;
    const token = randomBytes(32).toString('hex');
    const now = Date.now();
    const resetDigest = digest(token);
    const user = await User.findOneAndUpdate({ email:address, googleUid:{ $exists:false },
      $or:[{ resetRequestedAt:{ $exists:false } }, { resetRequestedAt:{ $lt:new Date(now - 60000) } }] },
      { $set:{ resetDigest, resetExpires:new Date(now + 20 * 60000), resetRequestedAt:new Date(now) } });
    if (!user) return;
    const link = new URL('/reset-password', publicationOrigin());
    link.hash = token;
    const delivery = await fetch('https://api.resend.com/emails', {
      method:'POST', signal:AbortSignal.timeout(10000), headers:{ Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json' },
      body:JSON.stringify({ from:process.env.RESET_EMAIL_FROM, to:[user.email], subject:'Reset your ' + publicSite().name + ' password',
        text:'Use this link within 20 minutes to set a new password. If you did not request this, you can ignore this email.\n\n'+link.href }),
    });
    if (!delivery.ok) throw Error();
  } catch (err) { if (!res.headersSent) next(err); else console.warn('Password recovery delivery failed.'); }
}

export async function resetPassword(req, res, next) {
  try {
    const { token,password } = req.body;
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw errorHandler(400,'This reset link is invalid or expired.');
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) throw errorHandler(400,'Use at least 8 characters and no more than 72 bytes.');
    const filter = { resetDigest:digest(token), resetExpires:{ $gt:new Date() }, googleUid:{ $exists:false }, email:{ $ne:ownerEmail() } };
    const changed = await User.findOneAndUpdate(filter, { $set:{ password:await bcrypt.hash(password,10) },
      $inc:{ sessionVersion:1 }, $unset:{ resetDigest:1, resetExpires:1, resetRequestedAt:1 } });
    if (!changed) throw errorHandler(400,'This reset link is invalid or expired.');
    res.json({message:'Password updated. Sign in with your new password.'});
  } catch (err) { next(err); }
}
