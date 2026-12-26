import test from 'node:test';
import assert from 'node:assert/strict';
import { Activity } from '../controllers/activity.js';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { createpost, updatepost } from '../controllers/postController.js';
import { listCards } from '../controllers/discovery.js';
import { Progress, listProgress, readProgress, saveProgress } from '../controllers/progress.js';
import { cleanArticle, publishedArticles, withoutSpoilers } from '../utils/publication.js';
import { articleSchema } from '../../shared/articleMetadata.js';

const user = { id:'111111111111111111111111', role:'creator', canPublish:true };
const postId = '222222222222222222222222';
const body = { title:'A story', content:'<p>Body</p>', format:'review' };
const review = { kind:'game', score:8.5, verdict:'Great, with patience', parts:[{name:'World',score:9.5}],
  good:['Tides'], bad:['Combat'], platforms:'PC', testedOn:'PC', copy:'Bought' };
const fail = error => { throw error; };
const reply = () => ({ status() { return this; }, json(value) { this.value = value; } });

test('review details are checked, trimmed and kept off other formats', async t => {
  t.mock.method(Activity,'create',async()=>{});
  t.mock.method(Post.prototype,'save',async function() { await this.validate(); return this.toObject(); });
  const create = async values => {
    const response = reply();
    await createpost({user,body:{...body,...values}},response,fail);
    return response.value;
  };
  for (const change of [{score:11},{score:-1},{score:'8'},{score:8.55},{score:NaN},{kind:'recipe'},{good:'Tides'},{good:[{}]},
    {good:Array(9).fill('x')},{verdict:'x'.repeat(81)},{parts:[{name:'World'}]},{parts:[{score:4}]},{parts:[null,{name:'World',score:20}]}])
    await assert.rejects(create({review:{...review,...change}}),{statusCode:400},JSON.stringify(change));
  for (const value of ['8',[],7]) await assert.rejects(create({review:value}),{statusCode:400});
  await assert.rejects(create({subject:'x'.repeat(101)}),{statusCode:400});
  const saved = await create({subject:' Hollow Tide ',review:{...review,good:[' Tides ','',' ']}});
  assert.deepEqual(saved.review,review);
  assert.equal(saved.subject,'Hollow Tide');
  for (const score of [0,10,8.7]) assert.equal((await create({review:{score}})).review.score,score);
  assert.equal((await create({review:{verdict:'Unscored'}})).review.score,undefined);
  assert.equal((await create({format:'essay',review})).review,null);
});

test('private copies and history keep review details', async t => {
  t.mock.method(Activity,'create',async()=>{});
  let changes;
  t.mock.method(Post,'findOneAndUpdate',(query,update)=>{
    changes = update;
    const result = { toObject:()=>({}) };
    return { select:()=>({ lean:async()=>({...body,_id:postId}) }), then:done=>done(result) };
  });
  const request = values => ({user,params:{userId:user.id,postId},body:{...body,subject:'Hollow Tide',checked:'Patch 1.2',review,...values}});
  await updatepost(request({intent:'saveWorkingCopy',updatedAt:'2026-01-01T00:00:00.000Z'}),reply(),fail);
  const copy = changes.$set.workingCopy;
  assert.deepEqual([copy.subject,copy.checked,copy.review.score],['Hollow Tide','Patch 1.2',8.5]);
  const old = {...body,_id:postId,status:'published',subject:'Old',checked:'Patch 1.0',review:{score:4},updatedAt:new Date()};
  t.mock.method(Post,'findOne',()=>({select:()=>({lean:async()=>old})}));
  await updatepost(request({status:'published'}),reply(),fail);
  const kept = changes.$set.previousRevision;
  assert.deepEqual([kept.subject,kept.checked,kept.review],['Old','Patch 1.0',{score:4}]);
});

test('checklists and boxes survive cleaning and nothing else gets through', () => {
  const html = '<ul><li data-list="unchecked">One</li><li data-list="checked">Two</li></ul><p class="box-note">Note</p><p class="box-spoiler">End</p>';
  assert.equal(cleanArticle(html),html);
  assert.equal(cleanArticle('<ul><li data-list="x">One</li></ul><p class="box-other">Two</p>').includes('box-other'),false);
  assert.equal(/data-list="x"/.test(cleanArticle('<ul><li data-list="x">One</li></ul>')),false);
});

