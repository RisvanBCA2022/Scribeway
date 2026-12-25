import T from 'prop-types';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { Button } from './ui/button';

function EditorDialog({ title, onClose, children }) {
  const dialog = useRef(null);
  useEffect(() => { if (!dialog.current.open) dialog.current.showModal(); }, []);
  return createPortal(<dialog ref={dialog} className="media-library form-stack" aria-labelledby="editor-dialog-title" onClose={onClose}
    onKeyDown={event => { if (event.key === 'Enter' && event.target.tagName === 'INPUT') event.preventDefault(); }}>
    <header><h2 id="editor-dialog-title">{title}</h2>
      <button className="text-action" type="button" onClick={onClose}>Close</button></header>
    {children}
  </dialog>, document.body);
}
EditorDialog.propTypes = { title:T.string.isRequired, onClose:T.func.isRequired, children:T.node };

const sizes = [['', 'Full width'], ['50%', 'Half'], ['33%', 'One third']];

export function ImageOptions({ image, onSave, onRemove, onClose }) {
  const [alt, setAlt] = useState(image.alt);
  const [width, setWidth] = useState(image.width);
  return <EditorDialog title="Image options" onClose={onClose}>
    <img className="option-image" src={image.src} alt="" />
    <label>Image description<input name="image-alt" value={alt} maxLength={300} onChange={event => setAlt(event.target.value)} />
      <small>Say what the picture shows, for readers who cannot see it.</small></label>
    {!image.gallery && <fieldset className="choice-group"><legend>Size</legend>
      <div className="choice-row">{sizes.map(([value, label]) => <label className="choice" key={label}>
        <input type="radio" name="image-width" value={value} checked={width === value} onChange={() => setWidth(value)} /><span>{label}</span></label>)}</div>
      <small>Phones always show the full width.</small></fieldset>}
    <div className="flex flex-wrap items-center gap-3"><Button type="button" onClick={() => onSave({ alt, width })}>Save image</Button>
      <button type="button" className="text-action" onClick={onRemove}>Remove from article</button></div>
  </EditorDialog>;
}
ImageOptions.propTypes = { image:T.shape({ src:T.string, alt:T.string, width:T.string, gallery:T.bool }).isRequired,
  onSave:T.func.isRequired, onRemove:T.func.isRequired, onClose:T.func.isRequired };

export function VideoLink({ onInsert, onClose }) {
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  return <EditorDialog title="Add a video" onClose={onClose}>
    <label>Video link<input name="video-link" type="url" value={link} placeholder="https://www.youtube.com/watch?v=…" onChange={event => { setLink(event.target.value); setError(''); }} />
      <small>YouTube, Vimeo, or an https link to an .mp4 or .webm file. You can also paste the link on its own line in the article.</small></label>
    {error && <p role="alert" className="field-error">{error}</p>}
    <div><Button type="button" disabled={!link.trim()} onClick={() => { try { onInsert(link); } catch (reason) { setError(reason.message); } }}>Add video</Button></div>
  </EditorDialog>;
}
VideoLink.propTypes = { onInsert:T.func.isRequired, onClose:T.func.isRequired };
