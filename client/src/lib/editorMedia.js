import { Quill } from 'react-quill-new';
import { newEntry } from '../../../shared/lists.js';
import { videoFrom } from './video';

const Delta = Quill.import('delta');
const BlockEmbed = Quill.import('blots/block/embed');
const cleared = formats => Object.fromEntries(Object.keys(formats).map(key => [key, null]));

// Puts pictures or a link on a line of their own at the cursor. Returns the position after them.
function insertOnOwnLine(quill, index, parts, format = {}) {
  const [line, offset] = quill.getLine(index);
  const before = line.formats();
  const isEmbed = line instanceof BlockEmbed;
  const after = isEmbed || line.length() - 1 - offset > 0;
  // Pictures added inside a spoiler or note stay inside it.
  const own = ['note','spoiler'].includes(before.box) ? { box:before.box } : format;
  const size = parts.reduce((total, [value]) => total + (typeof value === 'string' ? value.length : 1), 0);
  let change = new Delta().retain(index);
  if (offset) change = change.insert('\n', before);
  for (const [value, attributes] of parts) change = change.insert(value, attributes);
  change = after ? change.insert('\n', own) : change.retain(1, { ...cleared(before), ...own });
  quill.updateContents(change, 'user');
  let end = index + (offset ? 1 : 0) + size + 1;
  // Leave an ordinary line to keep writing on.
  if (end >= quill.getLength()) { quill.insertText(end - 1, '\n', own, 'user'); quill.formatLine(end, 1, 'box', false, 'user'); }
  end = Math.min(end, quill.getLength() - 1);
  quill.setSelection(end, 0, 'silent');
  return end;
}

const place = (quill, index) => {
  const last = quill.getLength() - 1;
  const position = Math.min(index ?? last, last);
  return { position, formats:quill.getFormat(position) };
};

export function insertImages(quill, index, images, asGallery) {
  const { position, formats } = place(quill, index);
  if (formats['code-block']) throw Error('Place the cursor outside the code block first.');
  const parts = images.map(({ src, alt }) => [{ image:src }, alt?.trim() ? { alt:alt.trim() } : {}]);
  if (formats.table || formats.box === 'gallery') {
    quill.updateContents(parts.reduce((change, [value, attributes]) => change.insert(value, attributes), new Delta().retain(position)), 'user');
    quill.setSelection(position + parts.length, 0, 'silent');
    return position + parts.length;
  }
  if (asGallery && parts.length > 1) return insertOnOwnLine(quill, position, parts, { box:'gallery' });
  return parts.reduce((at, part) => insertOnOwnLine(quill, at, [part]), position);
}

export function insertVideo(quill, index, value) {
  const video = videoFrom(value);
  if (!video) throw Error('Paste a YouTube or Vimeo link, or an https link to an .mp4 or .webm file.');
  const { position, formats } = place(quill, index);
  if (formats.table || formats['code-block']) throw Error('Place the cursor outside the table or code block first.');
  return insertOnOwnLine(quill, position, [[video.page, { link:video.page }]]);
}

// The picture under a click, or the one that is selected with the keyboard.
export function imageAt(quill, node) {
  let index;
  if (node) index = quill.getIndex(Quill.find(node));
  else {
    const range = quill.getSelection();
    if (range?.length !== 1 || !quill.getContents(range.index, 1).ops[0]?.insert?.image) return null;
    index = range.index;
  }
  const { insert, attributes = {} } = quill.getContents(index, 1).ops[0];
  return { index, src:insert.image, alt:attributes.alt || '', width:attributes.width || '', gallery:quill.getFormat(index, 1).box === 'gallery' };
}

export function updateImage(quill, index, { alt, width }) {
  quill.formatText(index, 1, { alt:alt.trim() || false, width:width || false }, 'user');
}

// Swaps one picture for another in the same place and size. The old description no longer applies.
export function replaceImage(quill, index, old, src) {
  const op = quill.getContents(index, 1).ops[0];
  if (op?.insert?.image !== old) throw Error('That picture is no longer in the article.');
  const kept = { ...op.attributes };
  delete kept.alt;
  quill.updateContents(new Delta().retain(index).insert({ image:src }, kept).delete(1), 'user');
}

// Adds empty list entries at the end, and selects the first name so that typing replaces it.
export function insertEntries(quill, count) {
  const last = quill.getLength() - 1;
  const [line] = quill.getLine(last);
  const before = line.formats(), started = line.length() > 1 || line instanceof BlockEmbed;
  let change = new Delta().retain(last);
  if (started) change = change.insert('\n', before);
  for (let number = 0; number < count; number++) {
    change = change.insert(newEntry).insert('\n', { header:2 });
    if (number < count - 1) change = change.insert('\n');
  }
  quill.updateContents(change.retain(1, cleared(before)), 'user');
  quill.focus();
  quill.setSelection(last + (started ? 1 : 0), newEntry.length, 'user');
}
