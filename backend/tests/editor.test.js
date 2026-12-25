import { Activity } from '../controllers/activity.js';
import { articleMetadata } from '../../shared/articleMetadata.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import Post from '../models/postModel.js';
import { createpost, updatepost, workspacePosts } from '../controllers/postController.js';
import { effectiveStatus, publishedArticles } from '../utils/publication.js';

const user = { id:'111111111111111111111111', role:'creator', canPublish:true };
const params = { userId:user.id, postId:'222222222222222222222222' };
const body = { title:'A story', content:'<p>Body</p>', featured:true };
const response = { status() { return this; }, json(value) { this.value = value; } };
const fail = error => { throw error; };

test('a scheduled release becomes public at the deadline without a write', () => {
  const scheduled = { status:'scheduled', publishedAt:new Date(1000) };
  assert.equal(effectiveStatus(scheduled,new Date(999)), 'scheduled');
  assert.equal(effectiveStatus(scheduled,new Date(1000)), 'published');
  assert.equal(effectiveStatus({}), 'published');
  assert.equal(effectiveStatus({ ...scheduled, status:'archived' }), 'archived');
  assert.deepEqual(Post.find(publishedArticles).cast().$or, [
    {status:'published'}, {status:{$exists:false}},
    {status:'scheduled', publishedAt:{$type:'date'}, $expr:{$lte:['$publishedAt','$$NOW']}}
  ]);
});

test('new articles validate slugs and deadlines and ignore creator feature flags', async t => {
  t.mock.method(Activity,'create',async()=>{});
  t.mock.method(Post.prototype,'save',async function() { await this.validate(); return this; });
  const create = values => createpost({user,body:{...body,...values}},response,fail);
  for (const publishedAt of [null, 'yesterday', new Date(1).toISOString()])
    await assert.rejects(create({status:'scheduled',publishedAt}), {statusCode:400});
  await assert.rejects(create({customSlug:'bad/path'}), {statusCode:400});
  const publishedAt = new Date(Date.now()+3600000).toISOString();
  await create({customSlug:'new-story',status:'scheduled',publishedAt});
  assert.equal(response.value.slug,'new-story');
  assert.equal(response.value.featured,undefined);
  assert.equal(response.value.publishedAt.toISOString(),publishedAt);
  await create({publishedAt});
  assert.equal(response.value.status,'draft');
  assert.equal(response.value.publishedAt,undefined);
});

test('archive preserves bounded private history and cancellation clears future dates', async t => {
  t.mock.method(Activity,'create',async()=>{});
  const existing = { ...body, _id:params.postId, updatedAt:new Date(), previousRevision:{title:'Prior'},
    olderRevisions:[1,2,3,4].map(title=>({title})) };
  t.mock.method(Post,'findOne',query=>{
    assert.deepEqual(query,{_id:params.postId,userId:user.id});
    return { select:()=>({lean:async()=>existing}) };
  });
  let fields;
  t.mock.method(Post,'findOneAndUpdate',async (query,update)=>{
    assert.equal(query.updatedAt,existing.updatedAt);
    fields=update.$set;
    return {toObject:()=>fields};
  });
  const archive = () => updatepost({user,params,body:{...body,status:'archived',slug:'changed'}},response,fail);
  await archive();
  assert.equal(fields.slug,undefined);
  assert.equal(fields.previousRevision.title,body.title);
  assert.deepEqual(fields.olderRevisions.map(item=>item.title),['Prior',1,2,3]);
  assert.equal(Post.schema.path('olderRevisions').options.select,false);
  existing.status='scheduled';
  existing.publishedAt=new Date(Date.now()+3600000);
  await archive();
  assert.equal(fields.publishedAt,null);
  assert.equal(fields.previousRevision,undefined);
});

test('compact workspace filters preserve author scope and omit large private fields',async t=>{
  const scopes = [];
  t.mock.method(Post,'find',query=>{
    scopes.push(query.$and[0]);
    const chain = {
      select(fields) { assert.equal(fields,'title slug category format status publishedAt updatedAt userId reviewNote workingCopy.savedAt workingCopy.submittedAt'); return this; },
      sort:()=>chain, skip:()=>chain, limit:()=>chain, lean:async()=>[]
    };
    return chain;
  });
  const list = visibility => workspacePosts({user,query:{view:'table',visibility}}, {set(){}, json(){}},fail);
  await list('published');
  await list('scheduled');
  await list('archived');
  assert.deepEqual(scopes,[
    {userId:user.id,...publishedArticles},
    {userId:user.id,status:'scheduled',$expr:{$gt:['$publishedAt','$$NOW']}},
    {userId:user.id,status:'archived'}
  ]);
  assert.throws(()=>list('hidden'),{statusCode:400});
});

test('SEO overrides leave the visible headline intact and modification follows release',()=>{
  const post = {title:'Headline',seoTitle:'Page title',seoDescription:'Social summary',
    publishedAt:'2026-10-01',updatedAt:'2026-09-27'};
  assert.deepEqual(articleMetadata(post,'Body'),{
    title:'Page title',description:'Social summary',published:'2026-10-01',modified:'2026-10-01'
  });
  assert.equal(post.title,'Headline');
  const legacy = articleMetadata({title:'Old',createdAt:'2020-01-01',updatedAt:'2020-02-01'},'Text');
  assert.equal(legacy.title,'Old');
  assert.equal(legacy.description,'Text');
  assert.equal(legacy.modified,'2020-02-01');
});

test('working copies use a conditional write and never bump public timestamps', async t=>{
  const updatedAt = new Date().toISOString();
  const input = {...body,content:'<p>Private</p><script>unsafe()</script>',intent:'saveWorkingCopy',updatedAt};
  let saved;
  t.mock.method(Post,'findOneAndUpdate',(query,changes,options)=>{
    assert.equal(query.userId,user.id);
    assert.equal(query.updatedAt,updatedAt);
    assert.deepEqual(query.$or,publishedArticles.$or);
    assert.deepEqual(query['workingCopy._id'],{$exists:false});
    assert.equal(options.timestamps,false);
    assert.deepEqual(Object.keys(changes.$set),['workingCopy']);
    saved = changes.$set.workingCopy;
    return {select:()=>({lean:async()=>({...body,workingCopy:saved})})};
  });
  await updatepost({params,user,body:input},response,fail);
  assert.equal(Post.schema.path('workingCopy').options.select,false);
  assert.equal(saved.content,'<p>Private</p>');
  assert.equal(saved.featured,undefined);
  assert.ok(saved._id);
  await assert.rejects(updatepost({params,user,body:{...input,workingVersion:{}}},response,fail),{statusCode:400});
  await assert.rejects(updatepost({params,user,body:{...input,updatedAt:null}},response,fail),{statusCode:400});
});
