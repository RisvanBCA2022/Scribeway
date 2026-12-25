import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { Notice, listNotices, notify, readNotices } from '../controllers/notifications.js';

const user = { id:'111111111111111111111111' };
const other = '222222222222222222222222', post = '333333333333333333333333';
const fail = error => { throw error; };
const reply = () => ({ set() { return this; }, json(value) { this.value = value; } });

test('notices skip your own actions and never break the action behind them', async t => {
  const writes = [];
  t.mock.method(Notice,'updateOne',async (filter,_update,options)=>{ writes.push([filter,options]); });
  await notify(other,'reply',{actor:user.id,post});
  assert.equal(writes.length,0,'nothing is attempted without a database');
  Object.defineProperty(mongoose.connection,'readyState',{value:1,configurable:true});
  t.after(()=>{ delete mongoose.connection.readyState; });
  await notify(user.id,'reply',{actor:user.id,post});
  await notify('deleted','reply',{actor:user.id,post});
  assert.equal(writes.length,0);
  await notify(other,'waiting',{actor:user.id,post});
  assert.deepEqual(writes,[[{user:other,kind:'waiting',read:false,actor:user.id,post},{upsert:true}]]);
  t.mock.method(console,'warn',()=>{});
  t.mock.method(Notice,'updateOne',async ()=>{ throw Error('offline'); });
  await notify(other,'waiting',{actor:user.id,post});
});

test('the list hides titles of posts that are no longer public from people who replied', async t => {
  const time = new Date();
  const row = kind => ({_id:other,kind,read:false,time,actor:other,post});
  let status = 'draft';
  t.mock.method(Notice,'find',filter=>{
    assert.equal(filter.user,user.id);
    return {sort:()=>({limit:()=>({lean:async()=>[row('reply'),row('returned')]})})};
  });
  t.mock.method(User,'find',()=>({select:()=>({lean:async()=>[{_id:other,username:'ann'}]})}));
  t.mock.method(Post,'find',()=>({select:()=>({lean:async()=>[{_id:post,title:'Secret',slug:'secret',status}]})}));
  const list = async query => { const res = reply(); await listNotices({user,query},res,fail); return res.value.items; };
  const [answer,returned] = await list({});
  assert.deepEqual([answer.title,answer.slug,answer.post,answer.actorName],[undefined,undefined,undefined,'ann']);
  assert.deepEqual([returned.title,returned.slug],['Secret',undefined]);
  status = 'published';
  assert.equal((await list({}))[0].slug,'secret');
  for (const before of ['x',['1-'+other]]) await assert.rejects(list({before}),{statusCode:400});
  for (const until of [undefined,'soon',{$gt:0}]) await assert.rejects(readNotices({user,body:{until}},reply(),fail),{statusCode:400});
});
