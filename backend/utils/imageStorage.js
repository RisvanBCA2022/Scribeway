import { createHash, randomUUID } from 'node:crypto';

const formats = 'jpg,png,webp,gif,avif';
const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

// Read on each use. Accepts the value exactly as the Cloudinary console copies it.
function account() {
  const value = (process.env.CLOUDINARY_URL || '').trim().replace(/^CLOUDINARY_URL=/, '');
  const [, key, secret, cloud] = /^cloudinary:\/\/(\d+):([\w-]+)@([\w-]+)$/.exec(value) || [];
  return { entered:Boolean(value), key, secret, cloud };
}
export function cloudinaryStatus() {
  const { entered, cloud } = account();
  return cloud ? { state:'ready', cloud } : { state:entered ? 'invalid' : 'missing' };
}

export function signature(fields, secret) {
  const text = Object.keys(fields).sort().map(key => key + '=' + fields[key]).join('&');
  return createHash('sha256').update(text + secret).digest('hex');
}

function signed(action, fields) {
  const { key, secret, cloud } = account();
  if (!cloud) throw Error('Cloudinary is not set up.');
  const all = { ...fields, timestamp:Math.floor(Date.now() / 1000) };
  return { url:'https://api.cloudinary.com/v1_1/' + cloud + '/image/' + action,
    fields:{ ...all, api_key:key, signature:signature(all, secret) } };
}

// Allows one new file under this person's folder. It cannot replace an existing image.
export const signUpload = (kind, userId) => signed('upload', {
  public_id:['scribeway', kind, userId, randomUUID()].join('/'), overwrite:'false', allowed_formats:formats,
});

async function send({ url, fields }, file) {
  const body = new FormData();
  for (const [key, value] of Object.entries({ ...fields, ...(file && { file }) })) body.set(key, String(value));
  const response = await fetch(url, { method:'POST', body, signal:AbortSignal.timeout(15000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error?.message || 'Cloudinary answered with error ' + response.status + '.');
  return data;
}

// Returns a message for the owner, or throws with the reason.
export async function testStorage(provider) {
  if (provider === 'cloudinary') {
    const { state, cloud } = cloudinaryStatus();
    if (state !== 'ready') throw Error('Add CLOUDINARY_URL to the server and restart it first.');
    const image = await send(signUpload('test', 'owner'), pixel);
    if (!image.secure_url) throw Error('Cloudinary did not return an image address.');
    await send(signed('destroy', { public_id:image.public_id }));
    return 'Cloudinary works. A test image was uploaded to ' + cloud + ' and deleted.';
  }
  const bucket = process.env.VITE_FIREBASE_STORAGE_BUCKET || 'scribeway-8db9d.appspot.com';
  const response = await fetch('https://firebasestorage.googleapis.com/v0/b/' + encodeURIComponent(bucket) + '/o/connection-test',
    { signal:AbortSignal.timeout(15000) });
  if (response.status === 402) throw Error('Firebase Storage needs the paid Blaze plan.');
  // A working bucket refuses or cannot find this file.
  if (response.status !== 403 && response.status !== 404) throw Error('Firebase Storage answered with error ' + response.status + '.');
  return 'Firebase Storage is reachable. Upload an image to confirm its access rules.';
}
