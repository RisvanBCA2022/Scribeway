import { Link } from 'react-router-dom';
import { useSite } from '@/lib/site';

export default function ErrorPage() {
  const site = useSite();
  return <main id="main-content" tabIndex={-1} className="utility-page"><p className="reader-section">404</p><h1>Page unavailable</h1><p>This address doesn’t lead to a page on {site.name}.</p><Link className="story-link" to="/">Browse stories</Link></main>;
}