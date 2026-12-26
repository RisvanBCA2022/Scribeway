import T from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { formatPlural, formats } from '@/lib/formats';
import { useInterests } from '@/lib/interests';
import { topicName } from '@/lib/topics';
import PopupDialog from './PopupDialog';
import { Button } from './ui/button';

const messages = { local:'Saved in this browser.', saving:'Saving to your account…', saved:'Saved to your account.',
  failed:'Saved in this browser. Your account copy did not save, so we will try again on your next visit.' };

function InterestChoices({ onReady }) {
  const { interests, sync, toggle } = useInterests();
  const [used, setUsed] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/post/sections', { signal:controller.signal }).then(response => response.ok ? response.json() : null)
      .then(data => { if (data?.sections) setUsed(data.sections); }).catch(() => { /* Earlier choices stay visible. */ });
    return () => controller.abort();
  }, []);
  useEffect(() => { onReady?.(); }, [used, onReady]);
  const topics = [...new Set([...used, ...interests.topics])].filter(topic => topic !== 'uncategorized');
  const group = (kind, label, options, name) => options.length > 0 && <fieldset className="choice-group"><legend>{label}</legend>
    <div className="choice-row">{options.map(option => <label className="choice" key={option}>
      <input type="checkbox" name={'interest-' + kind} value={option} checked={interests[kind].includes(option)} onChange={() => toggle(kind, option)} />
      <span>{name(option)}</span></label>)}</div></fieldset>;
  return <>{group('topics', 'Topics', topics, topicName)}
    {group('formats', 'Types of post', formats, formatPlural)}
    <p role="status" className="settings-status">{messages[sync]}</p></>;
}
InterestChoices.propTypes = { onReady:T.func };

const intro = 'Pick what you like and the home page adds a For you row. You will still see everything else.';

// Opens the choices in place, so nobody has to find the settings page.
export function InterestButton() {
  const { interests } = useInterests();
  const [open, setOpen] = useState(false);
  const count = interests.topics.length + interests.formats.length;
  return <><button type="button" className="solid-action interest-button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
    {count ? 'Your interests (' + count + ')' : 'Choose your interests'}</button>
    {open && <PopupDialog title="Your interests" onClose={() => setOpen(false)}><p>{intro}</p><InterestChoices />
      <div><Button type="button" onClick={() => setOpen(false)}>Done</Button></div></PopupDialog>}</>;
}

export default function InterestPicker() {
  const section = useRef(null);
  const { hash } = useLocation();
  // The list above can change height, so follow the link again once the topics arrive.
  const [follow] = useState(() => () => { if (window.location.hash === '#interests') section.current?.scrollIntoView(); });
  useEffect(() => { follow(); }, [hash, follow]);
  return <section id="interests" ref={section} className="interest-picker" aria-labelledby="interests-title">
    <h2 id="interests-title">Your interests</h2>
    <p className="page-intro">{intro}</p>
    <InterestChoices onReady={follow} />
  </section>;
}
