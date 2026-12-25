import { listActivity, recordActivity } from '../controllers/activity.js';
import express from 'express'
import { deleteuser, getuser, getusers, signout, test, updateUser } from '../controllers/userController.js'
import {checkRole, checkSuperAdmin, verifyToken} from '../utils/verifyUser.js'

import User from '../models/userModel.js';
import { ownerEmail } from '../utils/session.js';
import { readingList, changeBookmark } from '../controllers/readingList.js';
import { readPreferences, savePreferences } from '../controllers/preferences.js';
import { listProgress, readProgress, saveProgress } from '../controllers/progress.js';
import { requestLimit } from '../utils/requestLimit.js';
const router = express.Router()
const bookmarkLimit = requestLimit(90,60000);
router.get('/reading-list',verifyToken,readingList);
router.put('/reading-list/:postId',verifyToken,bookmarkLimit,changeBookmark);
router.delete('/reading-list/:postId',verifyToken,bookmarkLimit,changeBookmark);
router.get('/preferences',verifyToken,readPreferences);
router.put('/preferences',verifyToken,requestLimit(60,60000),savePreferences);
router.get('/progress',verifyToken,listProgress);
router.get('/progress/:postId',verifyToken,readProgress);
router.put('/progress/:postId',verifyToken,requestLimit(120,60000),saveProgress);
router.get('/activity',verifyToken,checkSuperAdmin,listActivity);
router.put('/creator/:userId',verifyToken,checkRole('admin'),async (req,res,next) => {
  try {
    if (typeof req.body.approved !== 'boolean') return res.status(400).json({message:'Choose grant or revoke.'});
    const target = await User.findOneAndUpdate({_id:req.params.userId,email:{$ne:ownerEmail}},{ $set:{creatorApproved:req.body.approved} });
    if (!target) return res.status(404).json({message:'Account unavailable.'});
    if (Boolean(target.creatorApproved) !== req.body.approved)
      await recordActivity(req.user,'creator',req.body.approved ? 'granted' : 'revoked',target._id);
    res.json({approved:req.body.approved});
  } catch(error) { next(error); }
});

router.get('/me',verifyToken,(req,res) => {
  const {googleVerified, ...account} = req.user;
  res.json(account);
});
router.get('/test',test)
router.put('/update/:userId',verifyToken,requestLimit(30,60000),updateUser)
router.delete('/delete/:userId',verifyToken,deleteuser)
router.post('/signout',signout)
router.get('/getusers',verifyToken,checkRole('admin'),getusers)
router.get('/:userId',getuser)

export default router