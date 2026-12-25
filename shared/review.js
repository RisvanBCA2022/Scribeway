// What a review is about, with the schema.org type search engines accept for it.
const kinds = new Map([
  ['game', ['Game','VideoGame']],
  ['product', ['Product','Product']],
  ['app', ['App','SoftwareApplication']],
  ['film', ['Film','Movie']],
  ['book', ['Book','Book']],
  ['other', ['Something else',null]],
]);
export const reviewKinds = [...kinds.keys()];
export const reviewKindName = kind => (kinds.get(kind) || kinds.get('other'))[0];
export const reviewKindType = kind => kinds.get(kind)?.[1] || null;
export const hasScore = review => typeof review?.score === 'number';
