import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export default function ScrollTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
    if (pathname === '/') {
      const canonical = document.createElement('link');
      canonical.rel = 'canonical';
      canonical.href = window.location.origin + '/';
      if (!document.querySelector('link[rel="canonical"]')) {
        canonical.dataset.publicationHead = '';
        document.head.append(canonical);
      }
    }
    return () => {
      document.querySelectorAll('[data-publication-head]').forEach(node => node.remove());
    };
  }, [pathname, hash]);
  return null;
}
