import test from 'node:test';
import assert from 'node:assert/strict';
import Post from '../models/postModel.js';
import { publicMenu } from '../controllers/subjects.js';
import { Site, saveSite } from '../utils/site.js';
import { articleSchema } from '../../shared/articleMetadata.js';
import { formatPath, formatFromPath } from '../../shared/listings.js';
import { cleanSite, siteDefaults } from '../../shared/site.js';

test('news has its own address and type for search engines', () => {
  assert.deepEqual([formatPath('news'), formatFromPath('/news/')], ['/news', 'news']);
  assert.equal(articleSchema({ format:'news', title:'x' }, 'https://a.test', 'ann', 'Tide')['@type'], 'NewsArticle');
  assert.equal(articleSchema({ format:'guide', title:'x' }, 'https://a.test', 'ann', 'Tide')['@type'], 'BlogPosting');
});

test('trending links and menu lists accept safe values only', () => {
  const clean = change => cleanSite({ ...siteDefaults, ...change });
  assert.deepEqual(clean({ trending:[{ label:' Best of 2026 ', url:' /posts/best ' }, { label:'', url:'' }, { label:'Shop', url:'https://a.test/x' }] }).trending,
    [{ label:'Best of 2026', url:'/posts/best' }, { label:'Shop', url:'https://a.test/x' }]);
  for (const url of ['', '//evil.test', '/\\evil.test', 'javascript:alert(1)', 'http://a.test', 'https://', '/a b', 'posts/x'])
    assert.throws(() => clean({ trending:[{ label:'Link', url }] }), Error, url);
  for (const trending of ['x', [{ label:'', url:'/a' }], [{ label:'x'.repeat(41), url:'/a' }], [null, 5, ...Array(5).fill({ label:'a', url:'/a' })]]) assert.throws(() => clean({ trending }));
  assert.deepEqual(clean({ menuPins:[' GTA 6 ', 'GTA 6', ''] }).menuPins, ['GTA 6']);
  for (const menuHidden of ['GTA 6', [5], Array.from({ length:13 }, (_, n) => 'Game ' + n)]) assert.throws(() => clean({ menuHidden }));
  const { trending, menuPins, menuHidden, ...older } = siteDefaults;
  assert.equal(trending.length + menuPins.length + menuHidden.length, 0);
  assert.equal('trending' in cleanSite(older), false);
});

test('menus list the newest subjects of each format, with pinned first and hidden left out', async t => {
  const day = n => new Date(Date.UTC(2026, 0, n));
  const row = (format, subject, date, more) => ({ _id:{ format, subject, category:'gaming' }, count:1, date:day(date), ...more });
  t.mock.method(Site, 'findOneAndUpdate', (_, change) => ({ lean:async () => ({ ownerEmail:'boss@example.test', ...change.$set }) }));
  t.mock.method(Post, 'aggregate', async () => [row('review','Hollow Tide',1,{ score:6 }), row('review','hollow tide!',5,{ score:8 }), row('review','Storm Lamp',9,{ score:null }),
    row('guide','Hollow Tide',2), row(undefined,undefined,3), { ...row('news','Old Game',4), _id:{ format:'news', subject:'Old Game', category:'nodejs' } },
    ...Array.from({ length:8 }, (_, n) => row('guide','Game ' + n, 10 + n))]);
  await saveSite(siteDefaults);
  let menu = await publicMenu();
  assert.deepEqual(menu.formats, ['news','review','guide','article']);
  assert.deepEqual(menu.topics, ['development','gaming']);
  assert.deepEqual(menu.menus.review, [{ slug:'storm-lamp', name:'Storm Lamp' }, { slug:'hollow-tide', name:'Hollow Tide', score:8 }]);
  assert.deepEqual(menu.menus.article, []);
  assert.deepEqual(menu.menus.guide.map(item => item.slug), ['game-7','game-6','game-5','game-4','game-3','game-2']);
  await saveSite({ ...siteDefaults, menuPins:['HOLLOW TIDE'], menuHidden:['game 7'] });
  menu = await publicMenu();
  assert.deepEqual(menu.menus.guide.map(item => item.slug), ['hollow-tide','game-6','game-5','game-4','game-3','game-2']);
  await saveSite(siteDefaults);
});
