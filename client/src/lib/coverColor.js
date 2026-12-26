import { coverColors, isColor, mainColor } from '../../../shared/coverColor.js';

export { coverColors };
const side = 48;
function read(picture) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const context = canvas.getContext('2d', { willReadFrequently:true });
  context.drawImage(picture, 0, 0, side, side);
  return mainColor(context.getImageData(0, 0, side, side).data);
}
// An empty result means the article keeps the ordinary accent, so a failure never stops a cover from being used.
export async function colorOfFile(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const color = read(bitmap);
    bitmap.close();
    return isColor(color) ? color : '';
  } catch { return ''; }
}
export async function colorOfAddress(address) {
  try {
    const picture = new Image();
    picture.crossOrigin = 'anonymous';
    picture.src = address;
    await picture.decode();
    return read(picture) || '';
  } catch { return ''; }
}
