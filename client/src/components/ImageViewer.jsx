import T from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export default function ImageViewer({ images, start, onClose }) {
  const dialog = useRef(null);
  const [index, setIndex] = useState(start);
  useEffect(() => { if (!dialog.current.open) dialog.current.showModal(); }, []);
  const many = images.length > 1;
  const move = step => setIndex(value => (value + step + images.length) % images.length);
  const { src, alt } = images[index];
  return <dialog ref={dialog} className="image-viewer" aria-label="Image viewer" onClose={onClose}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    onKeyDown={event => { if (many && event.key === 'ArrowRight') move(1); if (many && event.key === 'ArrowLeft') move(-1); }}>
    <img key={src} src={src} alt={alt} />
    <div className="viewer-bar">
      {many && <button type="button" className="icon-action" aria-label="Previous image" onClick={() => move(-1)}><ChevronLeft size={24} aria-hidden="true" /></button>}
      <p aria-live="polite">{many && <strong>{index + 1} of {images.length} </strong>}{alt}</p>
      {many && <button type="button" className="icon-action" aria-label="Next image" onClick={() => move(1)}><ChevronRight size={24} aria-hidden="true" /></button>}
      <button type="button" className="icon-action" aria-label="Close image" onClick={() => dialog.current.close()}><X size={24} aria-hidden="true" /></button>
    </div>
  </dialog>;
}
ImageViewer.propTypes = { images:T.arrayOf(T.shape({ src:T.string, alt:T.string })).isRequired, start:T.number.isRequired, onClose:T.func.isRequired };
