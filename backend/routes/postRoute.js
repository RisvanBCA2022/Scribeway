import { mediaLibrary } from '../controllers/mediaLibrary.js';
import express from 'express'
import { verifyToken } from '../utils/verifyUser.js'
import { workspacePosts, createpost, deletepost, getposts, updatepost } from '../controllers/postController.js'

import { listCards, availableSections } from '../controllers/discovery.js';
import { readMenu, readSubject } from '../controllers/subjects.js';
import { requestLimit } from '../utils/requestLimit.js';
import { record, report } from '../controllers/readership.js';
const router=express.Router()
const writeLimit = requestLimit(60, 60000);
const publisher = (req,res,next) => req.user.isAdmin || req.user.role === 'creator' ? next() : res.status(403).json({message:'Creator access required.'});
router.post('/visit', requestLimit(180,60000), record);
router.get('/readership', verifyToken, publisher, report);
router.get('/cards', listCards);
router.get('/sections', availableSections);
router.get('/subject/:subject', readSubject);
router.get('/menu', readMenu);

router.post('/create',verifyToken,publisher,writeLimit,createpost)
router.get('/media',verifyToken,publisher,requestLimit(60,60000),mediaLibrary)
router.get('/workspace', verifyToken, publisher, workspacePosts)
router.get('/getposts', getposts)
router.delete('/deletepost/:postId/:userId',verifyToken,publisher,writeLimit,deletepost)
router.put('/updatepost/:postId/:userId',verifyToken,publisher,writeLimit,updatepost)

export default router