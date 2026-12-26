// A format says what kind of post this is. Its topic says what it is about.
// Posts saved before formats existed have none and are shown as articles.
const names = new Map([
  ['news', ['News','News']],
  ['review', ['Review','Reviews']],
  ['guide', ['Guide','Guides']],
  ['list', ['List','Lists']],
  ['tutorial', ['Tutorial','Tutorials']],
  ['essay', ['Essay','Essays']],
  ['article', ['Article','Articles']],
]);
export const formats = [...names.keys()];
export const articleFormat = value => names.has(value) ? value : 'article';
export const formatName = value => names.get(articleFormat(value))[0];
export const formatPlural = value => names.get(articleFormat(value))[1];
