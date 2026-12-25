import T from 'prop-types';

export const articleShape = T.shape({
  series:T.shape({name:T.string,part:T.number}),
  format:T.string, _id:T.string, userId:T.string, title:T.string, slug:T.string, category:T.string, content:T.string, image:T.string, imageAlt:T.string,
  description:T.string, excerpt:T.string, byline:T.string, publishedAt:T.string, createdAt:T.string, updatedAt:T.string,
});
