import T from 'prop-types';
import { menuNameLimit, trendingLimit } from '../../../shared/site.js';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';

const empty = { label:'', url:'' };

export default function MenuSettings({ draft, disabled, onChange }) {
  const rows = Array.from({ length:trendingLimit }, (_, index) => draft.trending?.[index] || empty);
  const edit = (index, key, value) => onChange('trending', rows.map((row, at) => at === index ? { ...row, [key]:value } : row));
  const names = (key, label, hint) => <label>{label}<Textarea name={key} rows={3} disabled={disabled} value={(draft[key] || []).join('\n')}
    onChange={event => onChange(key, event.target.value.split('\n'))} /><small>{hint}</small></label>;
  return <fieldset className="menu-settings" disabled={disabled}>
    <legend>Menus and trending links</legend>
    <p>The menus fill themselves from the Subject on your posts. Trending links are yours to choose. Leave them empty to hide the row.</p>
    {rows.map((row, index) => <div className="trending-row" key={index}>
      <Input name={'trending-label-' + index} aria-label={'Trending link ' + (index + 1) + ' name'} placeholder="Best of 2026" maxLength={40} value={row.label} onChange={event => edit(index, 'label', event.target.value)} />
      <Input name={'trending-url-' + index} aria-label={'Trending link ' + (index + 1) + ' address'} placeholder="/posts/best-of-2026" maxLength={500} value={row.url} onChange={event => edit(index, 'url', event.target.value)} />
    </div>)}
    <small>Use the part of the address after your site’s name, such as /posts/best-of-2026, or a full https:// address.</small>
    {names('menuPins', 'Keep first in the menus (optional)', 'One subject on each line, for example GTA 6. Up to ' + menuNameLimit + '.')}
    {names('menuHidden', 'Leave out of the menus (optional)', 'One subject on each line. Their posts and pages stay public.')}
  </fieldset>;
}
MenuSettings.propTypes = { draft:T.object.isRequired, disabled:T.bool, onChange:T.func.isRequired };
