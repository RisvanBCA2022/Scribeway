import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { isOwnerEmail } from './site.js';

const firebase = initializeApp({ projectId: process.env.VITE_FIREBASE_PROJECT_ID || 'scribeway-8db9d' });
export const createUploadToken = user => getAuth(firebase).createCustomToken('scribeway-' + user.id, {
  uploadUntil: Date.now() + 5 * 60000, publisher: user.isAdmin === true || user.role === 'creator',
});
export const verifyGoogleToken = token => getAuth(firebase).verifyIdToken(token);
export const cookieOptions = () => ({
  httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/',
});
// How long a declined reader waits before asking to write again.
export const requestPause = 30 * 86400000;
function requestState({ creatorApproved, writeRequest:request }) {
  if (creatorApproved === true || !request?.askedAt) return undefined;
  if (!request.declinedAt) return { state:'waiting', message:request.message };
  const retryAt = new Date(+request.declinedAt + requestPause);
  return retryAt > new Date() ? { state:'declined', retryAt } : undefined;
}
export function sessionUser(user, ownerVerified = false) {
  const isAdmin = ownerVerified && isOwnerEmail(user.email);
  return { _id: user._id, id: user.id, username: user.username, email: user.email,
    bio:user.bio || '', profilePicture: user.profilePicture, createdAt: user.createdAt, isAdmin,
    writeRequest: isAdmin ? undefined : requestState(user),
    canPublish: isAdmin || (user.creatorApproved === true && user.reviewPosts !== true),
    role: isAdmin ? 'admin' : user.creatorApproved === true ? 'creator' : 'user' };
}
export function issueSession(res, user, ownerVerified = false, googleVerified = false) {
  const token = jwt.sign({ id: user.id, version: user.sessionVersion ?? 0, ownerVerified, googleVerified }, process.env.JWT_SECRET,
    { algorithm: 'HS256', audience: 'scribeway-web', expiresIn: '24h' });
  return res.cookie('access_token', token, { ...cookieOptions(), maxAge: 86400000 }).json(sessionUser(user, ownerVerified));
}
