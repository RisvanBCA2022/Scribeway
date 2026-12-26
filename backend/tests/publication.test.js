import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { app } from '../index.js';
import { sessionUser } from '../utils/session.js';
import { ownerEmail } from '../utils/site.js';
import { cleanArticle, publishedArticles } from '../utils/publication.js';
import { renderShell } from '../controllers/publicPages.js';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';

test('owner authority requires verified owner identity, ignoring legacy flags', () => {
  const user = { email: ownerEmail(), isAdmin: true, role: 'admin' };
  assert.equal(sessionUser(user).isAdmin, false);
  assert.equal(sessionUser({ ...user, email: 'reader@example.org' }, true).isAdmin, false);
  assert.equal(sessionUser(user, true).isAdmin, true);
});
test('article formatting survives the publication allowlist', () => {
  assert.equal(cleanArticle('<p>Hello <strong>reader</strong></p><pre><code>sample</code></pre>'),
    '<p>Hello <strong>reader</strong></p><pre><code>sample</code></pre>');
  assert.equal(cleanArticle('<form>text</form>'), 'text');
});
test('HTTP permissions, public visibility and reader comments', async t => {
  // Isolated signing key and model stubs. No MongoDB connection is opened.
  process.env.JWT_SECRET = 'isolated-test-signing-key';
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;
  const reader = { id: '000000000000000000000001', email: 'reader@example.org' };
  const token = jwt.sign({ id: reader.id, version: 0 }, process.env.JWT_SECRET, { audience: 'scribeway-web' });
  t.mock.method(User, 'findById', () => ({ select: async () => reader }));
  const id = '000000000000000000000002';
  let published = false;
  t.mock.method(Post, 'exists', async query => {
    assert.deepEqual(query, { _id: id, ...publishedArticles });
    return published;
  });
  assert.equal((await fetch(url + '/healthz')).status, 503);
  const declined = await fetch(url + '/api/auth/google', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
  assert.equal(declined.status, 401);
  assert.equal(declined.headers.get('set-cookie'), null);
  assert.equal((await fetch(url + '/api/post/workspace')).status, 401);
  assert.equal((await fetch(url + '/api/post/workspace', { headers: { cookie: 'access_token=' + token } })).status, 403);
  assert.equal((await fetch(url + '/api/comment/getpostcomments/' + id)).status, 404);
  const submit = () => fetch(url + '/api/comment/create', { method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: 'access_token=' + token },
    body: JSON.stringify({ postId: id, userId: reader.id, content: 'Enjoyed this article.' }) });
  assert.equal((await submit()).status, 404);
  const { default: Comment } = await import('../models/commentModel.js');
  let saved = 0;
  t.mock.method(Comment.prototype, 'save', async () => { saved++; });
  published = true;
  assert.equal((await submit()).status, 200);
  assert.equal(saved, 1);
  t.mock.method(Post, 'find', query => {
    assert.deepEqual(query.$and, [publishedArticles]);
    const chain = { sort: () => chain, skip: () => chain, limit: () => chain, lean: async () => [] };
    return chain;
  });
  t.mock.method(Post, 'countDocuments', async () => 0);
  assert.equal((await fetch(url + '/api/post/getposts?searchTerm=hello')).status, 200);
});

test('public document contains readable article markup and escapes the page title', () => {
  const shell = '<head><title>Site</title></head><body><div id="root"></div></body>';
  const html = renderShell(shell, 'Gaming & AI', '<link rel="canonical" href="/posts/story">', '<article>$&amp; example</article>');
  assert.match(html, /Gaming &amp; AI/);
  assert.ok(html.includes('<article>$&amp; example</article>'));
  assert.ok(html.includes('data-publication-head rel="canonical"'));
});
