import T from 'prop-types';
import { Link } from 'react-router-dom';
export default function Sidebar({ owner, creator, tab }) {
 const entries = owner ? [['posts','Articles'],['dashboard','Overview'],['comments','Comments'],['users','Users'],['profile','Profile']] : creator ? [['posts','My articles'],['readership','Readership'],['profile','Profile']] : [['profile','Profile']];
 return <nav className="workspace-nav" aria-label="Workspace navigation">{entries.map(([key,label])=><Link key={key} aria-current={tab===key?'page':undefined} to={'/dashboard?tab='+key}>{label}</Link>)}{(owner || creator) && <Link className="solid-action" to="/create-post">New article</Link>}</nav>;
}

Sidebar.propTypes = { creator:T.bool, owner:T.bool, tab:T.string };
