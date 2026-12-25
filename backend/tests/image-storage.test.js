import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSite, siteDefaults } from '../../shared/site.js';
import { cloudinaryStatus, signUpload, signature, testStorage } from '../utils/imageStorage.js';
import { checkStorage, startUpload, updateSite } from '../controllers/site.js';
import { Activity } from '../controllers/activity.js';
import { Site, saveSite } from '../utils/site.js';

const reply = () => ({ set() { return this; }, json(value) { this.value = value; } });
const run = async (handler, req) => { const res = reply(); let error; await handler(req, res, reason => { error = reason; }); if (error) throw error; return res.value; };
const secret = 'top-secret_1', good = 'cloudinary://123456:' + secret + '@my-cloud';
const writer = { id:'111111111111111111111111', role:'creator' }, reader = { id:'222222222222222222222222', role:'user' };

test('the Cloudinary value is read safely and never exposes the secret', t => {
  t.after(() => { delete process.env.CLOUDINARY_URL; });
  delete process.env.CLOUDINARY_URL;
  assert.deepEqual(cloudinaryStatus(), { state:'missing' });
  for (const value of ['cloudinary://<your_api_key>:<your_api_secret>@my-cloud', good + '/../x', 'https://example.test']) {
    process.env.CLOUDINARY_URL = value;
    assert.deepEqual(cloudinaryStatus(), { state:'invalid' });
  }
  for (const value of [good, ' CLOUDINARY_URL=' + good + ' ']) {
    process.env.CLOUDINARY_URL = value;
    assert.deepEqual(cloudinaryStatus(), { state:'ready', cloud:'my-cloud' });
  }
  const upload = signUpload('covers', writer.id);
  assert.equal(upload.url, 'https://api.cloudinary.com/v1_1/my-cloud/image/upload');
  assert.ok(!JSON.stringify(upload).includes(secret));
  assert.match(upload.fields.public_id, /^scribeway\/covers\/1{24}\/[\w-]{36}$/);
  assert.equal(upload.fields.overwrite, 'false');
  assert.notEqual(upload.fields.public_id, signUpload('covers', writer.id).fields.public_id);
  const { api_key, signature:sent, ...signedFields } = upload.fields;
  assert.equal(api_key, '123456');
  assert.equal(sent, signature(signedFields, secret));
  // The parameters of Cloudinary's documented example, hashed with SHA-256.
  assert.equal(signature({ timestamp:1315060510, public_id:'sample_image', eager:'w_400,h_300,c_pad|w_260,h_200,c_crop' }, 'abcd'), 'cc927e1290f9e3ae4c1a741eda21a4630b4ce80f9ce0bc0296337d25cf40f91e');
});

test('only writers get article uploads and the owner cannot switch before setup', async t => {
  t.after(() => { delete process.env.CLOUDINARY_URL; });
  delete process.env.CLOUDINARY_URL;
  t.mock.method(Site, 'findOneAndUpdate', (_, change) => ({ lean:async () => ({ ownerEmail:'boss@example.test', ...change.$set }) }));
  t.mock.method(Activity, 'create', async () => {});
  const { imageStorage, ...older } = siteDefaults;
  assert.equal(imageStorage, 'firebase');
  assert.equal('imageStorage' in cleanSite(older), false);
  for (const value of ['s3', 'toString', 1, null]) assert.throws(() => cleanSite({ ...siteDefaults, imageStorage:value }));
  const chosen = { ...siteDefaults, imageStorage:'cloudinary' };
  await saveSite(siteDefaults);
  assert.deepEqual(await run(startUpload, { user:writer, body:{ kind:'covers' } }), { provider:'firebase' });
  await assert.rejects(run(updateSite, { user:writer, body:chosen }), { statusCode:400 });
  process.env.CLOUDINARY_URL = good;
  await run(updateSite, { user:writer, body:chosen });
  assert.equal((await run(startUpload, { user:writer, body:{ kind:'covers' } })).provider, 'cloudinary');
  assert.match((await run(startUpload, { user:reader, body:{ kind:'avatars' } })).fields.public_id, /^scribeway\/avatars\/2{24}\//);
  await assert.rejects(run(startUpload, { user:reader, body:{ kind:'covers' } }), { statusCode:403 });
  for (const body of [undefined, {}, { kind:'../x' }]) await assert.rejects(run(startUpload, { user:writer, body }), { statusCode:400 });
  delete process.env.CLOUDINARY_URL;
  await assert.rejects(run(startUpload, { user:writer, body:{ kind:'covers' } }), { statusCode:503 });
  await run(updateSite, { user:writer, body:chosen });
  await saveSite(siteDefaults);
});

test('the storage test uploads, cleans up and explains failures', async t => {
  t.after(() => { delete process.env.CLOUDINARY_URL; });
  process.env.CLOUDINARY_URL = good;
  const calls = [];
  let answer = () => Response.json({ secure_url:'https://res.cloudinary.com/x', public_id:'scribeway/test/owner/1' });
  t.mock.method(globalThis, 'fetch', async (url, options) => { calls.push([url, options?.body]); return answer(); });
  assert.match(await testStorage('cloudinary'), /works/);
  assert.deepEqual(calls.map(([url]) => url.split('/').at(-1)), ['upload', 'destroy']);
  assert.equal(calls[1][1].get('public_id'), 'scribeway/test/owner/1');
  answer = () => Response.json({ error:{ message:'Invalid Signature' } }, { status:401 });
  await assert.rejects(run(checkStorage, { body:{ provider:'cloudinary' } }), { statusCode:400, message:'Invalid Signature' });
  answer = () => { throw new TypeError('fetch failed'); };
  await assert.rejects(run(checkStorage, { body:{ provider:'cloudinary' } }), { message:/Could not reach/ });
  answer = () => new Response('{}', { status:402 });
  await assert.rejects(run(checkStorage, { body:{ provider:'firebase' } }), { message:/paid Blaze plan/ });
  answer = () => new Response('{}', { status:404 });
  assert.match(await testStorage('firebase'), /reachable/);
  await assert.rejects(run(checkStorage, { body:{ provider:'other' } }), { statusCode:400 });
});
