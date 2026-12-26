import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Search, X } from 'lucide-react';
import { useSelector } from 'react-redux';
import NotificationBell from './NotificationBell';
import { DropdownMenuCheckboxes } from './UserDropDown';
import { formatPlural } from '../lib/formats';
import { useSite } from '../lib/site';
import { formatPath, topicPath } from '../lib/listings';
import { topicName } from '../lib/topics';
import HeaderMenu, { SubjectBlocks } from './HeaderMenu';

// Formats with a place of their own in the bar. The rest go under More.
const inBar = ['news', 'review', 'guide', 'tutorial'];

const seed = document.getElementById('site-menu');
const seeded = seed && JSON.parse(seed.textContent);
let fresh = Boolean(seeded);

export default function Navbar() {
  const user = useSelector(state => state.user.currentUser);
  const site = useSite();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(seeded || { formats:[], menus:{}, topics:[] });
  const [panel, setPanel] = useState(null);
  useEffect(() => {
    if (fresh) { fresh = false; return; }
    const controller = new AbortController();
    fetch('/api/post/menu', { signal: controller.signal }).then(res => res.ok ? res.json() : null)
      .then(data => { if (data?.formats) setMenu(data); }).catch(() => {});
    return () => controller.abort();
  }, [location.pathname]);
  const menuButton = useRef(null);
  const header = useRef(null);
  const writes = user?.isAdmin || user?.role === 'creator';
  const searching = location.pathname === '/search';
  const format = new URLSearchParams(location.search).get('format');

  useEffect(() => { setOpen(false); setPanel(null); }, [location.key]);
  useEffect(() => {
    if (!open && !panel) return;
    const outside = event => { if (!header.current.contains(event.target)) { setOpen(false); setPanel(null); } };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, panel]);

  function handleEscape(event) {
    if (event.key !== 'Escape') return;
    if (panel) {
      header.current.querySelector('[data-menu="' + panel + '"]')?.focus();
      setPanel(null);
    } else if (open) {
      setOpen(false);
      menuButton.current?.focus();
    }
  }

  const here = key => location.pathname === formatPath(key) || (searching && format === key);
  // Only the panel that is open may close itself, since pointing moves from one to the next.
  const opener = id => next => setPanel(shown => next ? id : shown === id ? null : shown);
  const others = menu.formats.filter(key => !inBar.includes(key));
  const everything = <Link to="/search" aria-current={searching && !location.search ? 'page' : undefined}><span className="swatch" aria-hidden="true" />Everything</Link>;

  return (
    <header ref={header} className="publication-mast" onKeyDown={handleEscape}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className="mast-top">
        <Link className="publication-brand" to="/">{site.name}</Link>
        <nav id="publication-nav" data-open={open} aria-label="Main">
          {menu.formats.filter(key => inBar.includes(key)).map(key => <HeaderMenu key={key} id={key} format={key} label={formatPlural(key)} to={formatPath(key)}
            current={here(key)} open={panel === key} onOpen={opener(key)}>
            {menu.menus[key]?.length > 0 && <SubjectBlocks format={key} to={formatPath(key)} subjects={menu.menus[key]} />}</HeaderMenu>)}
          {others.length + menu.topics.length === 0 ? everything : <HeaderMenu id="more" label="More" open={panel === 'more'} onOpen={opener('more')}>
            <div className="menu-more">
              <ul>{others.map(key => <li key={key}><Link to={formatPath(key)} aria-current={here(key) ? 'page' : undefined}><span className="swatch" data-format={key} aria-hidden="true" />{formatPlural(key)}</Link></li>)}
                <li>{everything}</li></ul>
              {menu.topics.length > 0 && <div><p id="menu-topics">Topics</p><ul className="menu-blocks" aria-labelledby="menu-topics">{menu.topics.map(topic => <li key={topic}><Link to={topicPath(topic)}>{topicName(topic)}</Link></li>)}</ul></div>}
            </div></HeaderMenu>}
          {/* Phones have no room for these in the bar itself. */}
          {writes && <Link className="menu-only" to="/create-post">Write an article</Link>}
          <Link className="menu-only" to="/settings" aria-current={location.pathname === '/settings' ? 'page' : undefined}>Reading settings</Link>
        </nav>
        <div className="mast-actions">
          <Link className="icon-action" to="/search" aria-label="Search articles"><Search size={20} /></Link>
          <Link className="icon-action type-action" to="/settings" aria-label="Reading settings" aria-current={location.pathname === '/settings' ? 'page' : undefined}>Aa</Link>
          {writes && <Link className="solid-action mast-write" to="/create-post">Write</Link>}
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
