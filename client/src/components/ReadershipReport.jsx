import { useEffect, useState } from 'react';
import Loading from '@/components/Loading';

export default function ReadershipReport() {
  const [report,setReport] = useState(null);
  const [error,setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/post/readership',{signal:controller.signal}).then(response => {
      if (!response.ok) throw Error();
      return response.json();
    }).then(setReport).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  },[]);
  return <section className="story-section"><h2>Article readership · last 30 days</h2>
    {error ? <p role="alert">Readership data could not be loaded.</p> : !report ? <Loading label="Loading readership" shape="rows" /> :
      !report.enabled ? <p>Readership measurement is off for this publication.</p> :
      report.rows.length === 0 ? <p>No article views recorded yet.</p> : <div className="table-scroll"><table>
        <thead><tr>{['Article','Views','Engaged reads','Next-story clicks'].map(text => <th key={text}>{text}</th>)}</tr></thead>
        <tbody>{report.rows.map(row => <tr key={row._id}><td>{row.title || 'Removed article'}</td><td>{row.views}</td><td>{row.reads}</td><td>{row.nextClicks}</td></tr>)}</tbody>
      </table></div>}
  </section>;
}
