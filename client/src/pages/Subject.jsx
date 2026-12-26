import T from 'prop-types';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import Loading from '@/components/Loading';
import PostCard from '@/components/PostCard';
import ErrorPage from '@/components/ErrorPage';
import { articleFormat, formatName, formatPlural, formats } from '@/lib/formats';
import { useSite } from '@/lib/site';
import { canonicalBase, usePageHead } from '@/lib/usePageHead';
import { reviewKindType } from '../../../shared/review.js';
import { subjectDetails, subjectSchema } from '../../../shared/subjects.js';

const seed = document.getElementById('initial-subject');
let boot = seed && JSON.parse(seed.textContent);

function SubjectPage({ slug }) {
  const site = useSite();
  const [subject, setSubject] = useState(() => boot?.slug === slug ? boot : null);
  const [state, setState] = useState('');
  const [attempt, setAttempt] = useState(0);
  const loaded = Boolean(subject);
  useEffect(() => {
    boot = null;
    if (loaded) return;
    const controller = new AbortController();
    fetch('/api/post/subject/' + encodeURIComponent(slug), { signal:controller.signal }).then(response => {
      if (response.status === 404) { setState('missing'); return null; }
      if (!response.ok) throw Error();
      return response.json();
    }).then(data => { if (data) setSubject(data); }).catch(() => { if (!controller.signal.aborted) setState('error'); });
    return () => controller.abort();
  }, [slug, loaded, attempt]);
  const details = subject && subjectDetails(subject, site.name);
  const url = details && new URL(details.path, canonicalBase).href;
  usePageHead(details && JSON.stringify({ ...details, url, type:'website', image:subject.posts.find(post => /^https:/.test(post.image))?.image,
    schema:subjectSchema(subject, reviewKindType(subject.kind), details, url) }));
  if (state === 'missing') return <ErrorPage />;
  if (!subject) return <main id="main-content" tabIndex={-1} className="utility-page">{state === 'error' ?
    <p role="alert">This page could not be loaded. <button className="text-action" onClick={() => { setState(''); setAttempt(value => value + 1); }}>Try again</button></p>
    : <Loading label="Loading posts" shape="cards" count={3} />}</main>;
  const groups = formats.map(format => [format, subject.posts.filter(post => articleFormat(post.format) === format)]).filter(([, posts]) => posts.length);
  return <main id="main-content" tabIndex={-1} className="utility-page">
    <header className="listing-lead subject-lead" data-format={subject.score === undefined ? undefined : 'review'}>
      <div><h1>{subject.name}</h1><p>{groups.map(([format, posts]) => posts.length + ' ' + (posts.length === 1 ? formatName(format) : formatPlural(format)).toLowerCase()).join(', ')}</p></div>
      {subject.score !== undefined && <p className="subject-score"><strong>{subject.score}<span className="sr-only"> out of 10</span></strong>{subject.verdict && <span>{subject.verdict}</span>}</p>}
    </header>
    {/* A few posts fit in one row of cards. Headings help once there are more. */}
    {subject.posts.length <= 6 ? <div className="results-grid subject-group">{groups.flatMap(([, posts]) => posts).map(post => <PostCard key={post._id} post={post} heading="h2" />)}</div>
      : groups.map(([format, posts]) => <section key={format} className="subject-group" aria-labelledby={'subject-' + format}>
      <h2 id={'subject-' + format}>{posts.length === 1 ? formatName(format) : formatPlural(format)}</h2>
      <div className="results-grid">{posts.map(post => <PostCard key={post._id} post={post} />)}</div>
    </section>)}
  </main>;
}
SubjectPage.propTypes = { slug:T.string.isRequired };

export default function Subject() {
  const { subject } = useParams();
  return <SubjectPage key={subject} slug={subject} />;
}
