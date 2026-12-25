import { Link } from 'react-router-dom';
import { useSite } from '@/lib/site';

export default function Footer() {
  const site = useSite();
  return (
    <footer className="publication-footer">
      <div className="footer-inner">
        <div><Link className="publication-brand" to="/">{site.name}</Link>
          <p>© {new Date().getFullYear()} {site.name}</p></div>
        <nav aria-label="Footer"><Link to="/">Home</Link><Link to="/search">Browse stories</Link><Link to="/about">About</Link>{site.scoring && <Link to="/how-we-score">How we score</Link>}<Link to="/settings">Reading settings</Link><a href="/feed.xml">RSS</a>
          {site.privacyUrl && <a href={site.privacyUrl}>Privacy</a>}
          {site.termsUrl && <a href={site.termsUrl}>Terms</a>}</nav>
      </div>
    </footer>
  );
}
