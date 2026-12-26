// "The Witcher 3: Wild Hunt" becomes "the-witcher-3-wild-hunt".
export const subjectSlug = name => (typeof name === 'string' ? name : '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/\+/g, ' plus ').replace(/#/g, ' sharp ').replace(/&/g, ' and ').replace(/['’]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
export const subjectPath = name => { const slug = subjectSlug(name); return slug && '/subjects/' + encodeURIComponent(slug); };
export const subjectDetails = ({ name, slug, posts, score }, site) => ({ path:'/subjects/' + encodeURIComponent(slug), title:name,
  description:name + ' on ' + site + ': ' + (score === undefined ? '' : 'our score is ' + score + ' out of 10. ') +
    (posts.length === 1 ? 'One post' : posts.length + ' reviews, guides and other posts') + ' in one place.' });
export const subjectSchema = ({ name }, type, { description }, url) => ({ '@context':'https://schema.org', '@type':'CollectionPage',
  name, url, description, about:{ '@type':type || 'Thing', name } });
