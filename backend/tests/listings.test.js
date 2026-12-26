import test from 'node:test';
import assert from 'node:assert/strict';
import Comment from '../models/commentModel.js';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { createComment, deletecomment, editcomment, getreplies } from '../controllers/commentController.js';
import { listCards } from '../controllers/discovery.js';
import { formats } from '../../shared/formats.js';
import { authorPath, formatFromPath, formatPath, listingDetails, listingSchema, topicPath } from '../../shared/listings.js';

const user = { id:'111111111111111111111111' };
const postId = '222222222222222222222222';
const root = '333333333333333333333333';
const reply = '444444444444444444444444';
const fail = error => { throw error; };
const response = () => ({ status() { return this; }, json(value) { this.value = value; } });
const query = value => ({ select:() => ({ lean:async () => value }) });

test('every format has a page address that leads back to it', () => {
  assert.deepEqual(formats.map(formatPath),['/news','/reviews','/guides','/lists','/tutorials','/essays','/articles']);
  for (const format of formats) assert.equal(formatFromPath(formatPath(format) + '/'),format);
  assert.equal(formatFromPath('/topics/reviews'),undefined);
  assert.equal(topicPath('board games & more'),'/topics/board%20games%20%26%20more');
  assert.equal(authorPath('a/b'),'/authors/a%2Fb');
  const author = {username:'ann',bio:'Plays slowly.',email:'hidden'};
  const details = listingDetails('author','ann',author);
  assert.equal(details.description,'Plays slowly.');
  assert.ok(!JSON.stringify(listingSchema('author',details,'https://x.test/authors/ann',author)).includes('hidden'));
});

test('cards by username only search that account', async t => {
  t.mock.method(User,'findOne',filter => query(filter.username === 'ann' ? {_id:user.id} : null));
  t.mock.method(User,'find',() => ({select:() => ({lean:async () => []})}));
  let pipeline;
  t.mock.method(Post,'aggregate',async stages => { pipeline = stages; return []; });
  const list = async username => { const res = response(); await listCards({query:{username}},res,fail); return res.value; };
  assert.deepEqual(await list('nobody'),{posts:[]});
  assert.equal(pipeline,undefined);
  await list('ann');
  assert.equal(pipeline.find(stage => stage.$match).$match.userId,user.id);
  for (const username of ['',{$ne:''},['ann']]) await assert.rejects(list(username),{statusCode:400});
});

test('comments allow 2000 characters and replies stay in one thread', async t => {
  let target = null, saved, rootLeft = true, undone;
  t.mock.method(Post,'exists',async () => true);
  t.mock.method(Comment,'findOne',filter => {
    assert.deepEqual([filter.postId,filter.deleted],[postId,{$ne:true}]);
    return query(target);
  });
  t.mock.method(Comment,'exists',async () => rootLeft);
  t.mock.method(Comment,'deleteOne',async filter => { undone = filter; });
  t.mock.method(Comment.prototype,'save',async function() { await this.validate(); saved = this; });
  const send = body => createComment({user,body:{postId,userId:user.id,content:'Hello',...body}},response(),fail);
  await send({content:' ' + 'x'.repeat(1998) + '\n'});
  assert.equal(saved.content.length,1998);
  assert.equal(saved.parentId,undefined);
  for (const content of ['x'.repeat(2001),' ',5,undefined]) await assert.rejects(send({content}),{statusCode:400});
  await assert.rejects(send({userId:'other'}),{statusCode:403});
  for (const replyingTo of ['x',null,{$ne:null}]) await assert.rejects(send({replyingTo}),{statusCode:400});
  await assert.rejects(send({replyingTo:root}),{statusCode:404});
  target = {_id:root,userId:'ann'};
  await send({replyingTo:root,parentId:'999999999999999999999999',replyTo:'forged',deleted:true});
  assert.deepEqual([String(saved.parentId),saved.replyTo,saved.deleted],[root,undefined,undefined]);
  target = {_id:reply,parentId:root,userId:'ben'};
  await send({replyingTo:reply});
  assert.deepEqual([String(saved.parentId),saved.replyTo],[root,'ben']);
  rootLeft = false;
  await assert.rejects(send({replyingTo:reply}),{statusCode:404});
  assert.equal(String(undone._id),String(saved._id));
});

test('deleting a comment with replies erases it but keeps its place', async t => {
  let comment = {_id:root,userId:user.id}, answered = true, change, gone = [];
  t.mock.method(Comment,'findOne',async () => comment);
  t.mock.method(Comment,'exists',async () => answered);
  t.mock.method(Comment,'findOneAndUpdate',async (filter,update) => { change = update.$set; return comment; });
  t.mock.method(Comment,'findByIdAndDelete',async id => { gone.push(id); return comment; });
  t.mock.method(Comment,'deleteOne',async filter => { gone.push(filter); });
  const remove = who => deletecomment({user:who,params:{commentId:root}},response(),fail);
  await assert.rejects(remove({id:'someone'}),{statusCode:403});
  await remove(user);
  assert.deepEqual(change,{deleted:true,content:'',userId:'deleted',likes:[],numberOfLikes:0});
  assert.deepEqual(gone,[]);
  comment = {_id:reply,parentId:root,userId:user.id}; answered = false;
  await remove(user);
  assert.deepEqual(gone,[reply,{_id:root,deleted:true}]);
  comment = null;
  await assert.rejects(remove(user),{statusCode:404});
  await assert.rejects(editcomment({user,params:{commentId:root},body:{content:'Back'}},response(),fail),{statusCode:404});
});

test('replies on unpublished articles are not readable', async t => {
  t.mock.method(Comment,'findById',() => query({_id:root,postId}));
  t.mock.method(Post,'exists',async () => false);
  await assert.rejects(getreplies({params:{commentId:root},query:{after:'1-'+reply}},response(),fail),{statusCode:404});
  await assert.rejects(getreplies({params:{commentId:'x'},query:{}},response(),fail),{statusCode:400});
});
