import { formats } from './formats.js';

export const interestLimit = 20;
export const noInterests = { topics:[], formats:[] };
// Keeps every usable choice and drops the rest.
export function cleanInterests(value) {
  const list = (items, usable) => [...new Set(Array.isArray(items) ? items.filter(usable) : [])].slice(0, interestLimit);
  return { topics:list(value?.topics, item => typeof item === 'string' && item.trim() === item && item.length > 0 && item.length <= 50 && !item.includes(',')),
    formats:list(value?.formats, item => formats.includes(item)) };
}
export const hasInterests = ({ topics, formats:chosen }) => topics.length + chosen.length > 0;
