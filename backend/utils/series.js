import Post from '../models/postModel.js';
import { errorHandler } from './errorHandler.js';
import { publishedArticles } from './publication.js';

export function seriesName(value) {
  const name = typeof value === 'string' && value.normalize('NFC').trim().replace(/\s+/g,' ');
  if (!name || name.length > 80 || /[\u0000-\u001f]/.test(name))
    throw errorHandler(400,'Use a series name of 1 to 80 characters.');
  return name;
}

export function seriesFields(value) {
  if (value === null) return null;
  const name = seriesName(value?.name);
  const {part} = value;
  if (!Number.isInteger(part) || part < 1 || part > 9999)
    throw errorHandler(400,'Enter a series part from 1 to 9999.');
  return {name,key:name.toLowerCase(),part};
}

export async function seriesLinks(post) {
  if (!post.series?.key) return {};
  const {key,part} = post.series;
  const scope = {userId:post.userId,'series.key':key,...publishedArticles};
  const adjacent = direction => Post.findOne({
    ...scope, 'series.part':{[direction === 1 ? '$gt' : '$lt']:part}
  }).sort({'series.part':direction}).select('slug title series.part -_id').lean();
  const [previous,next] = await Promise.all([adjacent(-1),adjacent(1)]);
  return {previous,next};
}
