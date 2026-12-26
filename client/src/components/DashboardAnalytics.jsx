import T from 'prop-types';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ReadershipReport from './ReadershipReport';
import Loading from '@/components/Loading';
const reports = [
  { label:'Articles', tab:'posts', path:'post/workspace', field:'Posts', row:'title' },
  { label:'Registered accounts', tab:'users', path:'user/getusers', field:'Users', row:'username' },
  { label:'Comments', tab:'comments', path:'comment/getcomments', field:'Comments', row:'content' }
];
function Report({ report }) {
  const [data,setData]=useState(null);
  const [error,setError]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      setError(false);
      try {
        const response=await fetch('/api/'+report.path+'?limit=5&sort=desc',{signal:controller.signal});
        if(!response.ok)throw new Error();
        setData(await response.json());
      } catch {if(!controller.signal.aborted)setError(true);}
    }
    load();return ()=>controller.abort();
  },[report,retry]);
  return <section className="report"><h2>{report.label}</h2>
    {error ? <p role="alert">Unable to load. <button onClick={()=>setRetry(n=>n+1)}>Retry</button></p> : !data ? <Loading label="Loading overview" shape="rows" /> : <>
    <strong className="report-count">{data['total'+report.field]}</strong><p>{data['lastMonth'+report.field]} added in the past month</p>
    <ul>{data[report.tab].map(item=><li key={item._id}>{item[report.row]}</li>)}</ul></>}
    <Link className="story-link" to={'/dashboard?tab='+report.tab}>View {report.label.toLowerCase()}</Link></section>;
}
export default function DashboardAnalytics(){return <><div className="reports">{reports.map(report=><Report key={report.tab} report={report}/>)}</div><ReadershipReport /></>;}

Report.propTypes = { report:T.shape({ path:T.string, label:T.string, field:T.string, tab:T.string, row:T.string }).isRequired };
