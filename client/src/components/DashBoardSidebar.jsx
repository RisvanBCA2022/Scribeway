import T from 'prop-types';
import { Link } from 'react-router-dom';

function navigation(owner, creator) {
  if (owner) return [
    ['Write',[['posts','Articles'],['saved','Reading list']]],
    ['Community',[['comments','Comments'],['users','Users']]],
    ['Site',[['dashboard','Overview'],['readership','Readership'],['activity','Activity'],['site','Site settings'],['profile','Profile']]],
  ];
  if (creator) return [
    ['Write',[['posts','My articles'],['saved','Reading list']]],
    ['Site',[['readership','Readership'],['profile','Profile']]],
  ];
  return [['Your account',[['saved','Reading list'],['profile','Profile']]]];
}

export default function Sidebar({ owner, creator, tab }) {
  return <nav className="workspace-nav" aria-label="Workspace navigation">
    {(owner || creator) && <Link className="solid-action" to="/create-post">New article</Link>}
    {navigation(owner, creator).map(([group, entries]) => <div className="workspace-group" key={group}>
      <p id={'workspace-' + group.split(' ')[0]}>{group}</p>
      <ul aria-labelledby={'workspace-' + group.split(' ')[0]}>{entries.map(([key, label]) => <li key={key}>
        <Link aria-current={tab === key ? 'page' : undefined} to={'/dashboard?tab=' + key}>{label}</Link>
      </li>)}</ul>
    </div>)}
  </nav>;
}

Sidebar.propTypes = { creator:T.bool, owner:T.bool, tab:T.string };
