import { useContext, useState } from 'react';
import { useSelector } from 'react-redux';
import { SiteContext, siteLimits } from '@/lib/site';
import PolicyPages from './PolicyPages';
import MenuSettings from './MenuSettings';
import ImageStorage from './ImageStorage';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Button } from './ui/button';

export default function SiteSettings() {
  const { site, setSite } = useContext(SiteContext);
  const owner = useSelector(state => state.user.currentUser);
  const [draft, setDraft] = useState(site);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  function change(event) {
    const { name, type, checked, value } = event.target;
    setMessage('');
    setDraft(previous => ({ ...previous, [name]:type === 'checkbox' ? checked : value }));
  }

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/site', { method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify(draft) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Could not save the site settings.');
      setSite(data);
      setDraft(data);
      setMessage('Saved. Visitors see the change on their next page load.');
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  const field = (name, extra) => ({ name, value:draft[name], onChange:change, disabled:busy, ...extra });
  return <><form className="form-stack site-settings" onSubmit={save}>
    <label>Site name<Input {...field('name', { required:true, maxLength:siteLimits.name })} /></label>
    <label>Short description<Textarea {...field('description', { required:true, rows:2, maxLength:siteLimits.description })} />
      <small>Used by search engines and the RSS feed.</small></label>
    <label>About text<Textarea {...field('about', { required:true, rows:6, maxLength:siteLimits.about })} />
      <small>The opening of your About page.</small></label>
    <label>How you score reviews (optional)<Textarea {...field('scoring', { rows:8, maxLength:siteLimits.scoring })} />
      <small>Shown at /how-we-score and linked from scored reviews. Leave empty to hide the page. Useful things to cover: what a 10, 7 and 5 mean, how long you play or test first, who pays for the copy, and whether scores change after updates.</small></label>
    <label>Contact email<Input {...field('contactEmail', { type:'email', maxLength:254 })} />
      <small>Shown publicly on the About page. Leave empty to hide it.</small></label>
    <label>Privacy policy on another site<Input {...field('privacyUrl', { type:'url', maxLength:500, placeholder:'https://' })} /><small>Not needed if you write the page below.</small></label>
    <label>Terms on another site<Input {...field('termsUrl', { type:'url', maxLength:500, placeholder:'https://' })} /></label>
    <label className="site-switch"><input type="checkbox" name="readership" checked={draft.readership} disabled={busy} onChange={change} />
      Count article visits for the Readership report</label>
    <MenuSettings draft={draft} disabled={busy} onChange={(key, value) => { setMessage(''); setDraft(previous => ({ ...previous, [key]:value })); }} />
    <ImageStorage value={draft.imageStorage} saved={site.imageStorage} disabled={busy} onChange={change} />
    <p><strong>Owner account:</strong> {owner.email}<br /><small>Always has full access. It signs in with Google and cannot be changed here.</small></p>
    {error && <p role="alert" className="field-error">{error}</p>}
    <div className="flex flex-wrap items-center gap-3"><Button disabled={busy}>{busy ? 'Saving…' : 'Save site settings'}</Button>
      <span role="status">{message}</span></div>
  </form><PolicyPages /></>;
}
