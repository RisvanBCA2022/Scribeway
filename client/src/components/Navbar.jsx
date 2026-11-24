import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Search, X } from 'lucide-react';
import { useSelector } from 'react-redux';
import { ModeToggle } from './mode-toggle';
import { DropdownMenuCheckboxes } from './UserDropDown';
import { topicName } from '../lib/topics';

export default function Navbar() {
  const user = useSelector(state => state.user.currentUser);
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [activeSections, setActiveSections] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/post/sections', { signal: controller.signal }).then(res => res.ok ? res.json() : null)
      .then(data => { if (data) setActiveSections(data.sections.slice(0,5)); }).catch(() => {});
    return () => controller.abort();
  }, [location.pathname]);
  const menuButton = useRef(null);
  const category = new URLSearchParams(location.search).get('category');

  useEffect(() => setOpen(false), [location.key]);

  function handleEscape(event) {
    if (open && event.key === 'Escape') {
      setOpen(false);
      menuButton.current?.focus();
    }
  }

  return (
    <header className="publication-mast" onKeyDown={handleEscape}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className="mast-top">
        <Link className="publication-brand" to="/">Scribeway<span aria-hidden="true">.</span></Link>
        <div className="mast-actions">
          <Link className="icon-action" to="/search" aria-label="Search articles"><Search size={18} /></Link>
          <span className="desktop-theme"><ModeToggle /></span>
          {user ? <DropdownMenuCheckboxes /> : <Link className="mast-sign-in" to="/sign-in">Sign in</Link>}
        </div>
        <button type="button" className="icon-action mast-menu" ref={menuButton} aria-expanded={open}
          aria-controls="publication-nav" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(value => !value)}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav id="publication-nav" data-open={open} aria-label="Publication sections">
          <Link to="/" aria-current={location.pathname === '/' ? 'page' : undefined}>Home</Link>
          {activeSections.map(key => <Link key={key} to={'/search?category=' + encodeURIComponent(key)}
            aria-current={location.pathname === '/search' && category === key ? 'page' : undefined}>{topicName(key)}</Link>)}
          <Link to="/about" aria-current={location.pathname === '/about' ? 'page' : undefined}>About</Link>
          <span className="mobile-theme"><ModeToggle /> Appearance</span>
        </nav>
      </div>
    </header>
  );
}
