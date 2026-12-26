import { useEffect } from 'react';
import { useSelector } from 'react-redux';

export function useReadership(post) {
  const owner = useSelector(state => state.user.currentUser?.isAdmin);
  useEffect(() => {
    if (!post?.measureReads || owner || navigator.globalPrivacyControl || navigator.doNotTrack === '1' || !crypto.randomUUID) return;
    const visit = crypto.randomUUID();
    const send = (event,target) => fetch('/api/post/visit', {
      method:'POST', keepalive:true, credentials:'omit', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({event,visit,postId:post._id,target}),
    }).then(response => response.ok).catch(() => false);
    const recorded = send('view');
    let visibleMs = 0;
    let started = document.hidden ? null : performance.now();
    let engaged = false;
    const body = document.querySelector('.reader-page .post-content');
    function sample() {
      const now = performance.now();
      if (started !== null) visibleMs += now - started;
      started = document.hidden ? null : now;
      const bounds = body?.getBoundingClientRect();
      if (!engaged && !document.hidden && visibleMs >= 30000 && bounds && innerHeight >= bounds.top + bounds.height / 2) {
        engaged = true;
        recorded.then(ok => ok && send('engaged'));
      }
    }
    function click(event) {
      const link = event.target.closest?.('[data-related-id] a');
      if (link) recorded.then(ok => ok && send('next',link.closest('[data-related-id]').dataset.relatedId));
    }
    const timer = setInterval(sample,1000);
    document.addEventListener('visibilitychange', sample);
    document.addEventListener('click',click,true);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange',sample);
      document.removeEventListener('click',click,true);
    };
  }, [post,owner]);
}
