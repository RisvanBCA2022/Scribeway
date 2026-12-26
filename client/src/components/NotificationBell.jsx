import T from 'prop-types';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell } from 'lucide-react';

export default function NotificationBell({ userId }) {
  const { pathname, search } = useLocation();
  const [unread, setUnread] = useState(0);
  // Checks on navigation and focus only. A timer would keep a free host awake.
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const response = await fetch('/api/user/notifications/count', { signal:controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted) setUnread(data.unread);
      } catch { /* Keep the last count during a connection problem. */ }
    }
    check();
    window.addEventListener('focus', check);
    window.addEventListener('scribeway:queues', check);
    return () => {
      controller.abort();
      window.removeEventListener('focus', check);
      window.removeEventListener('scribeway:queues', check);
    };
  }, [userId, pathname, search]);
  const label = unread > 99 ? '99+' : String(unread);
  return <Link className="icon-action notice-bell" to="/dashboard?tab=notifications"
    aria-label={unread ? 'Notifications, ' + label + ' unread' : 'Notifications'}
    aria-current={pathname === '/dashboard' && search === '?tab=notifications' ? 'page' : undefined}>
    <Bell size={20} aria-hidden="true" />{unread > 0 && <span className="notice-count" aria-hidden="true">{label}</span>}
  </Link>;
}

NotificationBell.propTypes = { userId:T.string.isRequired };
