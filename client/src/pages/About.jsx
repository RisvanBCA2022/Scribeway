import { useSite } from '@/lib/site';

export default function About() {
  const site = useSite();
  return <main id="main-content" tabIndex={-1} className="publication-about">
    <h1>About {site.name}</h1>
    <p className="whitespace-pre-line">{site.about}</p>
    {site.contactEmail && <><h2>Contact the publisher</h2><p>For contributor access, private reports, rights concerns or account assistance, <a className="text-action" href={'mailto:'+site.contactEmail}>email the publisher</a>. Include the article link when reporting content.</p></>}
    <h2>Corrections</h2><p>Leave a comment on the article with the step, version, or detail that needs a second look.</p>
    <h2>Accounts and readership</h2><p>You can read without an account. Signing in lets you comment and react. Your public comments display your username.</p>
    <p>When readership measurement is enabled, we count article opens, engaged reads, and related-story clicks. A random identifier groups events for one visit. It is not stored in a cookie. Visit records expire after about 31 days. The reader skips measurement when your browser requests Global Privacy Control or Do Not Track.</p>
    <p><a className="text-action" href="/feed.xml">Follow new articles via RSS</a></p>
  </main>;
}
