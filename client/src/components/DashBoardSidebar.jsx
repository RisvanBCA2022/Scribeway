import T from 'prop-types';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

function navigation(owner, creator) {
  if (owner) return [
    ['Write',[['posts','Articles'],['review','To review'],['saved','Reading list']]],
    ['Community',[['comments','Comments'],['users','Users'],['requests','Write requests']]],
    ['Site',[['dashboard','Overview'],['readership','Readership'],['activity','Activity'],['site','Site settings'],['notifications','Notifications'],['profile','Profile']]],
  ];
  if (creator) return [
    ['Write',[['posts','My articles'],['saved','Reading list']]],
    ['Site',[['readership','Readership'],['notifications','Notifications'],['profile','Profile']]],
  ];
  return [['Your account',[['saved','Reading list'],['write','Write for us'],['notifications','Notifications'],['profile','Profile']]]];
}

export default function Sidebar({ owner, creator, tab }) {
  const [counts,setCounts] = useState({});
  useEffect(()=>{
    if (!owner) return;
    const controller = new AbortController();
    async function count(key,path,total) {
      try {
        const response = await fetch(path,{signal:controller.signal});
        if (!response.ok) return;
        const value = (await response.json())[total];
        if (!controller.signal.aborted) setCounts(previous=>({...previous,[key]:value}));
      } catch { /* Each queue reports its own loading problems. */ }
    }
    function refresh() {
      count('review','/api/post/workspace?visibility=pending&limit=1','totalPosts');
      count('requests','/api/user/write-requests','total');
      count('comments','/api/comment/reports','total');
    }
    refresh();
    window.addEventListener('scribeway:queues',refresh);
    return ()=>{ controller.abort(); window.removeEventListener('scribeway:queues',refresh); };
  },[owner,tab]);
  return <nav className="workspace-nav" aria-label="Workspace navigation">
    {(owner || creator) && <Link className="solid-action" to="/create-post">New article</Link>}
    {navigation(owner, creator).map(([group, entries]) => <div className="workspace-group" key={group}>
      <p id={'workspace-' + group.split(' ')[0]}>{group}</p>
      <ul aria-labelledby={'workspace-' + group.split(' ')[0]}>{entries.map(([key, label]) => <li key={key}>
        <Link aria-current={tab === key ? 'page' : undefined} to={'/dashboard?tab=' + key}>{label}{counts[key] > 0 && ' ('+counts[key]+')'}</Link>
      </li>)}</ul>
    </div>)}
  </nav>;
}

Sidebar.propTypes = { creator:T.bool, owner:T.bool, tab:T.string };
