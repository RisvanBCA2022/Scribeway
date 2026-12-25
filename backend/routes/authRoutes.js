import express from 'express';
import { google, signin, signup } from '../controllers/authController.js';

import { requestLimit } from '../utils/requestLimit.js';
import { verifyToken } from '../utils/verifyUser.js';
import { createUploadToken } from '../utils/session.js';
import { startUpload } from '../controllers/site.js';
import { requestReset, resetPassword } from '../controllers/passwordRecovery.js';
const router = express.Router();
router.use(requestLimit(60,60000));


router.post('/upload-session', verifyToken, async (req,res,next) => {
  try { res.set('Cache-Control','no-store').json({token:await createUploadToken(req.user)}); }
  catch { next(Object.assign(new Error('Upload identity is unavailable.'),{statusCode:503})); }
});
router.post('/image-upload',verifyToken,requestLimit(30,60000),startUpload);
router.post('/request-reset',requestLimit(6,60000),requestReset);
router.post('/reset-password',resetPassword);
router.post('/signup',signup);
router.post('/signin',signin)
router.post('/google',google)

export default router;