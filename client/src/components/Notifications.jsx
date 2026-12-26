import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Loading from '@/components/Loading';

const quoted = item => item.title ? '“' + item.title + '”' : '';
const who = item => item.actorName || 'Someone';
function describe(item) {
  const editor = item.post && '/update-post/' + item.post;
  const page = item.slug && '/posts/' + item.slug;
  switch (item.kind) {
    case 'waiting': return { text:who(item) + ' submitted ' + (quoted(item) || 'a post') + ' for your review', to:editor };
    case 'request': return { text:who(item) + ' asked to write here', to:'/dashboard?tab=requests' };
    case 'approved': return { text:(quoted(item) || 'Your post') + ' was approved', to:page || editor };
    case 'returned': return { text:(quoted(item) || 'Your post') + ' was sent back with a note', to:editor };
    case 'reply': return { text:who(item) + ' replied to your comment' + (item.title ? ' on ' + quoted(item) : ''), to:page && page + '#discussion' };
    case 'report': return { text:'A comment was reported' + (item.title ? ' on ' + quoted(item) : ''), to:'/dashboard?tab=comments' };
    case 'accepted': return { text:'You can now write here. Start your first article.', to:'/create-post' };
    default: return { text:'Your request to write was not accepted this time', to:'/dashboard?tab=write' };
  }
}

export default function Notifications() {
  const [items, setItems] = useState(null);
  const [next, setNext] = useState(null);
  const [before, setBefore] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/user/notifications' + (before ? '?before=' + before : ''), { signal:controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        setItems(previous => before ? [...(previous || []), ...data.items] : data.items);
        setNext(data.next);
        // Everything up to the newest one shown counts as read. Later arrivals do not.
        if (!before && data.items.some(item => !item.read)) {
          const saved = await fetch('/api/user/notifications/read', { method:'POST', headers:{'Content-Type':'application/json'},
            body:JSON.stringify({ until:data.items[0].time }) });
          if (saved.ok) window.dispatchEvent(new Event('scribeway:queues'));
        }
      } catch { if (!controller.signal.aborted) setFailed(true); }
    }
    load();
    return () => controller.abort();
  }, [before, retry]);

  return <section>
    {items?.length > 0 && <ul className="notice-list">{items.map(item => {
      const { text, to } = describe(item);
      return <li key={item._id} data-unread={!item.read}>
        <p>{!item.read && <strong className="notice-new">New </strong>}{to ? <Link to={to}>{text}</Link> : text}</p>
        <time dateTime={item.time}>{new Date(item.time).toLocaleString()}</time>
      </li>;
    })}</ul>}
    {failed ? <p role="alert">Could not load notifications. <button className="text-action" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>Try again</button></p>
      : !items ? <Loading label="Loading notifications" shape="rows" />
      : !items.length ? <p>Nothing yet. Replies to your comments and news about your posts appear here.</p>
      : next && next !== before && <button className="text-action" onClick={() => setBefore(next)}>Load older notifications</button>}
  </section>;
}
