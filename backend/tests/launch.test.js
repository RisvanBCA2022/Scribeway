import test from 'node:test';
import assert from 'node:assert/strict';
import Comment from '../models/commentModel.js';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { Report, reportComment } from '../controllers/commentReports.js';
import { findCards } from '../controllers/discovery.js';
import { saveInterests } from '../controllers/interests.js';
import { findSubject } from '../controllers/subjects.js';
import { formerHost, publicationOrigin } from '../utils/publication.js';
import { Site, policyText, publicSite, savePolicies, saveSite } from '../utils/site.js';
import { cleanInterests } from '../../shared/interests.js';
import { cleanPolicy, policyBlocks, policyDrafts, policyLink } from '../../shared/policies.js';
import { siteDefaults } from '../../shared/site.js';
import { subjectSlug } from '../../shared/subjects.js';

const user = { id:'111111111111111111111111' }, other = '222222222222222222222222', post = '333333333333333333333333';
const reply = () => ({ set() { return this; }, status(code) { this.code = code; return this; }, json(value) { this.value = value; } });
const run = async (handler, req) => { const res = reply(); let error; await handler(req, res, reason => { error = reason; }); if (error) throw error; return res; };

test('a site can move to its own address', t => {
  const saved = { ...process.env };
  t.after(() => { process.env = saved; });
  process.env.RENDER_EXTERNAL_URL = 'https://old.example.test';
  delete process.env.SITE_URL;
  assert.deepEqual([publicationOrigin(), formerHost()], ['https://old.example.test', null]);
  process.env.SITE_URL = ' https://www.new.test/ ';
  assert.deepEqual([publicationOrigin(), formerHost()], ['https://www.new.test', 'old.example.test']);
  process.env.SITE_URL = 'new.test';
  assert.equal(publicationOrigin(), 'https://old.example.test');
  assert.equal(formerHost(), null);
});

test('policy pages need finished text and stay out of the settings every page carries', async t => {
  for (const key of ['privacy','terms']) {
    const draft = policyDrafts[key]({ name:'Tide', contactEmail:'' });
    assert.throws(() => cleanPolicy(draft), /Replace \[START DATE\]/);
    const done = cleanPolicy(draft.replace(/\[[A-Z ]+\]/g, 'x'));
    assert.ok(policyBlocks(done).filter(block => block.heading).length >= 8);
  }
  assert.deepEqual(policyBlocks('Hi\n\n## One\nText\nmore\n\nEnd'), [{ text:'Hi' }, { heading:'One' }, { text:'Text\nmore' }, { text:'End' }]);
  for (const value of [undefined, 5, 'x'.repeat(20001)]) assert.throws(() => cleanPolicy(value));
  let record = { ownerEmail:'boss@example.test' };
  t.mock.method(Site, 'findOneAndUpdate', (_, { $set }) => {
    record = { ...record, ...Object.fromEntries(Object.entries($set).filter(([key]) => !key.includes('.'))),
      policies:{ ...record.policies, ...Object.fromEntries(Object.entries($set).filter(([key]) => key.includes('.')).map(([key, value]) => [key.split('.')[1], value])) } };
    return { lean:async () => record };
  });
  await savePolicies({ privacy:'We keep little.', terms:'' });
  await saveSite({ ...siteDefaults, termsUrl:'https://terms.test' });
  assert.deepEqual([publicSite().privacyPage, publicSite().termsPage, policyText('privacy')], [true, false, 'We keep little.']);
  assert.ok(!JSON.stringify(publicSite()).includes('We keep little.'));
  assert.deepEqual([policyLink(publicSite(), 'privacy'), policyLink(publicSite(), 'terms'), policyLink({}, 'terms')], [{ to:'/privacy' }, { href:'https://terms.test' }, null]);
});

