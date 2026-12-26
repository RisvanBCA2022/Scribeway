import { getAuth, signInWithCustomToken } from 'firebase/auth';
import { getDownloadURL, getStorage, ref, uploadBytesResumable } from 'firebase/storage';
import { app } from '@/firebase';
import { prepareImage } from './shrinkImage';

const resize = { covers:'c_limit,w_1600', avatars:'c_limit,h_400,w_400' };

function toCloudinary(file, kind, { url, fields }, onProgress) {
  const request = new XMLHttpRequest();
  const done = new Promise((resolve, reject) => {
    request.upload.onprogress = event => { if (event.lengthComputable) onProgress?.(Math.round(100 * event.loaded / event.total)); };
    request.onerror = () => reject(Error('Could not reach the image service. Check your connection and try again.'));
    request.onabort = () => reject(Error('Upload cancelled.'));
    request.onload = () => {
      let data;
      try { data = JSON.parse(request.responseText); } catch { /* Handled as a failed upload below. */ }
      if (request.status !== 200 || !data?.secure_url?.startsWith('https://res.cloudinary.com/'))
        return reject(Error('Image upload failed. ' + (data?.error?.message || 'Try again.')));
      // Smaller copies save the monthly allowance and drop hidden photo details. Animations stay as they are.
      resolve(file.type === 'image/gif' ? data.secure_url
        : data.secure_url.replace('/image/upload/', '/image/upload/' + resize[kind] + '/f_auto,q_auto/'));
    };
  });
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  body.set('file', file);
  request.open('POST', url);
  request.send(body);
  return { done, cancel:() => request.abort() };
}

async function toFirebase(file, kind, user, onProgress) {
  const auth = getAuth(app);
  await auth.authStateReady();
  let identity = auth.currentUser;
  if ((kind === 'covers' && !user.isAdmin) || !identity?.emailVerified || identity.email?.toLowerCase() !== user.email.toLowerCase()) {
    const response = await fetch('/api/auth/upload-session', {method:'POST'});
    if (!response.ok) throw Error('Image upload is unavailable for this session. Sign in with Google or contact the publisher.');
    const { token } = await response.json();
    identity = (await signInWithCustomToken(auth,token)).user;
  }
  const task = uploadBytesResumable(ref(getStorage(app), kind+'/'+identity.uid+'/'+crypto.randomUUID()),file,{contentType:file.type});
  task.on('state_changed', item => onProgress?.(Math.round(100 * item.bytesTransferred / item.totalBytes)));
  const done = task.then(() => getDownloadURL(task.snapshot.ref)).catch(error => {
    throw error.code === 'storage/quota-exceeded'
      ? Error('Firebase Storage is not available on its free plan. The site owner can choose Cloudinary in Site settings.') : error;
  });
  return { done, cancel:() => task.cancel() };
}

// Resolves once the upload has started. "done" gives the image address.
export async function startImageUpload(file, kind, user, onProgress) {
  file = await prepareImage(file, kind);
  const response = await fetch('/api/auth/image-upload', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ kind }) });
  const target = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(target.message || 'Image upload is unavailable. Try again.');
  return target.provider === 'cloudinary' ? toCloudinary(file, kind, target, onProgress) : toFirebase(file, kind, user, onProgress);
}
