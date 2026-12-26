import T from 'prop-types';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import ConfirmRemoval from './ConfirmRemoval';
import { formatName } from '@/lib/formats';
import { topicName } from '@/lib/topics';
import Loading from '@/components/Loading';
const lists = {
  posts:{endpoint:'/api/post/workspace',headers:['Article','Format','Section','Visibility','Updated','Actions']},
  comments:{endpoint:'/api/comment/getcomments',headers:['Comment','Likes','Article ID','User ID','Created','Actions']},
  users:{endpoint:'/api/user/getusers',headers:['Username','Email','Role','Joined','Actions']}
};
const date=value=>new Date(value).toLocaleDateString();
export default function WorkspaceTable({ type, queue }) {
  const owner=useSelector(state=>state.user.currentUser);
  const [visibility,setVisibility]=useState(queue ? 'pending' : '');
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
        const query = new URLSearchParams({sort:'desc',startIndex:offset});
        if (type === 'posts') query.set('view','table');
        if (visibility) query.set('visibility',visibility);
        const response=await fetch(endpoint+'?'+query,{signal:controller.signal});
        if(!response.ok) throw new Error();
        const batch=(await response.json())[type];
        if(controller.signal.aborted)return;
        setRows(previous=>offset ? [...previous,...batch] : batch);setMore(batch.length===9);
      } catch {if(!controller.signal.aborted)setError('Unable to load '+type+'.');}
      finally {if(!controller.signal.aborted)setBusy(false);}
    }
    load();return ()=>controller.abort();
  },[endpoint,type,offset,retry,visibility]);
  async function toggleCreator(row) {
    const approved = row.role !== 'creator';
    if (!window.confirm((approved ? 'Grant' : 'Revoke')+' publishing access for '+row.username+'?'+(approved ? '' : ' Their scheduled posts will become drafts. Published posts stay up.'))) return;
    try {
      const response=await fetch('/api/user/creator/'+row._id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({approved})});
      if(!response.ok) throw Error();
      setRows(previous=>previous.map(item=>item._id===row._id ? {...item,role:approved?'creator':'user',canPublish:false} : item));
    } catch {setError('Could not change creator access.');}
  }
  async function toggleReview(row) {
    const direct = !row.canPublish;
    if (!window.confirm(direct ? 'Let '+row.username+' publish without review?' : 'Review posts by '+row.username+' before they go live? Their scheduled posts will move to your review queue.')) return;
    try {
      const response=await fetch('/api/user/creator/'+row._id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({approved:true,direct})});
      if(!response.ok) throw Error();
      setRows(previous=>previous.map(item=>item._id===row._id ? {...item,canPublish:direct} : item));
    } catch {setError('Could not change review for this writer.');}
  }
  function cells(row){
    const edit='/update-post/'+row._id;
    const remove=(entity,name,url)=><ConfirmRemoval entity={entity} name={name} endpoint={url} onRemoved={()=>{setOffset(0);setRetry(n=>n+1);}}/>;
    if(type==='posts') return [<span key="article"><Link to={queue || (row.status && row.status!=='published')?edit:'/posts/'+row.slug}>{row.title}</Link>{row.author && row.author!==owner.username && <small className="row-author">by {row.author}</small>}</span>,formatName(row.format),topicName(row.category),<span key="status" className="status-chip" data-state={row.status}>{row.status === 'scheduled' ? 'Scheduled for ' + new Date(row.publishedAt).toLocaleString() : ({draft:'Private draft',pending:'Waiting for review',archived:'Archived'})[row.status] || 'Published'}{row.workingCopy?.submittedAt ? ' + edits waiting for review' : row.workingCopy?.savedAt && ' + private edits'}{row.returned && ' · sent back'}</span>,date(row.updatedAt),<div key="actions" className="row-actions"><Link to={edit}>{queue ? 'Review' : 'Edit'}</Link>{(row.workingCopy || (row.status && row.status!=='published')) && <a href={'/preview/'+row._id} target="_blank" rel="noopener">Preview</a>}<Link to={'/create-post?copy='+row._id}>Duplicate</Link>{remove('article',row.title,'/api/post/deletepost/'+row._id+'/'+owner._id)}</div>];
    if(type==='users') return [row.username,row.email,row.isAdmin?'Owner':<div key="role" className="access-actions"><button className="text-action" onClick={()=>toggleCreator(row)}>{row.role==='creator'?'Creator · revoke':'Reader · grant creator access'}</button>{row.role==='creator' && <button className="text-action" onClick={()=>toggleReview(row)}>{row.canPublish?'Publishes directly · require review':'Posts reviewed · allow direct publishing'}</button>}</div>,date(row.createdAt),row.isAdmin?'Protected':remove('account',row.username,'/api/user/delete/'+row._id)];
    return [<span key="comment" className="table-comment">{row.content}</span>,row.numberOfLikes,row.postId,row.userId,date(row.createdAt),remove('comment',row.content.length > 80 ? row.content.slice(0,80) + '…' : row.content,'/api/comment/deletecomment/'+row._id)];
  }
  return <section>
    {type === 'posts' && !queue && <div className="filter-list" role="group" aria-label="Filter articles by visibility">
      {Object.entries({'':'All articles',draft:'Drafts',pending:'In review',scheduled:'Scheduled',published:'Published',archived:'Archived'})
        .map(([value,label])=><button key={value} className="filter-chip" aria-pressed={visibility===value}
          onClick={()=>{
            if (visibility===value) return;
            setRows([]); setOffset(0); setVisibility(value);
          }}>{label}</button>)}
    </div>}
    {rows.length>0 && <div className="table-scroll" tabIndex={0} aria-label={type+' table'}><table><thead><tr>{headers.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row._id}>{cells(row).map((cell,i)=><td key={headers[i]}>{cell}</td>)}</tr>)}</tbody></table></div>}
    {busy ? <Loading label={'Loading ' + type} shape="rows" count={6} /> : error ? <p role="alert">{error} <button className="story-link" onClick={()=>setRetry(n=>n+1)}>Try again</button></p> : !rows.length ? <p role="status">{queue ? 'Nothing is waiting for review.' : visibility ? 'No articles with this visibility.' : 'No '+(type==='posts'?'articles':type)+' yet.'}</p> : more && <button className="story-link" onClick={()=>setOffset(rows.length)}>Load more</button>}</section>;
}

WorkspaceTable.propTypes = { type:T.oneOf(['posts','users','comments']).isRequired, queue:T.bool };
