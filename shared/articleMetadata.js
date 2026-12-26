import { listEntries } from './lists.js';
import { hasScore, reviewKindType } from './review.js';

// Shared by server-rendered articles and navigation inside the reader.
export function articleMetadata(post, fallbackDescription) {
  const published = post.publishedAt || post.createdAt;
  return {
    title: post.seoTitle || post.title,
    description: post.seoDescription || post.description || fallbackDescription,
    published,
    modified: !post.updatedAt || new Date(published) > new Date(post.updatedAt) ? published : post.updatedAt,
  };
}

export function articleSchema(post, url, byline, site) {
  const { published, modified } = articleMetadata(post);
  const author = { '@type':byline ? 'Person' : 'Organization', name:byline || site };
  const article = { '@context':'https://schema.org', '@type':post.format === 'news' ? 'NewsArticle' : 'BlogPosting', headline:post.title, author,
    datePublished:published, dateModified:modified, image:post.image, mainEntityOfPage:url };
  if (post.format === 'list') {
    const entries = listEntries(post.content, post.listOrder);
    return entries.length ? [article, { '@context':'https://schema.org', '@type':'ItemList', name:post.title, url, numberOfItems:entries.length,
      itemListElement:entries.map(({ name, number }, index) => ({ '@type':'ListItem', position:number ?? index + 1, name })) }] : article;
  }
  const type = reviewKindType(post.review?.kind);
  if (post.format !== 'review' || !hasScore(post.review) || !post.subject || !type) return article;
  const points = list => list?.length ? { '@type':'ItemList', itemListElement:list.map((name,index) =>
    ({ '@type':'ListItem', position:index + 1, name })) } : undefined;
  return [article, { '@context':'https://schema.org', '@type':'Review', url, author, datePublished:published,
    itemReviewed:{ '@type':type, name:post.subject, image:post.image || undefined },
    reviewRating:{ '@type':'Rating', ratingValue:post.review.score, bestRating:10, worstRating:0 },
    reviewBody:post.review.verdict || undefined,
    positiveNotes:points(post.review.good), negativeNotes:points(post.review.bad) }];
}
