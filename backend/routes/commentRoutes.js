import express from 'express'
import { createComment, deletecomment, editcomment, getcomments, getpostcomments, getreplies, likecomment } from '../controllers/commentController.js'
import {verifyToken} from '../utils/verifyUser.js'


import { requestLimit } from '../utils/requestLimit.js';
const router = express.Router()
const writeLimit = requestLimit(60,60000);
router.use((req,res,next) => req.method === 'GET' ? next() : writeLimit(req,res,next));

router.post('/create',verifyToken,createComment)
router.get('/getpostcomments/:postId',getpostcomments)
router.get('/replies/:commentId',getreplies)
router.put('/likecomment/:commentId',verifyToken,likecomment)
router.put('/editcomment/:commentId',verifyToken,editcomment)
router.delete('/deletecomment/:commentId',verifyToken,deletecomment)
router.get('/getcomments',verifyToken,getcomments)


export default router