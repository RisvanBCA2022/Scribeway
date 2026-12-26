import T from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Bookmark, Link2, Share2 } from 'lucide-react';
import { articlePath } from '@/lib/article';
import { articleShape } from '@/lib/articleShape';
import { readingRequest } from '@/lib/readingList';

function SaveStory({ id }) {
  const [saved,setSaved] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [retry,setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    readingRequest('?postId='+id,{signal:controller.signal})
      .then(data=>setSaved(data.saved))
      .catch(()=>{ if (!controller.signal.aborted) setError('Reading list unavailable.'); });
    return () => controller.abort();
  },[id,retry]);
  async function toggle() {
    setError('');
    if (saved === null) return setRetry(n=>n+1);
    setBusy(true);
    try {
      const result = await readingRequest('/'+id,{method:saved ? 'DELETE' : 'PUT'});
      setSaved(result.saved);
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  return <>
    <button className="text-action" onClick={toggle} disabled={busy || (saved === null && !error)}
      aria-pressed={Boolean(saved)}><Bookmark size={16} aria-hidden="true" fill={saved ? 'currentColor' : 'none'}/>
      {saved ? 'Saved' : saved === null && error ? 'Retry' : 'Save'}</button>
    {saved && <Link to="/dashboard?tab=saved" className="text-action">Reading list</Link>}
    {error && <span role="alert">{error}</span>}
  </>;
}
SaveStory.propTypes = { id:T.string.isRequired };

export default function ReaderTools({ post }) {
  const account = useSelector(state=>state.user.currentUser?._id);
  const bar = useRef(null);
  const [message,setMessage] = useState('');
  const path = articlePath(post.slug);
  useEffect(()=>{
    const body = document.querySelector('.reader-page .post-content');
    const indicator = bar.current;
    if (!body || !indicator) return;
    const update = () => {
      const {top,height} = body.getBoundingClientRect();
      const fraction = Math.max(0, Math.min(1, (window.innerHeight - top) / Math.max(height,1)));
      indicator.style.transform = 'scaleX('+fraction+')';
    };
    const observer = new ResizeObserver(update);
    observer.observe(body);
    observer.observe(document.body);
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',update);
    update();
    return ()=>{
      observer.disconnect();
      window.removeEventListener('scroll',update);
      window.removeEventListener('resize',update);
    };
  },[]);
  async function share(native) {
    const url = new URL(path,location.origin).href;
    setMessage('');
    try {
      if (native) await navigator.share({ title:post.title,url });
      else { await navigator.clipboard.writeText(url); setMessage('Link copied.'); }
    } catch (error) {
      if (error.name !== 'AbortError') setMessage('Share this link: '+url);
    }
  }
  return <div className="reader-tools">
    <div className="reading-progress" aria-hidden="true" ref={bar}/>
    {account ? <SaveStory id={post._id} key={account+post._id}/> :
      <Link className="text-action" to="/sign-in" state={{returnTo:path}}><Bookmark size={16} aria-hidden="true"/>Sign in to save</Link>}
    <button className="text-action" onClick={()=>share(false)}><Link2 size={16} aria-hidden="true"/>Copy link</button>
    {navigator.share && <button className="text-action" onClick={()=>share(true)}><Share2 size={16} aria-hidden="true"/>Share</button>}
    <span role="status">{message}</span>
  </div>;
}
ReaderTools.propTypes = { post:articleShape.isRequired };
