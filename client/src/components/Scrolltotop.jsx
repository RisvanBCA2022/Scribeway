import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

export default function ScrollTop() {
  const { pathname, hash } = useLocation();
  const first = useRef(pathname);
  useEffect(() => {
    if (pathname !== first.current) document.documentElement.dataset.visited = '';
  }, [pathname]);
  const arrived = useRef(false);
  useEffect(() => {
    // The browser puts a reloaded page back where the reader was.
    if (!arrived.current) { arrived.current = true; return; }
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  useEffect(() => {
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
  }, [pathname]);
  return null;
}
