import T from 'prop-types';
import { Button } from './ui/button';
import { reviewShape } from '@/lib/articleShape';
import { reviewKindName, reviewKinds } from '../../../shared/review.js';

const number = value => value === '' ? null : Number(value);
const lines = value => (value || []).join('\n');

export default function ReviewFields({ value, onChange }) {
  const review = value || {};
  const parts = review.parts || [];
  const set = (key,next) => onChange({ ...review, kind:review.kind || 'game', [key]:next });
  const setPart = (index,change) => set('parts',parts.map((part,at) => at === index ? {...part,...change} : part));
  return <fieldset className="review-fields">
    <legend>Review details</legend>
    <div className="field-pair">
      <label>What it is<select name="reviewKind" value={review.kind || 'game'} onChange={event => set('kind',event.target.value)}>
        {reviewKinds.map(kind => <option key={kind} value={kind}>{reviewKindName(kind)}</option>)}</select></label>
      <label>Score out of 10<input name="reviewScore" type="number" inputMode="decimal" min={0} max={10} step={0.1}
        value={review.score ?? ''} onChange={event => set('score',number(event.target.value))}/></label>
    </div>
    <label>Verdict in a few words<input name="reviewVerdict" maxLength={80} placeholder="Great, with patience"
      value={review.verdict || ''} onChange={event => set('verdict',event.target.value)}/></label>
    <div className="field-pair">
      <label>Good points, one per line<textarea name="reviewGood" rows={4} value={lines(review.good)} onChange={event => set('good',event.target.value.split('\n'))}/></label>
      <label>Not so good, one per line<textarea name="reviewBad" rows={4} value={lines(review.bad)} onChange={event => set('bad',event.target.value.split('\n'))}/></label>
    </div>
    <fieldset className="review-breakdown"><legend>Score breakdown (optional)</legend>
      {parts.map((part,index) => <div className="breakdown-row" key={index}>
        <input aria-label={'Name of row '+(index+1)} maxLength={40} required placeholder="Sound" value={part.name || ''} onChange={event => setPart(index,{name:event.target.value})}/>
        <input aria-label={'Score of row '+(index+1)} type="number" inputMode="decimal" min={0} max={10} step={0.1} required value={part.score ?? ''} onChange={event => setPart(index,{score:number(event.target.value)})}/>
        <button type="button" className="text-action" aria-label={'Remove row '+(index+1)} onClick={() => set('parts',parts.filter((_,at) => at !== index))}>Remove</button>
      </div>)}
      {parts.length < 8 && <Button type="button" variant="outline" onClick={() => set('parts',[...parts,{name:'',score:null}])}>Add a row</Button>}
    </fieldset>
    <div className="field-pair">
      <label>Platforms<input name="reviewPlatforms" maxLength={100} placeholder="PC, PS5" value={review.platforms || ''} onChange={event => set('platforms',event.target.value)}/></label>
      <label>Tested on<input name="reviewTestedOn" maxLength={100} value={review.testedOn || ''} onChange={event => set('testedOn',event.target.value)}/></label>
    </div>
    <label>Where the copy came from<input name="reviewCopy" maxLength={100} placeholder="Bought by us" value={review.copy || ''} onChange={event => set('copy',event.target.value)}/></label>
  </fieldset>;
}

ReviewFields.propTypes = { value:reviewShape, onChange:T.func.isRequired };
