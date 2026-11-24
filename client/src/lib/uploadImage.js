import { getAuth, signInWithCustomToken } from 'firebase/auth';
import { getStorage, ref, uploadBytesResumable } from 'firebase/storage';
import { app } from '@/firebase';

export async function startImageUpload(file, kind, user) {
  const maxMB = kind === 'covers' ? 8 : 2;
  if (!['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(file.type) ||
      !file.size || file.size > maxMB * 1024 * 1024) {
    throw Error('Choose a JPEG, PNG, WebP, GIF or AVIF image up to ' + maxMB + ' MB.');
  }
  const auth = getAuth(app);
  await auth.authStateReady();
  let identity = auth.currentUser;
  if ((kind === 'covers' && !user.isAdmin) || !identity?.emailVerified || identity.email?.toLowerCase() !== user.email.toLowerCase()) {
    const response = await fetch('/api/auth/upload-session', {method:'POST'});
    if (!response.ok) throw Error('Image upload is unavailable for this session. Sign in with Google or contact the publisher.');
    const { token } = await response.json();
    identity = (await signInWithCustomToken(auth,token)).user;
  }
  const target = ref(getStorage(app), kind+'/'+identity.uid+'/'+crypto.randomUUID());
  // UploadTask is thenable. Wrap it so callers receive a live task for progress and cancellation.
  return { task:uploadBytesResumable(target,file,{contentType:file.type}) };
}
