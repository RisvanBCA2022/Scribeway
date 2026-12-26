import T from 'prop-types';
import { createPortal } from 'react-dom';
import { useEffect, useRef } from 'react';

export default function PopupDialog({ title, onClose, children }) {
  const dialog = useRef(null);
  useEffect(() => { if (!dialog.current.open) dialog.current.showModal(); }, []);
  return createPortal(<dialog ref={dialog} className="media-library form-stack" aria-labelledby="popup-title" onClose={onClose}
    onKeyDown={event => { if (event.key === 'Enter' && event.target.tagName === 'INPUT') event.preventDefault(); }}>
    <header><h2 id="popup-title">{title}</h2>
      <button className="text-action" type="button" onClick={onClose}>Close</button></header>
    {children}
  </dialog>, document.body);
}
PopupDialog.propTypes = { title:T.string.isRequired, onClose:T.func.isRequired, children:T.node };
