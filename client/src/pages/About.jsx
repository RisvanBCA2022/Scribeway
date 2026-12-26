import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useSite } from '@/lib/site';
import { canonicalBase, usePageHead } from '@/lib/usePageHead';

export default function About() {
  const site = useSite();
  usePageHead(JSON.stringify({ title:'About', type:'website', url:new URL('/about', canonicalBase).href, description:site.about.replace(/\s+/g, ' ').slice(0, 157) }));
  const role = useSelector(state => state.user.currentUser?.role);
  return <main id="main-content" tabIndex={-1} className="publication-about">
    <h1>About {site.name}</h1>
    <p className="whitespace-pre-line">{site.about}</p>
    {site.contactEmail && <><h2>Contact the publisher</h2><p>For private reports, rights concerns or account assistance, <a className="text-action" href={'mailto:'+site.contactEmail}>email the publisher</a>. Include the article link when reporting content.</p></>}
    {(!role || role === 'user') && <><h2>Write for {site.name}</h2>
      <p>{role ? <><Link className="text-action" to="/dashboard?tab=write">Send a request to the owner</Link> and say what you would like to write about.</>
        : <><Link className="text-action" to="/sign-up">Create an account</Link> or <Link className="text-action" to="/sign-in">sign in</Link>, then open Write for us in your dashboard.</>}</p></>}
    <h2>Report a comment</h2><p>Sign in and choose Report under the comment. Only the owner sees who sent it.</p>
    <h2>Corrections</h2><p>Leave a comment on the article with the step, version, or detail that needs a second look.</p>
    <h2>Accounts and readership</h2><p>You can read without an account. Signing in lets you comment and react. Your public comments display your username.</p>
    <p>When readership measurement is enabled, we count article opens, engaged reads, and related-story clicks. A random identifier groups events for one visit. It is not stored in a cookie. Visit records expire after about 31 days. The reader skips measurement when your browser requests Global Privacy Control or Do Not Track.</p>
    <p><a className="text-action" href="/feed.xml">Follow new articles via RSS</a></p>
  </main>;
}
