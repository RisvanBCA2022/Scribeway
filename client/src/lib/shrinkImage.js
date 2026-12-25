const MB = 1024 * 1024;
export const imageTypes = ['image/jpeg','image/png','image/webp','image/gif','image/avif'];
export const maxPickedMB = 25;
// The longest side in pixels, and the largest file the site stores.
const limits = { covers:{ side:2560, stored:8 }, avatars:{ side:800, stored:2 } };
const smallEnough = 500 * 1024;

async function isAnimated(file) {
  if (file.type === 'image/gif') return true;
  const start = new TextDecoder('latin1').decode(await file.slice(0, 4096).arrayBuffer());
  return /ANIM|acTL|ftypavis/.test(start);
}
const encode = (canvas, type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));

async function shrink(file, side) {
  // Follows the photo's rotation, and leaves hidden details such as location behind.
  const bitmap = await createImageBitmap(file, { imageOrientation:'from-image' });
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let blob = await encode(canvas, 'image/webp', .86);
  // Some browsers cannot write WebP and return a PNG, which is large for photos.
  if (blob?.type !== 'image/webp' && file.type === 'image/jpeg') blob = await encode(canvas, 'image/jpeg', .86);
  canvas.width = canvas.height = 0;
  return blob && (scale < 1 || blob.size < file.size) ? new File([blob], 'image', { type:blob.type }) : file;
}

// Returns a file that is ready to upload, or throws with a message for the writer.
export async function prepareImage(file, kind) {
  const { side, stored } = limits[kind];
  if (!imageTypes.includes(file.type) || !file.size) throw Error('Choose a JPEG, PNG, WebP, GIF or AVIF image.');
  if (file.size > maxPickedMB * MB) throw Error('Choose an image of up to ' + maxPickedMB + ' MB.');
  const animated = await isAnimated(file);
  let ready = file;
  if (!animated && file.size > smallEnough) {
    try { ready = await shrink(file, side); }
    catch { if (file.size > stored * MB) throw Error('This image could not be opened. Save it as a JPEG and try again.'); }
  }
  if (ready.size > stored * MB)
    throw Error(animated ? 'Animated images can be up to ' + stored + ' MB.' : 'This image is still over ' + stored + ' MB after shrinking. Choose a smaller one.');
  return ready;
}
