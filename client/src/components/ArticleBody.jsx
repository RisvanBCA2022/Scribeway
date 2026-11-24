import T from 'prop-types';
import { useEffect, useMemo, useRef, useState } from 'react';

export default function ArticleBody({ html }) {
  const [message, setMessage] = useState('');
  const body = useRef(null);
  const { markup, headings } = useMemo(() => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const used = new Set();
    const headings = Array.from(doc.querySelectorAll('h2,h3')).map((node,index) => {
      const title = node.textContent.trim();
      const base = 'section-' + (title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'') || index + 1);
      let id = base;
      let suffix = 2;
      while (used.has(id)) id = base + '-' + suffix++;
      used.add(id);
      node.id = id;
      return { id,title };
    });
    doc.querySelectorAll('pre').forEach(node => {
      const button = doc.createElement('button');
      button.type = 'button';
      button.dataset.copyCode = '';
      button.className = 'copy-code text-action';
      button.textContent = 'Copy code';
      node.before(button);
    });
    return { markup:{ __html:doc.body.innerHTML }, headings };
  },[html]);
  useEffect(() => {
    if (location.hash === '#discussion') document.getElementById('discussion')?.scrollIntoView();
    const target = document.getElementById(location.hash.slice(1));
    if (target && body.current?.contains(target)) target.scrollIntoView();
  },[html]);
  async function copy(event) {
    const button = event.target.closest('button[data-copy-code]');
    if (!button) return;
    try {
      await navigator.clipboard.writeText(button.nextElementSibling.textContent);
      setMessage('Code copied.');
    } catch { setMessage('Copy unavailable. Select the code to copy it.'); }
  }
  return <>
    {headings.length >= 3 && <details className="article-outline"><summary>On this page</summary>
      <ul>{headings.map(heading => <li key={heading.id}><a href={'#'+heading.id}>{heading.title}</a></li>)}</ul></details>}
    <p role="status" className={message ? 'reading-column' : 'sr-only'}>{message}</p>
    <div ref={body} className="post-content reading-column" onClick={copy} dangerouslySetInnerHTML={markup}/>
  </>;
}

ArticleBody.propTypes = { html: T.string.isRequired };
