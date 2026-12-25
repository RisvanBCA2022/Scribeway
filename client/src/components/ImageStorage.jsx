import T from 'prop-types';
import { useEffect, useState } from 'react';
import { imageStorages } from '../../../shared/site.js';
import { Button } from './ui/button';

export default function ImageStorage({ value, saved, disabled, onChange }) {
  const [status, setStatus] = useState(null);
  const [failed, setFailed] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/site/images', { signal:controller.signal }).then(response => { if (!response.ok) throw Error(); return response.json(); })
      .then(data => setStatus(data.cloudinary)).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);

  async function test() {
    setTesting(true); setResult(null);
    try {
      const response = await fetch('/api/site/images/test', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ provider:value }) });
      const data = await response.json().catch(() => ({}));
      setResult({ ok:response.ok, text:data.message || 'The test did not finish. Try again.' });
    } catch { setResult({ ok:false, text:'Could not reach the server. Try again.' }); }
    finally { setTesting(false); }
  }

  const ready = status?.state === 'ready';
  const notes = {
    cloudinary:failed ? 'Could not check the setup. Reload the page.' : !status ? 'Checking the setup…'
      : ready ? 'Connected to ' + status.cloud + '. Free plan, no bank card.'
      : status.state === 'invalid' ? 'CLOUDINARY_URL on the server is not complete. Copy it again with the real key and secret, then restart the server.'
      : 'Not set up yet. Add CLOUDINARY_URL to the server and restart it.',
    firebase:'Needs the paid Firebase Blaze plan.',
  };
  return <fieldset className="storage-choice" disabled={disabled}>
    <legend>Image storage</legend>
    {Object.entries(imageStorages).map(([key, label]) => <label key={key}>
      <input type="radio" name="imageStorage" value={key} checked={value === key}
        disabled={key === 'cloudinary' && !ready && saved !== key} onChange={event => { setResult(null); onChange(event); }} />
      <span>{label}<small>{notes[key]}</small></span>
    </label>)}
    <small>New uploads use your choice after you save. Images already on the site keep their current address.</small>
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant="outline" disabled={testing} onClick={test}>{testing ? 'Testing…' : 'Test ' + imageStorages[value]}</Button>
      <span role="status" className={result && !result.ok ? 'field-error' : undefined}>{result?.text}</span>
    </div>
  </fieldset>;
}

ImageStorage.propTypes = { value:T.string.isRequired, saved:T.string, disabled:T.bool, onChange:T.func.isRequired };
