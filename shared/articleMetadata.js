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