test('excerpts leave out spoilers, including one cut off by the snippet limit', async t => {
  assert.equal(withoutSpoilers('<p>Open</p><p class="ql-align-center box-spoiler">He <b>dies</b></p><p>On</p>'),'<p>Open</p><p>On</p>');
  assert.equal(withoutSpoilers('<p>Open</p><p class="box-spoiler">He di'),'<p>Open</p>');
  let pipeline;
  t.mock.method(Post,'aggregate',async stages=>{ pipeline = stages;
    return [{_id:postId,userId:user.id,snippet:'<p class="box-spoiler">He dies</p><p>Safe</p>'}]; });
  t.mock.method(User,'find',()=>({select:()=>({lean:async()=>[]})}));
  const response = reply();
  await listCards({query:{subject:' Tide (2) '}},response,fail);
  assert.equal(response.value.posts[0].excerpt,'Safe');
  const pattern = pipeline.find(stage=>stage.$match).$match.subject;
  assert.equal(new RegExp(pattern.$regex,pattern.$options).test('tide (2)'),true);
  assert.equal(new RegExp(pattern.$regex,pattern.$options).test('tide 2'),false);
  for (const subject of ['',' ',['a'],'x'.repeat(101)]) await assert.rejects(listCards({query:{subject}},reply(),fail),{statusCode:400});
});

test('only a scored review with a subject gets Review markup', () => {
  const post = {title:'T',format:'review',subject:'Hollow Tide',review,createdAt:'2026-01-01'};
  const [article,markup] = articleSchema(post,'https://x.test/p','Ann');
  assert.equal(article['@type'],'BlogPosting');
  assert.equal(markup.itemReviewed['@type'],'VideoGame');
  assert.deepEqual([markup.reviewRating.ratingValue,markup.reviewRating.bestRating],[8.5,10]);
  assert.equal(articleSchema({...post,review:{...review,score:0}},'u')[1].reviewRating.ratingValue,0);
  for (const change of [{format:'guide'},{subject:null},{review:null},{review:{kind:'game'}},{review:{...review,kind:'other'}}])
    assert.equal(articleSchema({...post,...change},'u')['@type'],'BlogPosting');
});

test('progress belongs to the session account and to published posts', async t => {
  let write; let live = {_id:postId};
  t.mock.method(Post,'exists',async query=>{ assert.deepEqual(query,{_id:postId,...publishedArticles}); return live; });
  t.mock.method(Progress,'updateOne',async(filter,update,options)=>{ write = {filter,update,options}; });
  const save = body => saveProgress({user,params:{postId},body},reply(),fail);
  await save({add:['abc1'],remove:['abc2'],total:5,userId:'333333333333333333333333'});
  assert.deepEqual(write.filter,{userId:user.id,postId});
  assert.equal(write.options.updatePipeline,true);
  write = undefined;
  for (const value of [undefined,{},{total:0},{total:5000},{add:'abc',total:1},{add:['$done'],total:1},{add:[{}],total:1},
    {remove:['A B'],total:1},{add:Array(1001).fill('a'),total:1}]) await assert.rejects(save(value),{statusCode:400});
  live = null;
  await assert.rejects(save({add:['a'],total:1}),{statusCode:404});
  await assert.rejects(saveProgress({user,params:{postId:'x'},body:{add:['a'],total:1}},reply(),fail),{statusCode:400});
  assert.equal(write,undefined);
  t.mock.method(Progress,'findOne',filter=>{ assert.deepEqual(filter,{userId:user.id,postId}); return {lean:async()=>null}; });
  const response = reply();
  await readProgress({user,params:{postId}},response,fail);
  assert.deepEqual(response.value,{done:[]});
});

test('listed progress leaves out posts that are no longer public', async t => {
  const hidden = '444444444444444444444444';
  t.mock.method(Progress,'find',filter=>{ assert.equal(filter.userId,user.id);
    return {sort:()=>({limit:()=>({lean:async()=>[{postId:hidden,done:['a'],total:2},{postId,done:['a','b','c'],total:2}]})})}; });
  t.mock.method(Post,'find',filter=>{ assert.deepEqual(filter.$or,publishedArticles.$or);
    return {select:()=>({lean:async()=>[{_id:postId,title:'Guide',slug:'guide'}]})}; });
  const response = reply();
  await listProgress({user},response,fail);
  assert.deepEqual(response.value,{guides:[{_id:postId,title:'Guide',slug:'guide',done:2,total:2}]});
});
