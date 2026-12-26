import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../models/userModel.js';
import Post from '../models/postModel.js';
import { readingList, changeBookmark } from '../controllers/readingList.js';
import { publishedArticles, cleanArticle } from '../utils/publication.js';

const id = '112233445566778899001122';
const hidden = '112233445566778899001123';
const user = {id:'112233445566778899001124'};
const fail = err => { throw err; };

test('reading lists only resolve public metadata for the current account', async t => {
  assert.equal(User.schema.path('bookmarks').options.select,false);
  t.mock.method(User,'findById',account=>{
    assert.equal(account,user.id);
    return {select:()=>({lean:async()=>({bookmarks:[id,hidden]})})};
  });
  const story = {_id:id,title:'Visible',slug:'visible'};
  t.mock.method(Post,'find',query=>{
    assert.deepEqual(query,{_id:{$in:[hidden,id]},...publishedArticles});
    return {select:fields=>{
      assert.equal(fields,'title slug category');
      return {lean:async()=>[story]};
    }};
  });
  let result;
  const res = {json:data=>{result=data;}};
  await readingList({user,query:{userId:hidden}},res,fail);
  assert.deepEqual(result.posts,[{_id:hidden},story]);
  await readingList({user,query:{postId:id}},res,fail);
  assert.deepEqual(result,{saved:true});
});

test('saving requires visibility and capacity, removal works after unpublishing', async t => {
  t.mock.method(Post,'exists',async query=>{
    assert.deepEqual(query.$or,publishedArticles.$or);
    return query._id === id;
  });
  let full = false;
  t.mock.method(User,'updateOne',async (filter,update)=>{
    assert.equal(filter._id,user.id);
    if (update.$addToSet) {
      assert.equal(update.$addToSet.bookmarks,id);
      assert.deepEqual(filter.$or,[{bookmarks:id},{'bookmarks.99':{$exists:false}}]);
    } else assert.deepEqual(update,{$pull:{bookmarks:hidden}});
    return { matchedCount:full ? 0 : 1 };
  });
  const request = (method,postId) => changeBookmark({method,user,params:{postId}},{json(){}},fail);
  await assert.rejects(request('PUT','invalid'),{statusCode:400});
  await assert.rejects(request('PUT',hidden),{statusCode:404});
  await request('DELETE',hidden);
  await request('PUT',id);
  full = true;
  await assert.rejects(request('PUT',id),{statusCode:409});
});

test('inline images get consistent loading hints and no active attributes',()=>{
  const html = cleanArticle('<img src="/cover.jpg" alt="Photo" loading="eager" onclick="bad()">');
  assert.match(html,/loading="lazy"/);
  assert.match(html,/decoding="async"/);
  assert.doesNotMatch(html,/onclick/);
  assert.equal(cleanArticle(html),html);
});
