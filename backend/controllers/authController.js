import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import User from '../models/userModel.js';
import { errorHandler } from '../utils/errorHandler.js';
import { issueSession, ownerEmail, verifyGoogleToken } from '../utils/session.js';

const validEmail = value => typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export async function signup(req, res, next) {
  try {
    const { username, email, password } = req.body;
    if (!validEmail(email) || typeof username !== 'string' || !username.trim() ||
        typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72)
      throw errorHandler(400, 'Enter a username, email and password of 8 or more characters (up to 72 bytes).');
    if (email.toLowerCase() === ownerEmail) throw errorHandler(403, 'Use Google sign-in for the owner account.');
    await User.create({ username: username.trim(), email: email.toLowerCase(), password: await bcrypt.hash(password, 10) });
    res.status(201).json('Signup successful');
  } catch (err) { next(err); }
}
export async function signin(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!validEmail(email) || typeof password !== 'string') throw errorHandler(400, 'Enter your email and password.');
    const user = await User.findOne({ email }).select('+password +linkedPasswordVerified') ??
      await User.findOne({ email: email.toLowerCase() }).select('+password +linkedPasswordVerified');
    if (!user || !(await bcrypt.compare(password, user.password))) throw errorHandler(401, 'Invalid email or password.');
    if (user.email.toLowerCase() === ownerEmail) throw errorHandler(403, 'Use verified Google sign-in for the owner account.');
    if ((user.googleUid || user.email.toLowerCase() === ownerEmail) && !user.linkedPasswordVerified)
      throw errorHandler(403, 'Sign in with Google first. Set a new password in your profile to enable password access.');
    issueSession(res, user);
  } catch (err) { next(err); }
}
export async function google(req, res, next) {
  try {
    let identity;
    try { identity = await verifyGoogleToken(req.body.idToken); }
    catch { throw errorHandler(401, 'Google sign-in could not be verified.'); }
    if (!identity.email_verified || !validEmail(identity.email) || identity.firebase.sign_in_provider !== 'google.com')
      throw errorHandler(401, 'A verified Google account is required.');
    const email = identity.email.toLowerCase();
    let user = await User.findOne({ googleUid: identity.uid });
    if (!user) {
      // Match the original account only after Google proves ownership of this address.
      user = await User.findOne({ email });
      if (user && user.googleUid && user.googleUid !== identity.uid) throw errorHandler(409, 'Account identity mismatch.');
      if (!user) user = new User({ email, username: email.split('@')[0] + '-' + randomBytes(4).toString('hex'),
        password: await bcrypt.hash(randomBytes(32).toString('hex'), 10), profilePicture: identity.picture });
      user.sessionVersion = (user.sessionVersion ?? 0) + 1;
      user.googleUid = identity.uid;
      await user.save();
    }
    issueSession(res, user, email === ownerEmail && user.email === ownerEmail, true);
  } catch (err) { next(err); }
}
