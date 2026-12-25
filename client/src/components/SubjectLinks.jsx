import T from 'prop-types';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatPlural } from '@/lib/formats';

// Points from a review to the guides about the same game, and the other way.
export default function SubjectLinks({ subject, slug }) {
  const [stories,setStories] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/post/cards?' + new URLSearchParams({subject,limit:'10'}),{signal:controller.signal})
      .then(response => response.ok ? response.json() : { posts:[] })
      .then(({posts}) => setStories(posts.filter(post => post.slug !== slug)))
      .catch(() => { /* The article is complete without these links. */ });
    return () => controller.abort();
  },[subject,slug]);
  if (!stories.length) return null;
  const formats = new Set(stories.map(story => story.format));
  const format = formats.size === 1 ? stories[0].format || 'article' : null;
  return <aside className="subject-links" data-format={format || 'guide'}>
    <div><h2>More on {subject}</h2><p>{stories.slice(0,3).map(story => story.title).join(' · ')}</p></div>
    <Link className="subject-action" to={'/search?' + new URLSearchParams({subject,...(format && {format})})}>
      {format ? 'Open the ' + formatPlural(format).toLowerCase() : 'See all posts'}</Link>
  </aside>;
}

SubjectLinks.propTypes = { subject:T.string.isRequired, slug:T.string.isRequired };
