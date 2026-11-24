import express from 'express'
import { deleteuser, getuser, getusers, signout, test, updateUser } from '../controllers/userController.js'
import {checkRole, checkSuperAdmin, verifyToken} from '../utils/verifyUser.js'

import User from '../models/userModel.js';
import { ownerEmail } from '../utils/session.js';
const router = express.Router()
router.put('/creator/:userId',verifyToken,checkRole('admin'),async (req,res,next) => {
  try {
    if (typeof req.body.approved !== 'boolean') return res.status(400).json({message:'Choose grant or revoke.'});
    const target = await User.findOneAndUpdate({_id:req.params.userId,email:{$ne:ownerEmail}},{ $set:{creatorApproved:req.body.approved} });
    if (!target) return res.status(404).json({message:'Account unavailable.'});
    res.json({approved:req.body.approved});
  } catch(error) { next(error); }
});

router.get('/me',verifyToken,(req,res) => {
  const {googleVerified, ...account} = req.user;
  res.json(account);
});
router.get('/test',test)
router.put('/update/:userId',verifyToken,updateUser)
router.delete('/delete/:userId',verifyToken,deleteuser)
router.post('/signout',signout)
router.get('/getusers',verifyToken,checkRole('admin'),getusers)
router.get('/:userId',getuser)

export default router