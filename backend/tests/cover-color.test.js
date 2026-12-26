import test from 'node:test';
import assert from 'node:assert/strict';
import Post from '../models/postModel.js';
import { Activity } from '../controllers/activity.js';
import { createpost } from '../controllers/postController.js';
import { contrast, coverColors, mainColor, toHex, toHsl } from '../../shared/coverColor.js';

const picture = (...groups) => groups.flatMap(([count, ...rgb]) => Array.from({ length:count }, () => [...rgb, 255]).flat());

test('the main colour ignores sky, shadow and grey', () => {
  const [hue] = toHsl(...[1, 3, 5].map(at => parseInt(mainColor(picture([600, 245, 246, 250], [300, 8, 8, 10], [100, 20, 170, 160])).slice(at, at + 2), 16)));
  assert.ok(Math.abs(hue - 176) < 6, 'teal wins although it is a tenth of the picture');
  const [red] = toHsl(...[1, 3, 5].map(at => parseInt(mainColor(picture([50, 220, 40, 60], [50, 220, 50, 40])).slice(at, at + 2), 16)));
  assert.ok(red < 12 || red > 348, 'reds on both sides of zero stay red');
  for (const grey of [[], picture([100, 128, 128, 128]), picture([99, 20, 20, 20], [1, 200, 30, 30]), [255, 0, 0, 0]]) assert.equal(mainColor(grey), null);
});

test('every cover colour is readable in every theme', () => {
  for (let hue = 0; hue < 360; hue += 15) for (const saturation of [.4, .75]) {
    const colors = coverColors(toHex(hue, saturation, .55));
    for (const surface of ['#f1f3f6', '#ffffff', '#e8ecf1']) assert.ok(contrast(colors['--cover-light'], surface) >= 4.5, hue + ' on ' + surface);
    for (const surface of ['#14161b', '#20232b', '#26303a', '#313d49', '#3a4754']) assert.ok(contrast(colors['--cover-dark'], surface) >= 4.5, hue + ' on ' + surface);
    assert.ok(contrast('#ffffff', colors['--cover-shade']) > 15);
  }
  for (const value of [undefined, null, '', 'red', '#FFF', '#12345', 'url(x)']) assert.equal(coverColors(value), null);
});

test('only a plain colour can be saved with a cover', async t => {
  t.mock.method(Post.prototype, 'save', async function() { return this; });
  t.mock.method(Activity, 'create', async () => {});
  const user = { id:'111111111111111111111111', role:'admin', isAdmin:true, canPublish:true };
  const send = imageColor => new Promise((resolve, reject) => createpost({ user, body:{ title:'x', content:'<p>x</p>', imageColor } }, { status() { return this; }, json:resolve }, reject));
  assert.equal((await send('#aa5533')).imageColor, '#aa5533');
  assert.equal((await send('')).imageColor, '');
  for (const value of ['red', '#aa5533;background:url(x)', 5, { $gt:'' }]) await assert.rejects(send(value), { statusCode:400 });
});
