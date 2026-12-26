import T from 'prop-types';
import { useEffect, useState } from 'react';
import { hasInterests, useInterests } from '@/lib/interests';
import Loading from './Loading';
import PostCard from './PostCard';

export default function ForYou({ shown }) {
  const { interests } = useInterests();
  const [stories, setStories] = useState(null);
  const chosen = hasInterests(interests);
  const query = new URLSearchParams({ ...(interests.topics.length && { topics:interests.topics.join(',') }), ...(interests.formats.length && { formats:interests.formats.join(',') }) }).toString();
  useEffect(() => {
    if (!chosen) return;
    const controller = new AbortController();
    // The lead stories may match too, so ask for enough to replace them.
    fetch('/api/post/cards?limit=6&' + query, { signal:controller.signal }).then(response => { if (!response.ok) throw Error(); return response.json(); })
      .then(({ posts }) => setStories(posts)).catch(() => { if (!controller.signal.aborted) setStories([]); });
    return () => controller.abort();
  }, [chosen, query]);
  if (!chosen) return null;
  const picked = stories?.filter(story => !shown.includes(story._id)).slice(0, 3);
  return <section className="for-you" aria-labelledby="for-you-title">
    <div className="section-heading"><h2 id="for-you-title">For you</h2></div>
    {picked && !picked.length ? <p>{stories.length ? 'The newest posts you may like are already at the top of this page.' : 'Nothing here yet for your interests. Try adding another one.'}</p>
      : picked ? <div className="results-grid">{picked.map(post => <PostCard key={post._id} post={post} />)}</div> : <Loading label="Loading stories for you" shape="cards" count={3} />}
  </section>;
}
ForYou.propTypes = { shown:T.arrayOf(T.string).isRequired };
