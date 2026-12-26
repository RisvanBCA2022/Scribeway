import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useSite } from '@/lib/site';
import InterestPicker from '@/components/InterestPicker';
import { preferenceOptions, usePreferences } from '@/lib/preferences';

const groups = [
  { key:'theme', label:'Theme', names:{ system:'Match device', light:'Light', dark:'Dark', dim:'Dim' } },
  { key:'font', label:'Font', names:{ hanken:'Hanken Grotesk', literata:'Literata', atkinson:'Atkinson Hyperlegible Next', system:'System font' } },
  { key:'size', label:'Article text size', names:{ 17:'Small', 19:'Standard', 22:'Large', 26:'Extra large' } },
  { key:'width', label:'Article line width', names:{ narrow:'Narrow', normal:'Normal', wide:'Wide' } },
];
const messages = {
  local:'Saved in this browser.',
  saving:'Saving to your account…',
  saved:'Saved to your account.',
  failed:'Saved in this browser. Your account copy did not save, so we will try again on your next visit.',
};

export default function Settings() {
  const { preferences, setPreference, sync } = usePreferences();
  const site = useSite();
  const account = useSelector(state => state.user.currentUser);
  return <main id="main-content" tabIndex={-1} className="utility-page">
    <h1>Reading settings</h1>
    <p className="page-intro">These choices apply across {site.name}.</p>
    <div className="settings-grid">
      <form onSubmit={event => event.preventDefault()}>
        {groups.map(({ key, label, names }) => <fieldset className="choice-group" key={key}>
          <legend>{label}</legend>
          <div className="choice-row">{preferenceOptions[key].map(option => <label className="choice" key={option}>
            <input type="radio" name={key} value={option} checked={preferences[key] === option} onChange={() => setPreference(key, option)} />
            <span>{names[option]}</span>
          </label>)}</div>
        </fieldset>)}
        <p role="status" className="settings-status">{messages[sync]}</p>
        {!account && <p className="settings-status"><Link className="text-action" to="/sign-in">Sign in</Link> to use them on your other devices.</p>}
      </form>
      <section className="settings-preview" aria-labelledby="preview-heading">
        <h2 id="preview-heading">Preview</h2>
        <div className="post-content">
          <h3>The tide decides where you can go</h3>
          <p>Paths appear, flood and reappear, so the same bay is three different places in a day. You learn to read the water before you read the map.</p>
          <p>A good page works the same way. It stays out of the way until <a href="#preview-heading">you need it</a>.</p>
        </div>
      </section>
    </div>
    <InterestPicker />
  </main>;
}
