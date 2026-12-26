import { reviewKinds } from '../../shared/review.js';
import { errorHandler } from './errorHandler.js';

function text(value, max, label) {
  if (value == null) return undefined;
  if (typeof value !== 'string' || value.trim().length > max)
    throw errorHandler(400, label + ' can have up to ' + max + ' characters.');
  return value.trim() || undefined;
}
function score(value) {
  if (value == null) return undefined;
  if (typeof value !== 'number' || !(value >= 0 && value <= 10) || Math.round(value * 10) / 10 !== value)
    throw errorHandler(400, 'Use scores from 0 to 10 with up to one decimal.');
  return value;
}
function list(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw errorHandler(400, 'Invalid review details.');
  return value;
}
function points(value, label) {
  const items = list(value).map(item => text(item ?? '', 120, label)).filter(Boolean);
  if (items.length > 8) throw errorHandler(400, label + ' can list up to 8 points.');
  return items;
}

export const subjectField = value => text(value, 100, 'The subject') || null;
export const checkedField = value => text(value, 160, 'The checked version') || null;

// Every part is optional so a half-finished draft can be saved.
export function reviewFields(value) {
  if (value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw errorHandler(400, 'Invalid review details.');
  const kind = value.kind ?? 'game';
  if (!reviewKinds.includes(kind)) throw errorHandler(400, 'Choose what the review is about.');
  const parts = list(value.parts).map(part => ({ name:text(part?.name, 40, 'Each breakdown name'), score:score(part?.score) }))
    .filter(part => part.name || part.score !== undefined);
  if (parts.length > 8) throw errorHandler(400, 'The breakdown can have up to 8 rows.');
  if (parts.some(part => !part.name || part.score === undefined))
    throw errorHandler(400, 'Give each breakdown row a name and a score.');
  return {
    kind, score:score(value.score), verdict:text(value.verdict, 80, 'The verdict'), parts,
    good:points(value.good, 'Good'), bad:points(value.bad, 'Not so good'),
    platforms:text(value.platforms, 100, 'Platforms'), testedOn:text(value.testedOn, 100, 'Tested on'),
    copy:text(value.copy, 100, 'Copy'),
  };
}
