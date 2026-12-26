import T from 'prop-types';
import { listOrders } from '../../../shared/lists.js';
import { Button } from './ui/button';

export default function ListFields({ order, empty, onOrder, onAdd }) {
  return <fieldset className="review-fields"><legend>List</legend>
    <fieldset className="choice-group"><legend>Order</legend><div className="choice-row">{Object.entries(listOrders).map(([key, label]) => <label className="choice" key={key}>
      <input type="radio" name="list-order" value={key} checked={(order || 'up') === key} onChange={() => onOrder(key)} /><span>{label}</span></label>)}</div></fieldset>
    <p>Each <strong>Heading 2</strong> in the article body starts an entry, and the numbers are added for you. Put a picture straight under the heading to make it the entry’s cover, then write your reasons.</p>
    <p><small>Use a game’s name exactly as you write it in Subject, and its score and page appear by themselves. A heading that ends with a colon, such as “Also worth a look:”, is not numbered.</small></p>
    <div className="flex flex-wrap gap-3"><Button type="button" variant="outline" onClick={() => onAdd(1)}>Add an entry</Button>
      {empty && <Button type="button" variant="outline" onClick={() => onAdd(10)}>Start a top 10</Button>}</div>
  </fieldset>;
}
ListFields.propTypes = { order:T.string, empty:T.bool, onOrder:T.func.isRequired, onAdd:T.func.isRequired };
