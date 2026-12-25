import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../models/userModel.js';
import { Activity } from '../controllers/activity.js';
import { askToWrite, declineRequest, withdrawRequest } from '../controllers/writeRequests.js';
import { sessionUser } from '../utils/session.js';
import { ownerEmail } from '../utils/site.js';
import { cleanSite, scoringPage, siteDefaults } from '../../shared/site.js';

const day = 86400000;
const user = { id:'111111111111111111111111', role:'user', email:'r@example.test' };
const reply = () => ({ status() { return this; }, json(value) { this.value = value; } });
const fail = error => { throw error; };

test('an account sees the state of its own request, and can ask again after the pause', () => {
  const state = writeRequest => sessionUser({ writeRequest }).writeRequest;
  assert.equal(state(undefined), undefined);
  assert.equal(state({ message:'Hi', askedAt:new Date() }).state, 'waiting');
  const declined = state({ message:'Hi', askedAt:new Date(), declinedAt:new Date(Date.now() - 29*day) });
  assert.equal(declined.state, 'declined');
  assert.ok(declined.retryAt > new Date());
  assert.equal(state({ message:'Hi', askedAt:new Date(1), declinedAt:new Date(Date.now() - 31*day) }), undefined);
  assert.equal(sessionUser({ creatorApproved:true, writeRequest:{ askedAt:new Date() } }).writeRequest, undefined);
});

test('requests are checked, limited to readers and cannot skip the pause', async t => {
  let filter, found = { id:user.id, writeRequest:{ message:'Hi', askedAt:new Date() } };
  t.mock.method(User, 'findOneAndUpdate', async value => { filter = value; return found; });
  t.mock.method(Activity, 'create', async () => {});
  const ask = (body, actor = user) => { const res = reply(); return askToWrite({ user:actor, body }, res, fail).then(() => res.value); };
  for (const message of ['', '  ', 5, undefined, 'x'.repeat(501)]) await assert.rejects(ask({ message }), { statusCode:400 });
  for (const role of ['creator', 'admin']) await assert.rejects(ask({ message:'Hi' }, { ...user, role }), { statusCode:409 });
  await assert.rejects(ask({ message:'Hi' }, { ...user, email:ownerEmail() }), { statusCode:409 });
  assert.equal((await ask({ message:' Hi ' })).writeRequest.state, 'waiting');
  assert.equal(filter._id, user.id);
  assert.ok(Date.now() - filter.$or[1]['writeRequest.declinedAt'].$lte >= 30*day);
  found = null;
  await assert.rejects(ask({ message:'Hi' }), { statusCode:409 });
  await assert.rejects(withdrawRequest({ user }, reply(), fail), { statusCode:409 });
  assert.deepEqual(filter['writeRequest.declinedAt'], { $exists:false });
  await assert.rejects(declineRequest({ user, params:{ userId:user.id } }, reply(), fail), { statusCode:409 });
});

test('the scoring page exists only when the owner has written it', () => {
  assert.equal(scoringPage(siteDefaults), null);
  const site = cleanSite({ ...siteDefaults, scoring:'  Ten is rare.\n\nFive is average.  ' });
  assert.equal(site.scoring, 'Ten is rare.\n\nFive is average.');
  assert.deepEqual([scoringPage(site).path, scoringPage(site).description], ['/how-we-score', 'Ten is rare. Five is average.']);
  assert.ok(scoringPage({ ...site, scoring:'word '.repeat(200) }).description.length <= 160);
  for (const scoring of [5, 'x'.repeat(3001)]) assert.throws(() => cleanSite({ ...siteDefaults, scoring }));
  // A settings page opened before this field existed must not erase the text.
  const { scoring, ...older } = siteDefaults;
  assert.equal(scoring, '');
  assert.equal('scoring' in cleanSite(older), false);
});
