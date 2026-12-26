import { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SiteContext } from '@/lib/site';
import { policyDrafts, policyKeys, policyLimit, policyTitles } from '../../../shared/policies.js';
import Loading from './Loading';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';

export default function PolicyPages() {
  const { site, setSite } = useContext(SiteContext);
  const [texts, setTexts] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/site/policies', { signal:controller.signal }).then(response => { if (!response.ok) throw Error(); return response.json(); })
      .then(setTexts).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  const change = (key, value) => { setMessage(''); setTexts(previous => ({ ...previous, [key]:value })); };
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/site/policies', { method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify(texts) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Could not save these pages.');
      setSite(data);
      setMessage('Saved.');
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  return <section aria-labelledby="policy-title"><h2 id="policy-title">Privacy and terms pages</h2>
    {failed ? <p role="alert">Could not load these pages. Reload to try again.</p> : !texts ? <Loading label="Loading pages" shape="rows" count={2} /> :
    <form className="form-stack site-settings policy-pages" onSubmit={save}>
      <p>These are published at /privacy and /terms and linked in the footer. The drafts describe what this site stores. Fill in the parts in square brackets, and have them checked before you rely on them.</p>
      {policyKeys.map(key => <div key={key}><label>{policyTitles[key]}<Textarea name={key} rows={10} maxLength={policyLimit} value={texts[key]} disabled={busy} onChange={event => change(key, event.target.value)} />
        <small>Start a line with ## to make a heading. Leave empty to have no page.</small></label>
        {!texts[key].trim() && <button type="button" className="text-action" onClick={() => change(key, policyDrafts[key](site))}>Start from a draft</button>}
        {site[key + 'Page'] && <Link className="text-action" to={'/' + key}>View the page</Link>}</div>)}
      {error && <p role="alert" className="field-error">{error}</p>}
      <div className="flex flex-wrap items-center gap-3"><Button disabled={busy}>{busy ? 'Saving…' : 'Save pages'}</Button><span role="status">{message}</span></div>
    </form>}</section>;
}
