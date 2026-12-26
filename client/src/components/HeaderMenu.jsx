import T from 'prop-types';
import { useEffect, useRef } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatPlural } from '@/lib/formats';

// One entry in the header: a link, and a button that opens its panel. A mouse can also open it by pointing.
export default function HeaderMenu({ id, label, to, format, current, open, onOpen, children }) {
  const timer = useRef(null);
  const pointed = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  function point(event, next) {
    if (event.pointerType !== 'mouse' || !children || !window.matchMedia('(min-width: 1181px)').matches) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { pointed.current = next; onOpen(next); }, next ? 120 : 220);
  }
  function toggle() {
    clearTimeout(timer.current);
    // Clicking a panel that pointing opened keeps it, because the visitor meant to open it.
    if (open && pointed.current) pointed.current = false;
    else onOpen(!open);
  }
  const swatch = format && <span className="swatch" data-format={format} aria-hidden="true" />;
  return <div className="menu-item" data-open={open} onPointerEnter={event => point(event, true)} onPointerLeave={event => point(event, false)}>
    {to ? <Link to={to} aria-current={current ? 'page' : undefined}>{swatch}{label}</Link> : null}
    {children && <button type="button" className={'menu-toggle' + (to ? '' : ' menu-word')} data-menu={id} aria-expanded={open} aria-controls={'menu-' + id}
      aria-label={to ? (open ? 'Close ' : 'Open ') + label.toLowerCase() + ' menu' : undefined} onClick={toggle}>{!to && label}<ChevronDown size={18} aria-hidden="true" /></button>}
    {children && <div id={'menu-' + id} className="menu-panel" data-format={format} hidden={!open}>{children}</div>}
  </div>;
}
HeaderMenu.propTypes = { id:T.string.isRequired, label:T.string.isRequired, to:T.string, format:T.string, current:T.bool, open:T.bool, onOpen:T.func.isRequired, children:T.node };

export function SubjectBlocks({ format, to, subjects }) {
  const plural = formatPlural(format);
  return <><Link className="menu-all" to={to}><span>All {plural.toLowerCase()}</span><ArrowRight size={24} aria-hidden="true" /></Link>
    <ul className="menu-blocks">{subjects.map(({ slug, name, score, post }) => <li key={slug}><Link to={(post ? '/posts/' : '/subjects/') + encodeURIComponent(slug)}><span>{name}</span>
      {score !== undefined && <strong>{score}<span className="sr-only"> out of 10</span></strong>}</Link></li>)}</ul></>;
}
SubjectBlocks.propTypes = { format:T.string.isRequired, to:T.string.isRequired, subjects:T.arrayOf(T.shape({ slug:T.string, name:T.string, score:T.number, post:T.bool })).isRequired };
