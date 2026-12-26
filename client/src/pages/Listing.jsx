import T from 'prop-types';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import AuthorProfile from '@/components/AuthorProfile';
import StoryList from '@/components/StoryList';
import { useSite } from '@/lib/site';
import { listingDetails, listingSchema } from '@/lib/listings';
import { canonicalBase, usePageHead } from '@/lib/usePageHead';

const seed = document.getElementById('initial-listing');
let bootListing = seed && JSON.parse(seed.textContent);

function ListingPage({ kind, value, after }) {
  const site = useSite();
  const [initial] = useState(() => bootListing && bootListing.kind === kind && bootListing.value === value && bootListing.after === after ? bootListing : null);
  const [author, setAuthor] = useState(initial?.author);
  useEffect(() => { bootListing = null; }, []);

  const profile = author || { username:value };
  const details = listingDetails(kind, value, profile, site.name);
  const url = new URL(details.path + (after ? '?after=' + after : ''), canonicalBase).href;
  usePageHead(JSON.stringify({ title:details.title, url, description:details.description,
    type:kind === 'author' ? 'profile' : 'website', schema:listingSchema(kind, details, url, profile) }));

  const query = new URLSearchParams({ [{ format:'format', topic:'category', author:'username' }[kind]]:value }).toString();
  const filters = kind === 'author' ? author && 'author=' + author._id : query;
  return <main id="main-content" tabIndex={-1} className="utility-page">
    {kind === 'author' ? <AuthorProfile author={profile} heading="h1" /> :
      <header className="listing-lead" data-format={kind === 'format' ? value : undefined}><h1>{details.title}</h1><p>{details.description}</p></header>}
    <p className="listing-links">
      {after && <Link className="text-action" to={details.path}>Start from the newest</Link>}
      {filters && <Link className="text-action" to={'/search?' + filters}>Search and filter</Link>}
    </p>
    <StoryList query={query} start={after || null} initial={initial?.posts} onAuthor={setAuthor} empty="No stories here yet." />
  </main>;
}

export default function Listing({ kind, format }) {
  const params = useParams();
  const [search] = useSearchParams();
  const value = format || params[kind];
  const after = search.get('after') || '';
  return <ListingPage key={kind + '/' + value + '?' + after} kind={kind} value={value} after={after} />;
}

ListingPage.propTypes = { kind:T.oneOf(['format','topic','author']).isRequired, value:T.string.isRequired, after:T.string.isRequired };
Listing.propTypes = { kind:T.oneOf(['format','topic','author']).isRequired, format:T.string };
