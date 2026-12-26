import test from 'node:test';
import assert from 'node:assert/strict';
import Post from '../models/postModel.js';
import { Activity } from '../controllers/activity.js';
import { createpost, updatepost, workspacePosts } from '../controllers/postController.js';
import { publishedArticles } from '../utils/publication.js';
import { sessionUser } from '../utils/session.js';

const id = '111111111111111111111111', postId = '222222222222222222222222';
const writer = { id, role:'creator', isAdmin:false, canPublish:false };
const owner = { id:'333333333333333333333333', role:'admin', isAdmin:true, canPublish:true };
const body = { title:'A story', content:'<p>Body</p>' };
const later = () => new Date(Date.now()+3600000).toISOString();
const reply = () => ({ status() { return this; }, set() { return this; }, json(value) { this.value = value; } });
const fail = error => { throw error; };
const send = (user,values,res=reply()) =>
  updatepost({user,params:{userId:user.id,postId},body:{...body,...values}},res,fail).then(()=>res.value);

test('only new writers need review; earlier writers and the owner publish directly', () => {
  assert.equal(sessionUser({creatorApproved:true}).canPublish,true);
  assert.equal(sessionUser({creatorApproved:true,reviewPosts:true}).canPublish,false);
  assert.equal(sessionUser({creatorApproved:true,reviewPosts:true}).role,'creator');
  assert.equal(sessionUser({}).canPublish,false);
});

test('a writer under review can submit but not publish or schedule a new post', async t => {
  t.mock.method(Activity,'create',async()=>{});
  t.mock.method(Post.prototype,'save',async function() { await this.validate(); return this; });
  const create = async values => { const res = reply(); await createpost({user:writer,body:{...body,...values}},res,fail); return res.value; };
  await assert.rejects(create({status:'published'}),{statusCode:403});
  await assert.rejects(create({status:'scheduled',publishedAt:later()}),{statusCode:403});
  const post = await create({status:'pending',publishedAt:later(),reviewNote:'Mine'});
  assert.equal(post.status,'pending');
  assert.equal(post.publishedAt,undefined);
  assert.equal(post.reviewNote,undefined);
  assert.equal(Post.schema.path('reviewNote').options.select,false);
  assert.ok(!JSON.stringify(publishedArticles).includes('pending'));
});

test('a writer under review cannot change what is live, even without naming a status', async t => {
  const events = [];
  t.mock.method(Activity,'create',async event=>events.push(event.action));
  let existing, update;
  t.mock.method(Post,'findOne',()=>({ select:()=>({lean:async()=>existing}) }));
  t.mock.method(Post,'findOneAndUpdate',async (_filter,value)=>{ update=value; return {toObject:()=>value.$set}; });
  const blocked = [
    {status:'published'}, {}, {status:'scheduled',publishedAt:new Date(1)}, {status:'scheduled',publishedAt:new Date(Date.now()+60000)}
  ];
  for (const state of blocked) {
    existing = {...body,...state,_id:postId,updatedAt:new Date()};
    await assert.rejects(send(writer,{}),{statusCode:403});
    await assert.rejects(send(writer,{status:'published'}),{statusCode:403});
    await assert.rejects(send(writer,{status:'scheduled',publishedAt:later()}),{statusCode:403});
  }
  assert.equal(update,undefined);
  existing = {...body,status:'draft',_id:postId,updatedAt:new Date(),reviewNote:'Add a source'};
  const kept = await send(writer,{});
  // The stated status stops a publication between the read and the write being edited.
  assert.equal(update.$set.status,'draft');
  assert.equal(update.$unset.reviewNote,undefined);
  assert.equal(kept.reviewNote,'Add a source');
  await send(writer,{status:'pending'});
  assert.equal(update.$unset.reviewNote,1);
  assert.equal(events.at(-1),'submitted');
  existing.status = 'pending';
  await send(owner,{status:'published'});
  assert.ok(update.$set.publishedAt instanceof Date);
  assert.equal(events.at(-1),'published');
});

test('edits to a live post can be submitted, and only the owner can send work back', async t => {
  const events = [];
  t.mock.method(Activity,'create',async event=>events.push(event.action));
  let filter, update, found = {status:'published',content:body.content};
  t.mock.method(Post,'findOneAndUpdate',(query,value)=>{
    filter=query; update=value;
    return {select:()=>({lean:async()=>found})};
  });
  const updatedAt = new Date().toISOString(), workingVersion = '444444444444444444444444';
  await send(writer,{intent:'saveWorkingCopy',updatedAt});
  assert.equal(update.$set.workingCopy.submittedAt,undefined);
  await send(writer,{intent:'submitWorkingCopy',updatedAt});
  assert.ok(update.$set.workingCopy.submittedAt instanceof Date);
  assert.equal(filter.userId,id);
  assert.equal(events.at(-1),'submitted');
  const back = {intent:'sendBack',updatedAt,note:' Add a source '};
  await assert.rejects(send(writer,back),{statusCode:403});
  for (const note of ['',5,undefined,'x'.repeat(1001)])
    await assert.rejects(send(owner,{...back,note}),{statusCode:400});
  await assert.rejects(send(owner,{...back,updatedAt:undefined}),{statusCode:400});
  found = {status:'draft',content:body.content};
  await send(owner,back);
  assert.equal(filter.status,'pending');
  assert.deepEqual(update.$set,{status:'draft',reviewNote:'Add a source'});
  await send(owner,{...back,workingVersion});
  assert.ok(filter['workingCopy.submittedAt']);
  assert.equal(update.$set.status,undefined);
  assert.equal(update.$unset['workingCopy.submittedAt'],1);
  assert.equal(events.at(-1),'returned');
  found = null;
  await assert.rejects(send(owner,back),{statusCode:409});
});

test('the queue holds waiting posts and edits, scoped to the author', async t => {
  const scopes = [];
  t.mock.method(Post,'find',query=>{
    scopes.push(query.$and[0]);
    const chain = {select:()=>chain,sort:()=>chain,skip:()=>chain,limit:()=>chain,lean:async()=>[]};
    return chain;
  });
  for (const user of [writer,owner])
    await workspacePosts({user,query:{view:'table',visibility:'pending'}},reply(),fail);
  const waiting = [{status:'pending'},{'workingCopy.submittedAt':{$type:'date'}}];
  assert.deepEqual(scopes,[{userId:id,$or:waiting},{$or:waiting}]);
});
