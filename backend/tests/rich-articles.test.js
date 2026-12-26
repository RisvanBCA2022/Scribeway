import test from 'node:test';
import assert from 'node:assert/strict';
import Post from '../models/postModel.js';
import User from '../models/userModel.js';
import { findCards, relevancePage, searchWords } from '../controllers/discovery.js';
import { cleanArticle, withoutBareLinks } from '../utils/publication.js';
import { videoFrom } from '../../client/src/lib/video.js';

test('galleries and image sizes survive cleaning, and embeds do not', () => {
  const html = '<p class="box-gallery"><img src="https://a.test/1.png" alt="One" width="50%" loading="lazy" decoding="async" /></p>';
  assert.equal(cleanArticle(html), html);
  assert.equal(cleanArticle('<iframe src="https://www.youtube.com/embed/x"></iframe><video src="https://a.test/a.mp4"></video>'), '');
  assert.equal(cleanArticle('<p><img src="data:image/png;base64,AA"></p>').includes('data:'), false);
});

test('only known video addresses become players', () => {
  const id = 'dQw4w9WgXcQ';
  for (const link of ['https://www.youtube.com/watch?v=' + id, 'https://youtu.be/' + id, 'https://m.youtube.com/shorts/' + id, 'http://youtube.com/embed/' + id])
    assert.equal(videoFrom(link).embed.split('?')[0], 'https://www.youtube-nocookie.com/embed/' + id, link);
  assert.match(videoFrom('https://youtu.be/' + id + '?t=1m30s').embed, /start=90/);
  assert.match(videoFrom('https://youtu.be/' + id + '?t=45').embed, /start=45/);
  assert.equal(videoFrom('https://youtu.be/' + id + '?t=abc').embed.includes('start'), false);
  assert.match(videoFrom('https://vimeo.com/76979871/abc123').embed, /^https:\/\/player\.vimeo\.com\/video\/76979871\?.*h=abc123/);
  assert.equal(videoFrom('https://cdn.test/clip.MP4?x=1').file, 'https://cdn.test/clip.MP4?x=1');
  for (const link of ['', 'youtube', 'javascript:alert(1)//youtu.be/' + id, 'https://youtube.com.evil.test/watch?v=' + id, 'https://youtu.be/"onload=x',
    'https://www.youtube.com/@channel', 'https://vimeo.com/about', 'http://cdn.test/clip.mp4', 'https://example.test/page'])
    assert.equal(videoFrom(link), null, link);
});

test('search needs every word, ignores tags and ranks the title first', async t => {
  assert.deepEqual(searchWords('  The the (Tide) c++ '), ['the', '\\(tide\\)', 'c\\+\\+']);
  assert.equal(searchWords('a b c d e f g h i j').length, 8);
  let pipeline;
  t.mock.method(User, 'find', () => ({ select:() => ({ lean:async () => [] }) }));
  t.mock.method(Post, 'aggregate', async stages => { pipeline = stages;
    return [{ _id:'1', userId:'x', snippet:'<p class="box-gallery"><img src="https://a.test/1"></p><p><a href="https://youtu.be/x">https://youtu.be/x</a></p><p>Real words</p>' }]; });
  const { posts } = await findCards({ searchTerm:'strong tide', sort:'relevance', startIndex:'9' });
  assert.equal(posts[0].excerpt, 'Real words');
  const { $and } = pipeline[0].$match;
  assert.equal($and.length, 2);
  const inBody = new RegExp($and[0].$or.find(item => item.content).content.$regex, 'i');
  assert.deepEqual([inBody.test('<strong>Tide</strong>'), inBody.test('<b>A strong</b> tide')], [false, true]);
  assert.deepEqual(pipeline.slice(2, 4), relevancePage({}, ['x'], 9, 9).slice(2, 4));
  await assert.rejects(findCards({ searchTerm:'tide', sort:'relevance', after:'1-' + '1'.repeat(24) }), { statusCode:400 });
  await findCards({ searchTerm:'tide' });
  assert.equal(JSON.stringify(pipeline).includes('relevance'), false);
  assert.equal(withoutBareLinks('<p>See https://a.test now</p>'), '<p>See https://a.test now</p>');
});
