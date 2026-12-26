import test from 'node:test';
import assert from 'node:assert/strict';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/userModel.js';
import Post from '../models/postModel.js';
import { Activity } from '../controllers/activity.js';
import userRoutes from '../routes/user.route.js';
import { ownerEmail } from '../utils/site.js';

const writerId = '111111111111111111111111', ownerId = '333333333333333333333333';

// Serves the real route with one stored writer, and records changes to posts in order.
async function setup(t, writer) {
  const earlier = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  const steps = [];
  const owner = new User({ _id:ownerId, username:'owner', email:ownerEmail(), password:'x' });
  const stored = new User({ _id:writerId, username:'writer', email:'writer@example.test', password:'x', ...writer });
  t.mock.method(Activity, 'create', async () => {});
  t.mock.method(User, 'findById', () => ({ select:async () => owner }));
  t.mock.method(User, 'findOne', async () => stored);
  t.mock.method(User, 'findOneAndUpdate', async (filter, update) => {
    const wanted = filter.creatorApproved;
    if (wanted?.$ne === true ? stored.creatorApproved : wanted !== stored.creatorApproved) return null;
    steps.push('account');
    return stored.set(update.$set);
  });
  const posts = t.mock.method(Post, 'updateMany', async (filter, update) => { steps.push({ filter, update }); });
  const app = express().use(express.json(), cookieParser(), userRoutes);
  app.use((error, req, res, next) => res.headersSent ? next(error) : res.status(500).json({}));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(done => server.once('listening', done));
  t.after(() => {
    server.close();
    if (earlier === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = earlier;
  });
  const token = jwt.sign({ id:ownerId, version:0, ownerVerified:true, googleVerified:true }, 'test-secret', { audience:'scribeway-web' });
  const send = async body => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/creator/${writerId}`, { method:'PUT',
      headers:{ 'Content-Type':'application/json', Cookie:'access_token=' + token }, body:JSON.stringify(body) });
    return { status:response.status, body:await response.json() };
  };
  return { send, steps, posts, stored };
}
// Only posts that are not public yet, and only by this writer.
const upcoming = { userId:writerId, status:'scheduled', $expr:{ $gt:['$publishedAt','$$NOW'] } };

test('revoking a creator returns their upcoming posts to drafts', async t => {
  const { send, steps } = await setup(t, { creatorApproved:true });
  assert.deepEqual(await send({ approved:false }), { status:200, body:{ approved:false, direct:false } });
  assert.deepEqual(steps, ['account', { filter:upcoming, update:{ $set:{ status:'draft', publishedAt:null } } }]);
});

test('a revoke that failed on the posts can be repeated', async t => {
  const { send, posts, stored } = await setup(t, { creatorApproved:true });
  posts.mock.mockImplementationOnce(async () => { throw Error('offline'); });
  assert.equal((await send({ approved:false })).status, 500);
  assert.equal(stored.creatorApproved, false);
  assert.equal((await send({ approved:false })).status, 200);
  assert.equal(posts.mock.callCount(), 2);
});

test('requiring review again moves upcoming posts to the queue', async t => {
  const { send, steps } = await setup(t, { creatorApproved:true });
  assert.deepEqual((await send({ approved:true, direct:false })).body, { approved:true, direct:false });
  assert.deepEqual(steps, [{ filter:upcoming, update:{ $set:{ status:'pending', publishedAt:null } } }, 'account']);
});

test('other access changes leave scheduled posts alone', async t => {
  const { send, posts, stored } = await setup(t, { creatorApproved:false });
  await send({ approved:true });
  // Already under review, so anything scheduled was approved by the owner.
  await send({ approved:true, direct:false });
  await send({ approved:true, direct:true });
  assert.equal(stored.reviewPosts, false);
  assert.equal(posts.mock.callCount(), 0);
});
