import T from 'prop-types';

const repeat = (count, draw) => Array.from({ length:count }, (_, index) => draw(index));
const line = (width, key) => <span key={key} className="bone bone-line" style={{ width }} />;
const formats = ['review','guide','essay','tutorial'];
const card = key => <div key={key} className="story-card"><span className="bone bone-cover" data-format={formats[key % 4]} /><div className="story-card-content bone-stack">{line('90%')}{line('60%')}{line('40%')}</div></div>;

// Each drawing follows the page it stands in for, so little moves when the content arrives.
const shapes = {
  home:() => <><div className="tile-grid" data-side="2">{repeat(3, index => <span key={index} className={'bone bone-tile' + (index ? '' : ' lead-tile')} data-format={formats[index]} />)}</div>
    <div className="bone-rows">{repeat(6, index => <div key={index}>{line(['70%','55%','80%'][index % 3])}</div>)}</div></>,
  cards:count => <div className="results-grid">{repeat(count, card)}</div>,
  article:() => <><div className="bone bone-lead"><div className="reader-lead-copy bone-stack">{line('30%')}<span className="bone-title" /><span className="bone-title" style={{ width:'45%' }} />{line('50%')}</div></div>
    <span className="bone reader-cover article-cover" /><div className="reading-column bone-stack">{repeat(6, index => line(index % 3 === 2 ? '65%' : '100%', index))}</div></>,
  rows:count => <div className="bone-rows">{repeat(count, index => <div key={index}>{line(['70%','55%','80%'][index % 3])}{line('25%')}</div>)}</div>,
  blocks:() => <span className="block-loader">{formats.map(format => <span key={format} data-format={format} />)}</span>,
};

// Screen readers hear the label at once. The drawing appears only if the wait is noticeable.
export default function Loading({ label = 'Loading', shape = 'blocks', count = 4 }) {
  return <div className="loading" data-shape={shape} role="status"><span className="sr-only">{label}</span>
    <div className="loading-shape" aria-hidden="true">{shapes[shape](count)}</div></div>;
}
Loading.propTypes = { label:T.string, shape:T.oneOf(Object.keys(shapes)), count:T.number };
