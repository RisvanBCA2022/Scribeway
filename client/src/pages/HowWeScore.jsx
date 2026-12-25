import ErrorPage from '@/components/ErrorPage';
import { useSite } from '@/lib/site';
import { canonicalBase, usePageHead } from '@/lib/usePageHead';
import { scoringPage } from '../../../shared/site.js';

export default function HowWeScore() {
  const site = useSite();
  const page = scoringPage(site);
  const url = page && new URL(page.path, canonicalBase).href;
  usePageHead(page && JSON.stringify({ title:page.title, description:page.description, type:'website', url,
    schema:{ '@context':'https://schema.org', '@type':'WebPage', name:page.title, url } }));
  if (!page) return <ErrorPage />;
  return <main id="main-content" tabIndex={-1} className="publication-about">
    <h1>{page.title}</h1>
    <p className="whitespace-pre-line">{site.scoring}</p>
  </main>;
}
