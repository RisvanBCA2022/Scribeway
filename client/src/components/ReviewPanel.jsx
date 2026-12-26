import { Link } from 'react-router-dom';
import { useSite } from '@/lib/site';
import { reviewShape } from '@/lib/articleShape';
import { hasScore } from '../../../shared/review.js';

const facts = [['platforms','Platforms'],['testedOn','Tested on'],['copy','Copy']];

export default function ReviewPanel({ review }) {
  const { scoring } = useSite();
  const points = [['good','Good'],['bad','Not so good']].map(([key,label]) => [label,(review[key] || []).filter(item => item.trim())])
    .filter(([,items]) => items.length);
  const parts = (review.parts || []).filter(part => part.name && typeof part.score === 'number');
  if (!hasScore(review) && !review.verdict && !points.length && !parts.length) return null;
  return <aside className="review-panel" aria-label="Review verdict">
    {(hasScore(review) || review.verdict) && <div className="review-verdict">
      {hasScore(review) && <p className="review-score"><span>{review.score}</span> <small>out of 10</small></p>}
      {review.verdict && <p className="review-line">{review.verdict}</p>}
    </div>}
    {scoring && hasScore(review) && <p className="review-method"><Link to="/how-we-score">How we score</Link></p>}
    {parts.length > 0 && <ul className="review-parts">{parts.map((part,index) => <li key={index}>
      <span id={'review-part-'+index}>{part.name}</span><strong>{part.score}</strong>
      <progress className="meter" max={10} value={part.score} aria-labelledby={'review-part-'+index}/>
    </li>)}</ul>}
    {points.map(([label,items]) => <section key={label}><h2>{label}</h2>
      <ul className="review-points">{items.map((item,index) => <li key={index}>{item}</li>)}</ul></section>)}
  </aside>;
}

// Kept apart from the verdict, so phones can show it after the review.
export function ReviewFacts({ review }) {
  const details = facts.filter(([key]) => review[key]);
  if (!details.length) return null;
  return <dl className="review-facts">{details.map(([key,label]) =>
    <div key={key}><dt>{label}</dt><dd>{review[key]}</dd></div>)}</dl>;
}

ReviewPanel.propTypes = { review:reviewShape.isRequired };
ReviewFacts.propTypes = { review:reviewShape.isRequired };
