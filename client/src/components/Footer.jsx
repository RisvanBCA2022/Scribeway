import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { askPath } from '@/lib/signInReturn';
import { useSite } from '@/lib/site';
import { policyLink } from '../../../shared/policies.js';

export default function Footer() {
  const site = useSite();
  const writes = useSelector(({ user:{ currentUser } }) => currentUser?.isAdmin || currentUser?.role === 'creator');
  return (
    <footer className="publication-footer">
      <div className="footer-inner">
        <div><Link className="publication-brand" to="/">{site.name}</Link>
          <p>© {new Date().getFullYear()} {site.name}</p></div>
        <nav aria-label="Footer"><Link to="/">Home</Link><Link to="/search">Browse stories</Link><Link to="/about">About</Link>{site.scoring && <Link to="/how-we-score">How we score</Link>}{!writes && <Link to={askPath}>Write for us</Link>}<Link to="/settings">Reading settings</Link><a href="/feed.xml">RSS</a>
          {[['privacy','Privacy'],['terms','Terms']].map(([key,label]) => { const link = policyLink(site,key);
            return link && (link.to ? <Link key={key} to={link.to}>{label}</Link> : <a key={key} href={link.href}>{label}</a>); })}</nav>
      </div>
    </footer>
  );
}
