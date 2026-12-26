import { createPortal } from 'react-dom';
import T from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { Button } from './ui/button';
import Loading from '@/components/Loading';

export default function MediaLibrary({ onChoose, disabled }) {
  const dialog = useRef(null);
  const [open,setOpen] = useState(false);
  const [images,setImages] = useState([]);
  const [cursor,setCursor] = useState(null);
  const [next,setNext] = useState(null);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState(false);
  const [retry,setRetry] = useState(0);
  const [selected,setSelected] = useState(null);
  const [term,setTerm] = useState('');

  useEffect(()=>{
    if (!open) return;
    const controller = new AbortController();
    async function load() {
      try {
        const query = new URLSearchParams(cursor ? {before:cursor} : {});
        const response = await fetch('/api/post/media?'+query,{signal:controller.signal});
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        setImages(previous=>{
          const known = new Set(previous.map(item=>item.src));
          return [...previous,...data.images.filter(item=>!known.has(item.src))];
        });
        setNext(data.next);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return ()=>controller.abort();
  },[open,cursor,retry]);

  function show() {
    setTerm(''); setSelected(null); setImages([]); setNext(null); setCursor(null);
    setLoading(true); setError(false); setOpen(true); setRetry(value=>value+1);
    dialog.current.showModal();
  }
  function choose(kind) {
    dialog.current.close();
    onChoose(kind,selected);
  }
  const matching = images.filter(item=>[item.title,item.alt,item.credit].join(' ').toLowerCase().includes(term.trim().toLowerCase()));
  return <>
    <Button type="button" variant="outline" onClick={show} disabled={disabled} aria-haspopup="dialog">Reuse an image</Button>
    {createPortal(<dialog ref={dialog} onClose={()=>{
      // The close event arrives late, so ignore it if the library was reopened.
      if (!dialog.current.open) setOpen(false);
    }} className="media-library form-stack" aria-labelledby="media-title">
      <header><h2 id="media-title">Image library</h2>
        <button className="text-action" type="button" onClick={()=>dialog.current.close()}>Close</button>
      </header>
      <p>Reuse an image from your saved articles or drafts. Check the description and credit before publishing.</p>
      <label>Filter loaded images<input type="search" value={term} onChange={event=>setTerm(event.target.value)}
        onKeyDown={event=>{if (event.key==='Enter') event.preventDefault();}}/></label>
      <div className="media-grid">
        {matching.map(item=><button type="button" key={item.src} aria-pressed={selected?.src===item.src}
          onClick={()=>setSelected(item)}>
          <img src={item.src} alt={item.alt} loading="lazy" referrerPolicy="no-referrer"/>
          <span>{item.title}</span>
        </button>)}
      </div>
      {loading && <Loading label="Loading images" />}
      {error && <p role="alert">Could not load images. <button className="text-action" type="button" onClick={()=>{
        setLoading(true); setError(false); setRetry(value=>value+1);
      }}>Retry</button></p>}
      {!error && !loading && !matching.length && <p role="status">{term ? 'No matching images.' : next ? 'No images in these articles.' : 'No saved images yet.'}</p>}
      {!error && !loading && next && <button type="button" className="text-action" onClick={()=>{
        setLoading(true); setCursor(next);
      }}>Load older articles</button>}
      {selected && <div className="media-selection">
        <label>Image description<input value={selected.alt} maxLength={300}
          onChange={event=>setSelected({...selected,alt:event.target.value})}/></label>
        {selected.credit && <p>Credit: {selected.credit}</p>}
        <Button type="button" onClick={()=>choose('cover')}>Use as cover</Button>
        <Button type="button" variant="outline" onClick={()=>choose('body')}>Insert in article</Button>
      </div>}
    </dialog>,document.body)}
  </>;
}

MediaLibrary.propTypes = {onChoose:T.func.isRequired,disabled:T.bool};
