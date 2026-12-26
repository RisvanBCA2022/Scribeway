import { formatPlural, formats } from './formats.js';
import { topicName } from './topics.js';

export const formatPath = format => '/' + formatPlural(format).toLowerCase();
export const topicPath = topic => '/topics/' + encodeURIComponent(topic);
export const authorPath = username => '/authors/' + encodeURIComponent(username);
export const formatFromPath = path => formats.find(format => formatPath(format) === path.replace(/\/$/,''));

// Headings and metadata shared by the server-rendered page and the browser.
export function listingDetails(kind, value, author, site) {
  if (kind === 'format') return { path:formatPath(value), title:formatPlural(value),
    description:'All ' + formatPlural(value).toLowerCase() + ' on ' + site + ', newest first.' };
  if (kind === 'topic') return { path:topicPath(value), title:topicName(value),
    description:'Everything about ' + topicName(value) + ' on ' + site + ', newest first.' };
  return { path:authorPath(author.username), title:author.username,
    description:author.bio || 'Stories by ' + author.username + ' on ' + site + '.' };
}

export function listingSchema(kind, { title, description }, url, author) {
  return { '@context':'https://schema.org', '@type':kind === 'author' ? 'ProfilePage' : 'CollectionPage', name:title, url, description,
    ...(kind === 'author' && { mainEntity:{ '@type':'Person', name:author.username, url,
      description:author.bio || undefined, image:author.profilePicture || undefined } }) };
}
