import T from 'prop-types';

// The number is always written. The ring and its colour only repeat it.
export default function ScoreRing({ score, className = '' }) {
  if (typeof score !== 'number') return null;
  return <p className={'score-ring ' + className} data-band={score >= 8 ? 'high' : score >= 6 ? 'middle' : 'low'} style={{ '--score':score * 10 + '%' }}>
    <strong>{score}</strong><span className="sr-only"> out of 10</span></p>;
}
ScoreRing.propTypes = { score:T.number, className:T.string };
