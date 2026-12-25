import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Search, X } from 'lucide-react';
import { useSelector } from 'react-redux';
import NotificationBell from './NotificationBell';
import { DropdownMenuCheckboxes } from './UserDropDown';
import { formatPlural } from '../lib/formats';
import { useSite } from '../lib/site';
import { formatPath } from '../lib/listings';

export default function Navbar() {
  const user = useSelector(state => state.user.currentUser);
  const site = useSite();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [activeFormats, setActiveFormats] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/post/sections', { signal: controller.signal }).then(res => res.ok ? res.json() : null)
      .then(data => { if (data?.formats) setActiveFormats(data.formats.filter(format => format !== 'article')); }).catch(() => {});
    return () => controller.abort();
  }, [location.pathname]);
  const menuButton = useRef(null);
  const searching = location.pathname === '/search';
  const format = new URLSearchParams(location.search).get('format');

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
        <Link className="publication-brand" to="/">{site.name}</Link>
        <nav id="publication-nav" data-open={open} aria-label="Formats">
          {activeFormats.map(key => <Link key={key} to={formatPath(key)}
            aria-current={location.pathname === formatPath(key) || (searching && format === key) ? 'page' : undefined}><span className="swatch" data-format={key} aria-hidden="true" />{formatPlural(key)}</Link>)}
          <Link to="/search" aria-current={searching && !location.search ? 'page' : undefined}><span className="swatch" aria-hidden="true" />Everything</Link>
        </nav>
        <div className="mast-actions">
          <Link className="icon-action" to="/search" aria-label="Search articles"><Search size={20} /></Link>
          <Link className="icon-action type-action" to="/settings" aria-label="Reading settings" aria-current={location.pathname === '/settings' ? 'page' : undefined}>Aa</Link>
          {(user?.isAdmin || user?.role === 'creator') && <Link className="solid-action mast-write" to="/create-post">Write</Link>}
          {user && <NotificationBell userId={user._id} />}
          {user ? <DropdownMenuCheckboxes /> : <Link className="mast-sign-in" to="/sign-in">Sign in</Link>}
          <button type="button" className="icon-action mast-menu" ref={menuButton} aria-expanded={open}
            aria-controls="publication-nav" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(value => !value)}>
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
    </header>
  );
}
