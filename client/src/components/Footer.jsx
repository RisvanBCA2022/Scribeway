import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="publication-footer">
      <div className="footer-inner">
        <div><Link className="publication-brand" to="/">Scribeway<span aria-hidden="true">.</span></Link>
          <p>© {new Date().getFullYear()} Scribeway</p></div>
        <nav aria-label="Footer"><Link to="/">Home</Link><Link to="/search">Browse stories</Link><Link to="/about">About</Link><a href="/feed.xml">RSS</a>
          {import.meta.env.VITE_PRIVACY_URL && <a href={import.meta.env.VITE_PRIVACY_URL}>Privacy</a>}
          {import.meta.env.VITE_TERMS_URL && <a href={import.meta.env.VITE_TERMS_URL}>Terms</a>}</nav>
      </div>
    </footer>
  );
}
