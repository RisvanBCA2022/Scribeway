import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../models/userModel.js';
import { readPreferences, savePreferences } from '../controllers/preferences.js';
import { cleanPreferences, defaultPreferences, validPreferences } from '../../shared/readingPreferences.js';

const user = { id:'112233445566778899001124' };
const other = '112233445566778899001125';
const choice = { theme:'dim', font:'literata', size:22, width:'wide' };
const fail = error => { throw error; };

test('cleaning keeps valid choices and replaces the rest', () => {
  for (const value of [undefined,null,'dark',[],{}]) assert.deepEqual(cleanPreferences(value),defaultPreferences);
  assert.deepEqual(cleanPreferences({...choice,size:'22',extra:1}),{...choice,size:19});
  assert.deepEqual(cleanPreferences(choice),choice);
});

test('saving accepts a complete set of listed values and nothing else', () => {
  assert.equal(validPreferences(choice),true);
  for (const change of [{theme:'neon'},{font:'comic'},{size:500},{size:'19'},{width:null},{extra:true}])
    assert.equal(validPreferences({...choice,...change}),false);
  for (const value of [undefined,null,'dim',{theme:'dark'}]) assert.equal(validPreferences(value),false);
});

test('preferences are read and written on the session account only', async t => {
  assert.equal(User.schema.path('preferences').options.select,false);
  t.mock.method(User,'findById',id=>{
    assert.equal(id,user.id);
    return { select:fields=>{ assert.equal(fields,'preferences'); return { lean:async()=>({}) }; } };
  });
  let write;
  t.mock.method(User,'updateOne',async(filter,update)=>{ write = {filter,update}; return {matchedCount:1}; });
  let result;
  const res = { json:data=>{ result = data; } };
  await readPreferences({user,query:{userId:other}},res,fail);
  assert.deepEqual(result,{preferences:null});
  await savePreferences({user,body:choice,params:{userId:other}},res,fail);
  assert.deepEqual(write,{filter:{_id:user.id},update:{$set:{preferences:choice}}});
  assert.deepEqual(result,{preferences:choice});
  write = undefined;
  await assert.rejects(savePreferences({user,body:{...choice,size:9000}},res,fail),{statusCode:400});
  assert.equal(write,undefined);
});
