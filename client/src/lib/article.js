const dateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' });

export const articlePath = slug => '/posts/' + encodeURIComponent(slug);

export function articleText(html = '') {
  return new DOMParser().parseFromString(
    html.replace(/<\/(p|div|h[1-6]|li|blockquote|pre|tr)>|<br\s*\/?>/gi, '$& '),
    'text/html'
  ).body.textContent.replace(/\s+/g, ' ').trim();
}

// Spoiler boxes stay out of excerpts and descriptions.
export function openText(html = '') {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('.box-spoiler').forEach(node => node.remove());
  return doc.body.innerHTML;
}

export function articleExcerpt(post, max = 160) {
  if (post.description || post.excerpt) return truncate(post.description || post.excerpt, max);
  const doc = new DOMParser().parseFromString(openText(post.content || ''), 'text/html');
  const lead = Array.from(doc.querySelectorAll('p'))
    .filter(paragraph => !paragraph.closest('blockquote, li, table, pre'))
    .map(paragraph => paragraph.textContent.replace(/\s+/g, ' ').trim()).find(Boolean);
  return truncate(lead || articleText(openText(post.content || '')), max);
}

function truncate(text,max) {
  if (text.length <= max) return text;
  const clipped = text.slice(0, max);
  return (clipped.lastIndexOf(' ') > max / 2 ? clipped.slice(0, clipped.lastIndexOf(' ')) : clipped) + '…';
}

export function displayDate(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? dateFormat.format(date) : '';
}
