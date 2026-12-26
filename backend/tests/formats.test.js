import test from 'node:test';
import assert from 'node:assert/strict';
import { Activity } from '../controllers/activity.js';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { createpost, updatepost } from '../controllers/postController.js';
import { availableSections, listCards } from '../controllers/discovery.js';
import { articleFormat, formatName, formatPlural, formats } from '../../shared/formats.js';

const user = { id:'111111111111111111111111', role:'creator', canPublish:true };
const params = { userId:user.id, postId:'222222222222222222222222' };
const body = { title:'A story', content:'<p>Body</p>' };
const fail = error => { throw error; };
const reply = () => ({ status() { return this; }, json(value) { this.value = value; } });

test('unknown formats fall back to article for display', () => {
  assert.deepEqual(formats,['news','review','guide','list','tutorial','essay','article']);
  for (const value of [undefined,null,'','recipe','constructor']) assert.equal(articleFormat(value),'article');
  assert.equal(formatName('review'),'Review');
  assert.equal(formatPlural(undefined),'Articles');
});

test('new posts accept listed formats only and may leave the format unset', async t => {
  t.mock.method(Activity,'create',async()=>{});
  t.mock.method(Post.prototype,'save',async function() { await this.validate(); return this; });
  const create = async values => {
    const response = reply();
    await createpost({user,body:{...body,...values}},response,fail);
    return response.value;
  };
  for (const format of ['recipe','','Review',null,['review']])
    await assert.rejects(create({format}),{statusCode:400});
  assert.equal((await create({format:'review'})).format,'review');
  assert.equal((await create({})).format,undefined);
});

test('private copies and published history keep the format', async t => {
  t.mock.method(Activity,'create',async()=>{});
  let changes;
  t.mock.method(Post,'findOneAndUpdate',(query,update)=>{
    changes = update.$set;
    return { select:()=>({lean:async()=>({...body})}), toObject:()=>changes };
  });
  const updatedAt = new Date().toISOString();
  await updatepost({params,user,body:{...body,format:'guide',intent:'saveWorkingCopy',updatedAt}},reply(),fail);
  assert.equal(changes.workingCopy.format,'guide');
  t.mock.method(Post,'findOne',()=>({ select:()=>({lean:async()=>({...body,format:'essay',status:'published',publishedAt:new Date(),updatedAt})}) }));
  await updatepost({params,user,body:{...body,format:'review',status:'published',updatedAt}},reply(),fail);
  assert.equal(changes.format,'review');
  assert.equal(changes.previousRevision.format,'essay');
});

test('story cards filter by format on every page and treat missing formats as articles', async t => {
  let pipeline;
  t.mock.method(Post,'aggregate',async stages=>{ pipeline = stages; return []; });
  t.mock.method(User,'find',()=>({select:()=>({lean:async()=>[]})}));
  const list = query => listCards({query},reply(),fail);
  // Dated and legacy streams both have to carry the filter.
  const filters = () => [pipeline[0].$match, pipeline.find(stage=>stage.$unionWith).$unionWith.pipeline[0].$match].map(match=>match.format);
  await list({format:'review',after:'1700000000000-222222222222222222222222'});
  assert.deepEqual(filters(),['review','review']);
  await list({format:'article',category:'gaming'});
  assert.deepEqual(filters(),[{$in:[null,'article']},{$in:[null,'article']}]);
  assert.deepEqual(pipeline[0].$match.category,{$in:['gaming']});
  assert.equal(pipeline.at(-1).$project.format,1);
  await list({});
  assert.deepEqual(filters(),[undefined,undefined]);
  for (const format of ['recipe',['review','guide'],'']) await assert.rejects(list({format}),{statusCode:400});
});

test('sections list the topics and formats with public posts', async t => {
  t.mock.method(Post,'aggregate',async()=>[{_id:{category:'gaming',format:'guide'}},{_id:{category:'nodejs'}},{_id:{category:'gaming',format:'review'}}]);
  const response = reply();
  await availableSections({},response,fail);
  assert.deepEqual(response.value,{sections:['gaming','development'],formats:['review','guide','article']});
});
