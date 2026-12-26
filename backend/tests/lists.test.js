import test from 'node:test';
import assert from 'node:assert/strict';
import Post from '../models/postModel.js';
import { Activity } from '../controllers/activity.js';
import { createpost } from '../controllers/postController.js';
import { listMatches, publicMenu } from '../controllers/subjects.js';
import { articleSchema } from '../../shared/articleMetadata.js';
import { listEntries, newEntry } from '../../shared/lists.js';

const content = '<p>Intro</p><h2>Tom &amp; <em>Jerry</em></h2><p>a</p><h3>Detail</h3><h2 class="box-spoiler">Hidden</h2><h2>Storm Lamp</h2><h2> </h2><h2>Also good:</h2><h2>Tide</h2>';

test('large headings become numbered entries', () => {
  assert.deepEqual(listEntries(content, 'up'), [{ name:'Tom & Jerry', number:1 }, { name:'Storm Lamp', number:2 }, { name:'Tide', number:3 }]);
  assert.deepEqual(listEntries(content, 'down').map(entry => entry.number), [3, 2, 1]);
  assert.deepEqual(listEntries(content, 'none').map(entry => entry.number), [null, null, null]);
  assert.deepEqual(listEntries(undefined), []);
  const [, list] = articleSchema({ format:'list', title:'Top', content, listOrder:'down' }, 'https://a.test/x', 'ann', 'Tide');
  assert.deepEqual([list['@type'], list.numberOfItems, list.itemListElement[0]], ['ItemList', 3, { '@type':'ListItem', position:3, name:'Tom & Jerry' }]);
  assert.equal(articleSchema({ format:'list', title:'Top', content:'<p>x</p>' }, 'https://a.test/x', 'ann', 'Tide')['@type'], 'BlogPosting');
});

test('entries find their public subject and newest score', async t => {
  t.mock.method(Post, 'aggregate', async stages => {
    assert.ok(JSON.stringify(stages[0].$match).includes('published'));
    return [{ subject:'storm lamp', score:6 }, { subject:'Storm Lamp!', score:9 }, { subject:'Storm Lamp', score:null }, { subject:'tide' }, { subject:'Other', score:3 }];
  });
  assert.deepEqual(await listMatches({ content }), { 'storm-lamp':{ score:9 }, tide:{} });
  assert.deepEqual(await listMatches({ content:'<p>none</p>' }), {});
});

test('the Lists menu names the lists themselves', async t => {
  let call = 0;
  t.mock.method(Post, 'aggregate', async () => call++ ? [{ _id:'1', title:'Top 10', slug:'top-10' }] : [{ _id:{ format:'list', category:'gaming', subject:'Tide' }, count:1, date:new Date() }]);
  assert.deepEqual((await publicMenu()).menus.list, [{ slug:'top-10', name:'Top 10', post:true }]);
});

test('an unfinished entry stays private and only lists keep an order', async t => {
  t.mock.method(Post.prototype, 'save', async function() { return this; });
  t.mock.method(Activity, 'create', async () => {});
  const user = { id:'111111111111111111111111', role:'admin', isAdmin:true, canPublish:true };
  const send = body => new Promise((resolve, reject) => createpost({ user, body:{ title:'x', content:'<h2>' + newEntry + '</h2>', format:'list', ...body } }, { status() { return this; }, json:resolve }, reject));
  assert.equal((await send({ listOrder:'down' })).listOrder, 'down');
  await assert.rejects(send({ status:'published' }), { statusCode:400 });
  assert.equal((await send({ status:'published', content:'<h2>Tide</h2>' })).status, 'published');
  assert.equal((await send({ format:'guide', listOrder:'down' })).listOrder, null);
  for (const listOrder of ['toString', 5, 'sideways']) await assert.rejects(send({ listOrder }), { statusCode:400 });
});
