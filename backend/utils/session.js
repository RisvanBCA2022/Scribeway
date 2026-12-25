import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export const ownerEmail = 'mohammedrisvan16@gmail.com';
const firebase = initializeApp({ projectId: process.env.VITE_FIREBASE_PROJECT_ID || 'scribeway-8db9d' });
export const createUploadToken = user => getAuth(firebase).createCustomToken('scribeway-' + user.id, {
  uploadUntil: Date.now() + 5 * 60000, publisher: user.isAdmin === true || user.role === 'creator',
});
export const verifyGoogleToken = token => getAuth(firebase).verifyIdToken(token);
export const cookieOptions = () => ({
  httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/',
});
export function sessionUser(user, ownerVerified = false) {
  const isAdmin = ownerVerified && user.email === ownerEmail;
  return { _id: user._id, id: user.id, username: user.username, email: user.email,
    bio:user.bio || '', profilePicture: user.profilePicture, createdAt: user.createdAt, isAdmin, role: isAdmin ? 'admin' : user.creatorApproved === true ? 'creator' : 'user' };
}
export function issueSession(res, user, ownerVerified = false, googleVerified = false) {
  const token = jwt.sign({ id: user.id, version: user.sessionVersion ?? 0, ownerVerified, googleVerified }, process.env.JWT_SECRET,
    { algorithm: 'HS256', audience: 'scribeway-web', expiresIn: '24h' });
  return res.cookie('access_token', token, { ...cookieOptions(), maxAge: 86400000 }).json(sessionUser(user, ownerVerified));
}
