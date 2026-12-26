import T from 'prop-types';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { reportReasons } from '../../../shared/comments.js';
import ConfirmRemoval from './ConfirmRemoval';
import { Button } from './ui/button';

export default function CommentReports({ onRemoved }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/comment/reports', { signal:controller.signal }).then(response => { if (!response.ok) throw Error(); return response.json(); })
      .then(result => { setData(result); setFailed(false); }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [retry]);
  function answered() {
    window.dispatchEvent(new Event('scribeway:queues'));
    setRetry(value => value + 1);
  }
  async function dismiss(id) {
    setError('');
    try {
      const response = await fetch('/api/comment/reports/' + id + '/dismiss', { method:'POST' });
      if (!response.ok) throw Error();
      answered();
    } catch { setError('Could not dismiss this report. Try again.'); }
  }
  if (failed) return <p role="alert">Could not load reports. <button className="text-action" onClick={() => setRetry(value => value + 1)}>Try again</button></p>;
  if (!data?.total) return null;
  return <section className="comment-reports" aria-labelledby="reports-title">
    <h2 id="reports-title">Reported comments ({data.total})</h2>
    {error && <p role="alert" className="field-error">{error}</p>}
    <ul className="request-list">{data.reports.map(item => <li key={item._id}>
      <p><strong>{item.author}</strong>{item.title && <> on {item.slug ? <Link className="text-action" to={'/posts/' + item.slug + '#discussion'}>{item.title}</Link> : item.title}</>}</p>
      <blockquote className="request-message">{item.content}</blockquote>
      <ul className="report-reasons">{item.reasons.map((report, index) => <li key={index}><strong>{reportReasons[report.reason]}</strong>, from {report.by}{report.details && ': ' + report.details}</li>)}</ul>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="button" variant="outline" onClick={() => dismiss(item._id)}>Keep comment</Button>
        <ConfirmRemoval entity="comment" name={item.content.length > 80 ? item.content.slice(0, 80) + '…' : item.content}
          endpoint={'/api/comment/deletecomment/' + item._id} onRemoved={() => { answered(); onRemoved(); }} /></div>
    </li>)}</ul>
    {data.total > data.reports.length && <p>Showing the oldest {data.reports.length}. More appear as you answer these.</p>}
  </section>;
}
CommentReports.propTypes = { onRemoved:T.func.isRequired };
