import { Link, useLocation } from 'react-router-dom';
import { useSite } from '@/lib/site';

// The owner's own picks. Work screens and account forms leave them out.
export default function Trending() {
  const { trending } = useSite();
  const { pathname } = useLocation();
  if (!trending?.length || /^\/(dashboard|create-post|update-post|sign-in|sign-up|reset-password)(\/|$)/.test(pathname)) return null;
  return <nav className="trending" aria-label="Trending"><div className="trending-inner">
    <strong aria-hidden="true">Trending</strong>
    <ul>{trending.map(({ label, url }) => {
      const here = url.startsWith('/') ? url : url.startsWith(window.location.origin + '/') ? url.slice(window.location.origin.length) : null;
      return <li key={label + url}>{here ? <Link to={here}>{label}</Link> : <a href={url} rel="noopener">{label}</a>}</li>;
    })}</ul></div></nav>;
}
