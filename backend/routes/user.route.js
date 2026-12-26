import { listActivity, recordActivity } from '../controllers/activity.js';
import express from 'express'
import { deleteuser, getuser, getusers, signout, test, updateUser } from '../controllers/userController.js'
import {checkRole, checkSuperAdmin, verifyToken} from '../utils/verifyUser.js'

import User from '../models/userModel.js';
import { holdUpcoming } from '../controllers/postController.js';
import { ownerEmail } from '../utils/site.js';
import { readingList, changeBookmark } from '../controllers/readingList.js';
import { readPreferences, savePreferences } from '../controllers/preferences.js';
import { listProgress, readProgress, saveProgress } from '../controllers/progress.js';
import { askToWrite, declineRequest, listRequests, withdrawRequest } from '../controllers/writeRequests.js';
import { clearNotices, countNotices, listNotices, notify, readNotices } from '../controllers/notifications.js';
import { readInterests, saveInterests } from '../controllers/interests.js';
import { requestLimit } from '../utils/requestLimit.js';
const router = express.Router()
const bookmarkLimit = requestLimit(90,60000);
router.get('/reading-list',verifyToken,readingList);
router.put('/reading-list/:postId',verifyToken,bookmarkLimit,changeBookmark);
router.delete('/reading-list/:postId',verifyToken,bookmarkLimit,changeBookmark);
router.get('/preferences',verifyToken,readPreferences);
router.put('/preferences',verifyToken,requestLimit(60,60000),savePreferences);
router.get('/interests',verifyToken,readInterests);
router.put('/interests',verifyToken,requestLimit(60,60000),saveInterests);
router.get('/progress',verifyToken,listProgress);
router.get('/progress/:postId',verifyToken,readProgress);
router.put('/progress/:postId',verifyToken,requestLimit(120,60000),saveProgress);
router.post('/write-request',verifyToken,requestLimit(10,60000),askToWrite);
router.delete('/write-request',verifyToken,withdrawRequest);
router.get('/write-requests',verifyToken,checkSuperAdmin,listRequests);
router.post('/write-requests/:userId/decline',verifyToken,checkSuperAdmin,declineRequest);
router.get('/notifications',verifyToken,listNotices);
router.get('/notifications/count',verifyToken,countNotices);
router.post('/notifications/read',verifyToken,requestLimit(60,60000),readNotices);
router.get('/activity',verifyToken,checkSuperAdmin,listActivity);
router.put('/creator/:userId',verifyToken,checkRole('admin'),async (req,res,next) => {
  try {
    if (typeof req.body.approved !== 'boolean') return res.status(400).json({message:'Choose grant or revoke.'});
    const {approved,direct} = req.body;
    if (direct !== undefined && typeof direct !== 'boolean') return res.status(400).json({message:'Choose review or direct publishing.'});
    const account = {_id:req.params.userId,email:{$ne:ownerEmail()}};
    // New writers start with review unless the owner says otherwise.
    const changed = await User.findOneAndUpdate({...account,creatorApproved:approved ? {$ne:true} : true},
      approved ? {$set:{creatorApproved:true,reviewPosts:direct !== true},$unset:{writeRequest:1}} : {$set:{creatorApproved:false}},{returnDocument:'after'});
    if (changed) await recordActivity(req.user,'creator',approved ? 'granted' : 'revoked',changed._id);
    if (changed && approved) {
      await clearNotices({kind:'request',actor:changed._id});
      await notify(changed._id,'accepted',{actor:req.user.id});
    }
    const target = changed || await User.findOne(account);
    if (!target) return res.status(404).json({message:'Account unavailable.'});
    // Runs on every revoke, so repeating one that failed here finishes the job.
    if (!approved) await holdUpcoming(target.id,'draft');
    if (!changed && approved && direct !== undefined && (target.reviewPosts !== true) !== direct) {
      // Before the switch, so a failure leaves the choice available to repeat.
      if (!direct) await holdUpcoming(target.id,'pending');
      const switched = await User.findOneAndUpdate({...account,creatorApproved:true},{$set:{reviewPosts:!direct}},{returnDocument:'after'});
      if (!switched) return res.status(409).json({message:'Access changed. Reload the list.'});
      target.reviewPosts = switched.reviewPosts;
      await recordActivity(req.user,'creator',direct ? 'trusted' : 'reviewed',target._id);
    }
    res.json({approved,direct:approved && target.reviewPosts !== true});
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