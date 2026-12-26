import { errorHandler } from "../utils/errorHandler.js";
import Post from '../models/postModel.js';
import { Report } from './commentReports.js';
import { clearNotices } from './notifications.js';
import { Progress } from './progress.js';
import bcryptjs from "bcryptjs";
import User from "../models/userModel.js";

import { cookieOptions, issueSession, sessionUser } from "../utils/session.js";
import { isOwnerEmail } from "../utils/site.js";

export const test = (req, res) => {
  res.json({
    message: "Api is working",
  });
};

export const updateUser = async (req, res, next) => {
  if (req.user.id !== req.params.userId) {
    return next(errorHandler(403, "You are not allowed to update this user"));
  }
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body))
    return next(errorHandler(400, 'Invalid profile.'));
  if (req.body.bio !== undefined && (typeof req.body.bio !== 'string' || req.body.bio.length > 300))
    return next(errorHandler(400, 'Use a biography of up to 300 characters.'));
  if (req.body.profilePicture !== undefined && (typeof req.body.profilePicture !== 'string' ||
      req.body.profilePicture.length > 4096 || !/^https:\/\//i.test(req.body.profilePicture)))
    return next(errorHandler(400, 'Use an HTTPS profile image.'));
  if (req.body.email !== undefined && req.body.email !== req.user.email) {
    return next(errorHandler(400, "Email changes require verification and are unavailable."));
  }
  if (req.body.password !== undefined) {
    if (typeof req.body.password !== 'string' || req.body.password.length < 8 || Buffer.byteLength(req.body.password) > 72) {
      return next(errorHandler(400, "Use at least 8 characters and no more than 72 bytes"));
    }
    req.body.password = await bcryptjs.hash(req.body.password, 10);
  }
  if (req.body.username !== undefined) {
    if (typeof req.body.username !== 'string' || req.body.username.length < 7 || req.body.username.length > 20) {
      return next(
        errorHandler(400, "Username must be between 7 and 20 characters")
      );
    }
    if (req.body.username.includes(" ")) {
      return next(errorHandler(400, "Username cannot contain spaces"));
    }
    if (req.body.username !== req.body.username.toLowerCase()) {
      return next(errorHandler(400, "Username must be lowercase"));
    }
    if (!req.body.username.match(/^[a-zA-Z0-9]+$/)) {
      return next(
        errorHandler(400, "Username can only contain letters and numbers")
      );
    }
  }
  try {
    const updatedUser = await User.findByIdAndUpdate(
      req.params.userId,
      {
        ...(req.body.password ? { $inc: { sessionVersion: 1 }, $unset: { resetDigest:1, resetExpires:1 } } : {}),
        $set: {
          username: req.body.username,
          bio: req.body.bio,
          profilePicture: req.body.profilePicture,
          password: req.body.password,
          ...(req.body.password && req.user.googleVerified ? { linkedPasswordVerified: true } : {}),
        },
      },
      { returnDocument:'after', runValidators:true }
    );

    if (!updatedUser) return next(errorHandler(404, "User not found"));
    if (req.body.password) return issueSession(res, updatedUser, req.user.isAdmin, req.user.googleVerified);
    res.status(200).json(sessionUser(updatedUser, req.user.isAdmin));
  } catch (error) {
    next(error);
  }
};

export const deleteuser = async (req, res, next) => {
  try {
    const target = await User.findById(req.params.userId);
    if (!target) return next(errorHandler(404, "User not found"));
    if (!req.user.isAdmin && req.user.id !== target.id) return next(errorHandler(403, "Access denied"));
    if (isOwnerEmail(target.email)) return next(errorHandler(403, "The owner account is protected."));
    if (await Post.exists({userId:target.id})) return next(errorHandler(409,'Remove your articles or contact the publisher before deleting this account.'));
    await target.deleteOne();
    await Progress.deleteMany({userId:target.id});
    await Report.deleteMany({reporter:target._id});
    await clearNotices({$or:[{user:target._id},{actor:target._id}]});
    res.status(200).json("User has been deleted");
  } catch (error) {
    next(error);
  }
};

export const signout = (req, res, next) => {
  try {
    res
      .clearCookie("access_token", cookieOptions())
      .status(200)
      .json("User has been signed out");
  } catch (error) {
    next(error);
  }
};

export const getusers = async (req, res, next) => {
  if (!req.user.isAdmin) {
    return next(errorHandler(403, "You are not allowed to see all users"));
  }
  try {
    const startIndex = parseInt(req.query.startIndex) || 0;
    const limit = Math.max(1,Math.min(50,parseInt(req.query.limit) || 9));
    const sortDirection = req.query.sort === "asc" ? 1 : -1;

    const users = await User.find()
      .sort({ createdAt: sortDirection })
      .skip(startIndex)
      .limit(limit);
    const usersWithoutPassword = users.map((user) => {

      return sessionUser(user, isOwnerEmail(user.email));
    });
    const totalUsers = await User.countDocuments();

    const now = new Date();

    const oneMonthAgo = new Date(
      now.getFullYear(),
      now.getMonth() - 1,
      now.getDate()
    );

    const lastMonthUsers = await User.countDocuments({
      createdAt: { $gte: oneMonthAgo },
    });

    res.status(200).json({
      users: usersWithoutPassword,
      totalUsers,
      lastMonthUsers,
    });
  } catch (error) {
    next(error);
  }
};

export const getuser = async (req,res,next)=>{
  try {
    const user = await User.findById(req.params.userId);
    if(!user){
      return next(errorHandler(404,'User not found'))
    }

    res.status(200).json({ _id: user._id, username: user.username, profilePicture: user.profilePicture })
  } catch (error) { next(error); }
}
