import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { articlePath } from '@/lib/article';
import { unfinishedGuides } from '@/lib/progress';

export default function ContinueGuides() {
  const account = useSelector(state => state.user.currentUser?._id);
  const [guides,setGuides] = useState([]);
  useEffect(() => {
    let active = true;
    unfinishedGuides(account).then(items => { if (active) setGuides(items); })
      .catch(() => { if (active) setGuides([]); });
    return () => { active = false; };
  },[account]);
  if (!guides.length) return null;
  return <section aria-labelledby="continue-heading" className="continue-guides">
    <div className="section-heading"><h2 id="continue-heading">Pick up where you left off</h2></div>
    <ul>{guides.map(guide => <li key={guide._id}>
      <Link to={articlePath(guide.slug)}>{guide.title}</Link>
      <span className="check-progress"><progress className="meter" max={guide.total} value={guide.done} aria-label={'Progress in ' + guide.title}/>
        <span>{guide.done} of {guide.total}</span></span>
    </li>)}</ul>
  </section>;
}