test('readers report other people\'s public comments once', async t => {
  let comment = { _id:other, postId:post, userId:other }, live = true;
  const writes = [];
  t.mock.method(Comment, 'findOne', () => ({ select:() => ({ lean:async () => comment }) }));
  t.mock.method(Post, 'exists', async () => live);
  t.mock.method(Report, 'updateOne', async (filter, update, options) => { writes.push([filter, update.$set.reason, options]); });
  const send = body => run(reportComment, { user, params:{ commentId:other }, body });
  assert.equal((await send({ reason:'spam' })).code, 201);
  assert.deepEqual(writes, [[{ comment:other, reporter:user.id }, 'spam', { upsert:true }]]);
  for (const body of [undefined, {}, { reason:'toString' }, { reason:'spam', details:'x'.repeat(301) }]) await assert.rejects(send(body), { statusCode:400 });
  comment = { ...comment, userId:user.id };
  await assert.rejects(send({ reason:'spam' }), { statusCode:400 });
  comment = { ...comment, userId:other }; live = false;
  await assert.rejects(send({ reason:'spam' }), { statusCode:404 });
  assert.equal(writes.length, 1);
});

test('interests keep usable choices and find stories matching any of them', async t => {
  assert.deepEqual(cleanInterests({ topics:['food','food',' x','a,b',5,''], formats:['review','nope'] }), { topics:['food'], formats:['review'] });
  assert.deepEqual(cleanInterests(null), { topics:[], formats:[] });
  let write, pipeline;
  t.mock.method(User, 'updateOne', async (filter, update) => { write = [filter, update]; return { matchedCount:1 }; });
  await run(saveInterests, { user, body:{ topics:['food'], formats:[], userId:other } });
  assert.deepEqual(write, [{ _id:user.id }, { $set:{ interests:{ topics:['food'], formats:[] } } }]);
  await assert.rejects(run(saveInterests, { user, body:{ topics:'food' } }), { statusCode:400 });
  t.mock.method(User, 'find', () => ({ select:() => ({ lean:async () => [] }) }));
  t.mock.method(Post, 'aggregate', async stages => { pipeline = stages; return []; });
  await findCards({ topics:'food,development', formats:'article' });
  const { $or:visible, $and } = pipeline[0].$match;
  assert.ok(visible.some(rule => rule.status === 'published'), 'drafts stay out');
  assert.deepEqual($and[0].$or[1], { format:{ $in:[null,'article'] } });
  assert.ok($and[0].$or[0].category.$in.includes('nodejs'));
  for (const query of [{ topics:'' }, { formats:'nope' }, { topics:['a'] }]) await assert.rejects(findCards(query), { statusCode:400 });
});

test('subjects share one address across spellings and use the newest score', async t => {
  assert.deepEqual(['The Witcher 3: Wild Hunt','Pokémon','C++','C#','Marvel’s Hero','  ','原神'].map(subjectSlug),
    ['the-witcher-3-wild-hunt','pokemon','c-plus-plus','c-sharp','marvels-hero','','原神']);
  t.mock.method(User, 'find', () => ({ select:() => ({ lean:async () => [] }) }));
  let posts = [{ _id:'1', title:'Guide', subject:'Hollow Tide', snippet:'' }, { _id:'2', title:'Review', subject:'hollow tide!', score:8, reviewKind:'game', verdict:'Good', snippet:'' }];
  t.mock.method(Post, 'aggregate', async stages => {
    if (stages[1].$group) return [{ _id:'Hollow Tide', count:1 }, { _id:'hollow tide!', count:1 }, { _id:'!!', count:1 }];
    assert.deepEqual(stages[0].$match.subject, { $in:['Hollow Tide','hollow tide!'] });
    return posts;
  });
  const subject = await findSubject('Hollow-Tide');
  assert.deepEqual([subject.name, subject.slug, subject.score, subject.kind, subject.posts.length], ['Hollow Tide','hollow-tide',8,'game',2]);
  assert.equal('reviewKind' in subject.posts[1], false);
  assert.equal(await findSubject('missing'), null);
  assert.equal(await findSubject('!!'), null);
  posts = [];
  assert.equal(await findSubject('hollow-tide'), null);
});
