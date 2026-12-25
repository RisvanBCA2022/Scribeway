import { useEffect } from 'react';

const initialTitle = document.title;
export const canonicalBase = document.querySelector('link[rel="canonical"]')?.href || location.origin;

// Replaces the server's head tags after client navigation. Pass a serialised
// head so an unchanged page does not rewrite its tags on every render.
export function usePageHead(head) {
  useEffect(() => {
    if (!head) return;
    const { title, url, description, type, image, schema } = JSON.parse(head);
    document.querySelectorAll('[data-publication-head], meta[name="description"]').forEach(node => node.remove());
    const nodes = [];
    function add(tag, attributes, text) {
      const node = document.createElement(tag);
      node.dataset.publicationHead = '';
      Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
      if (text) node.textContent = text;
      document.head.append(node);
      nodes.push(node);
    }
    document.title = title + ' | Scribeway';
    add('link', { rel: 'canonical', href: url });
    add('meta', { name: 'description', content: description });
    if (type === 'article') add('meta', { name: 'twitter:card', content: 'summary_large_image' });
    for (const [key, value] of Object.entries({ type, url, title, description, image })) {
      if (value) add('meta', { property: 'og:' + key, content: value });
    }
    add('script', { type: 'application/ld+json' }, JSON.stringify(schema));
    return () => {
      nodes.forEach(node => node.remove());
      document.title = initialTitle.includes(' | Scribeway') ? 'Scribeway' : initialTitle;
    };
  }, [head]);
}
