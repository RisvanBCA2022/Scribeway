import T from 'prop-types';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { articlePath } from '@/lib/article';
import { articleMarkup } from '@/lib/articleMarkup';
import { articleShape } from '@/lib/articleShape';
import { useChecklist } from '@/lib/progress';
import ImageViewer from './ImageViewer';

export default function ArticleBody({ post, sideOutline = false, preview = false }) {
  const account = useSelector(state => state.user.currentUser?._id);
  const [message, setMessage] = useState('');
  const body = useRef(null);
  const { markup, headings, checklists } = useMemo(() => {
    const { html, ...rest } = articleMarkup(post.content, post.format === 'list' ? { order:post.listOrder, matches:post.listMatches } : undefined);
    return { markup:{ __html:html }, ...rest };
  },[post.content,post.format,post.listOrder,post.listMatches]);
  const { done, failed, items, tick, clear } = useChecklist(post,checklists,account);
  const ticked = items.filter(item => done.has(item)).length;
  const [wide] = useState(() => window.matchMedia('(min-width: 1100px)').matches);
  useEffect(() => {
    if (location.hash === '#discussion') document.getElementById('discussion')?.scrollIntoView();
    const target = document.getElementById(location.hash.slice(1));
    if (target && body.current?.contains(target)) target.scrollIntoView();
  },[post.content]);
  // The article is plain HTML, so its boxes and counts are updated by hand.
  useEffect(() => {
    body.current.querySelectorAll('input[data-check]').forEach(input => { input.checked = done.has(input.dataset.check); });
    body.current.querySelectorAll('[data-checklist]').forEach(status => {
      const ids = checklists[status.dataset.checklist];
      const count = ids.filter(id => done.has(id)).length;
      status.firstChild.value = count;
      status.lastChild.textContent = count + ' of ' + ids.length + ' done';
    });
  },[done,checklists,markup]);
  const latestTick = useRef(tick);
  useEffect(() => { latestTick.current = tick; });
  useEffect(() => {
    const node = body.current;
    const change = event => { if (event.target.dataset.check) latestTick.current(event.target.dataset.check,event.target.checked); };
    node.addEventListener('change',change);
    return () => node.removeEventListener('change',change);
  },[]);
  const [viewer, setViewer] = useState(null);
  useEffect(() => {
    const blocks = body.current.querySelectorAll('pre');
    if (!blocks.length) return;
    let current = true;
    // Loaded only for articles with code. Without it the code stays readable.
    import('@/lib/highlight').then(({ colourCode }) => {
      if (current) blocks.forEach(node => colourCode(node.querySelector('code') || node));
    }).catch(() => {});
    return () => { current = false; };
  },[markup]);
  function showImage(button) {
    // Some browsers do not focus a clicked button, and closing the viewer returns there.
    button.focus();
    const group = button.closest('.gallery');
    const images = Array.from((group || button).querySelectorAll('img'));
    setViewer({ images:images.map(({ src,alt }) => ({ src,alt })), start:images.indexOf(button.querySelector('img')) });
  }
  function playVideo(button) {
    const player = document.createElement('iframe');
    player.src = button.dataset.video;
    player.title = button.dataset.name + ' video';
    player.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    button.replaceWith(player);
    player.focus();
  }
  async function act(event) {
    const image = event.target.closest('button[data-zoom]');
    if (image) return showImage(image);
    const video = event.target.closest('button[data-video]');
    if (video) return playVideo(video);
    const button = event.target.closest('button[data-copy-code]');
    if (!button) return;
    try {
      await navigator.clipboard.writeText(button.nextElementSibling.textContent);
      setMessage('Code copied.');
    } catch { setMessage('Copy unavailable. Select the code to copy it.'); }
  }
  return <>
    {viewer && <ImageViewer {...viewer} onClose={() => setViewer(null)} />}
    {headings.length >= 3 && <details className="article-outline" open={sideOutline && wide}><summary>{post.format === 'list' ? 'In this list' : sideOutline ? 'In this guide' : 'On this page'}</summary>
      <ul>{headings.map(heading => <li key={heading.id}><a href={'#'+heading.id}>{heading.title}
        {heading.items.length > 0 && <span> ({heading.items.filter(item => done.has(item)).length}/{heading.items.length})</span>}</a></li>)}</ul></details>}
    <div className="reader-text">
      <p role="status" className={message ? 'reading-column' : 'sr-only'}>{message}</p>
      <div ref={body} className="post-content reading-column" onClick={act} dangerouslySetInnerHTML={markup}/>
      {items.length > 0 && preview && <p className="reading-column checklist-note">Readers can save their ticks after you publish.</p>}
      {items.length > 0 && !preview && <div className="reading-column checklist-note">
        <p role="status">{failed ? 'Your ticks are saved in this browser. Your account copy did not save, so it will be sent next time.' :
          account ? 'Ticks save to your account.' : 'Ticks save in this browser.'}</p>
        {!account && <p><Link to="/sign-in" state={{returnTo:articlePath(post.slug)}}>Sign in</Link> to keep them on every device.</p>}
        {ticked > 0 && <button type="button" className="text-action" onClick={() => {
          if (window.confirm('Clear all your ticks on this page?')) clear();
        }}>Clear my ticks</button>}
      </div>}
    </div>
  </>;
}

ArticleBody.propTypes = { post:articleShape.isRequired, sideOutline:T.bool, preview:T.bool };
