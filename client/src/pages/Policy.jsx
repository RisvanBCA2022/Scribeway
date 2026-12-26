import T from 'prop-types';
import { useEffect, useState } from 'react';
import ErrorPage from '@/components/ErrorPage';
import Loading from '@/components/Loading';
import { useSite } from '@/lib/site';
import { canonicalBase, usePageHead } from '@/lib/usePageHead';
import { policyBlocks, policyTitles } from '../../../shared/policies.js';

const seed = document.getElementById('initial-policy');
const boot = seed && JSON.parse(seed.textContent);

export default function Policy({ page }) {
  const site = useSite();
  const [text, setText] = useState(boot?.key === page ? boot.text : null);
  const [failed, setFailed] = useState(false);
  const title = policyTitles[page];
  usePageHead(JSON.stringify({ title, type:'website', url:new URL('/' + page, canonicalBase).href, description:title + ' for ' + site.name + '.' }));
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/site/policies', { signal:controller.signal }).then(response => { if (!response.ok) throw Error(); return response.json(); })
      .then(data => setText(data[page])).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [page]);
  if (text === '') return <ErrorPage />;
  return <main id="main-content" tabIndex={-1} className="publication-about">
    <h1>{title}</h1>
    {text ? policyBlocks(text).map(({ heading, text:body }, index) => heading ? <h2 key={index}>{heading}</h2> : <p key={index} className="whitespace-pre-line">{body}</p>)
      : failed ? <p role="alert">This page could not be loaded. Reload to try again.</p> : <Loading label={'Loading ' + title.toLowerCase()} shape="rows" />}
  </main>;
}
Policy.propTypes = { page:T.oneOf(Object.keys(policyTitles)).isRequired };
