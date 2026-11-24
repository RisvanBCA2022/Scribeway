import T from 'prop-types';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import ConfirmRemoval from './ConfirmRemoval';
import { topicName } from '@/lib/topics';
const lists = {
  posts:{endpoint:'/api/post/workspace',headers:['Article','Section','Visibility','Updated','Actions']},
  comments:{endpoint:'/api/comment/getcomments',headers:['Comment','Likes','Article ID','User ID','Created','Actions']},
  users:{endpoint:'/api/user/getusers',headers:['Username','Email','Role','Joined','Actions']}
};
const date=value=>new Date(value).toLocaleDateString();
export default function WorkspaceTable({ type }) {
  const owner=useSelector(state=>state.user.currentUser);
  const [rows,setRows]=useState([]);
  const [offset,setOffset]=useState(0);
  const [retry,setRetry]=useState(0);
  const [more,setMore]=useState(false);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState('');
  const { endpoint,headers }=lists[type];
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      setBusy(true);setError('');
      try {
        const response=await fetch(endpoint+'?sort=desc&startIndex='+offset,{signal:controller.signal});
        if(!response.ok) throw new Error();
        const batch=(await response.json())[type];
        if(controller.signal.aborted)return;
        setRows(previous=>offset ? [...previous,...batch] : batch);setMore(batch.length===9);
      } catch {if(!controller.signal.aborted)setError('Unable to load '+type+'.');}
      finally {if(!controller.signal.aborted)setBusy(false);}
    }
    load();return ()=>controller.abort();
  },[endpoint,type,offset,retry]);
  async function toggleCreator(row) {
    const approved = row.role !== 'creator';
    if (!window.confirm((approved ? 'Grant' : 'Revoke')+' publishing access for '+row.username+'?')) return;
    try {
      const response=await fetch('/api/user/creator/'+row._id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({approved})});
      if(!response.ok) throw Error();
      setRows(previous=>previous.map(item=>item._id===row._id ? {...item,role:approved?'creator':'user'} : item));
    } catch {setError('Could not change creator access.');}
  }
  function cells(row){
    const edit='/update-post/'+row._id;
    const remove=(entity,name,url)=><ConfirmRemoval entity={entity} name={name} endpoint={url} onRemoved={()=>{setOffset(0);setRetry(n=>n+1);}}/>;
    if(type==='posts') return [<Link key="article" to={row.status==='draft'?edit:'/posts/'+row.slug}>{row.title}</Link>,topicName(row.category),<span key="status" className="status-chip" data-state={row.status}>{row.status==="draft"?"Private draft":"Published"}</span>,date(row.updatedAt),<div key="actions" className="row-actions"><Link to={edit}>Edit</Link>{remove('article',row.title,'/api/post/deletepost/'+row._id+'/'+owner._id)}</div>];
    if(type==='users') return [row.username,row.email,row.isAdmin?'Owner':<button key="role" className="text-action" onClick={()=>toggleCreator(row)}>{row.role==='creator'?'Creator · revoke':'Reader · grant creator access'}</button>,date(row.createdAt),row.isAdmin?'Protected':remove('account',row.username,'/api/user/delete/'+row._id)];
    return [row.content,row.numberOfLikes,row.postId,row.userId,date(row.createdAt),remove('comment',row.content,'/api/comment/deletecomment/'+row._id)];
  }
  return <section>{rows.length>0 && <div className="table-scroll" tabIndex={0} aria-label={type+' table'}><table><thead><tr>{headers.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row._id}>{cells(row).map((cell,i)=><td key={headers[i]}>{cell}</td>)}</tr>)}</tbody></table></div>}
    {busy ? <p role="status">Loading {type}…</p> : error ? <p role="alert">{error} <button className="story-link" onClick={()=>setRetry(n=>n+1)}>Try again</button></p> : !rows.length ? <p>No {type==='posts'?'articles':type} yet.</p> : more && <button className="story-link" onClick={()=>setOffset(rows.length)}>Load more</button>}</section>;
}

WorkspaceTable.propTypes = { type:T.oneOf(['posts','users','comments']).isRequired };
