import T from 'prop-types';

export const reviewShape = T.shape({
  kind:T.string, score:T.number, verdict:T.string, good:T.arrayOf(T.string), bad:T.arrayOf(T.string),
  parts:T.arrayOf(T.shape({name:T.string,score:T.number})), platforms:T.string, testedOn:T.string, copy:T.string,
});

export const articleShape = T.shape({
  listOrder:T.string, listMatches:T.objectOf(T.shape({ score:T.number })), subject:T.string, checked:T.string, review:reviewShape, score:T.number,
  series:T.shape({name:T.string,part:T.number}),
  format:T.string, _id:T.string, userId:T.string, title:T.string, slug:T.string, category:T.string, content:T.string, image:T.string, imageAlt:T.string, imageColor:T.string,
  description:T.string, excerpt:T.string, byline:T.string, publishedAt:T.string, createdAt:T.string, updatedAt:T.string,
});
