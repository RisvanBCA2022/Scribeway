import T from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { topics, topicName } from '@/lib/topics';

const adding = '+new';

export default function SectionField({ value, onChange }) {
  const [used, setUsed] = useState([]);
  const [custom, setCustom] = useState(false);
  const field = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/post/sections', { signal:controller.signal }).then(response => response.ok ? response.json() : null)
      .then(data => { if (data?.sections) setUsed(data.sections); }).catch(() => { /* The standard sections still work. */ });
    return () => controller.abort();
  }, []);
  useEffect(() => { if (custom) field.current?.focus(); }, [custom]);
  const current = value || 'uncategorized';
  const options = [...new Set([...topics, ...used, ...(custom ? [] : [current])])].filter(name => name !== 'uncategorized')
    .sort((a, b) => topicName(a).localeCompare(topicName(b)));

  return <div className="section-field">
    <label>Section<select name="section" value={custom ? adding : current} onChange={event => {
      const next = event.target.value;
      setCustom(next === adding);
      onChange(next === adding ? '' : next);
    }}>
      <option value="uncategorized">No section</option>
      {options.map(name => <option key={name} value={name}>{topicName(name)}</option>)}
      <option value={adding}>Add a new section…</option>
    </select></label>
    {custom && <label>New section name<input ref={field} name="new-section" maxLength={50} value={value} placeholder="For example, Food"
      onChange={event => onChange(event.target.value)} /><small>Saved in lower case. Leave empty for no section.</small></label>}
  </div>;
}
SectionField.propTypes = { value:T.string, onChange:T.func.isRequired };
