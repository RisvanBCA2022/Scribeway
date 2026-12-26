import test from 'node:test';
import assert from 'node:assert/strict';
import { articleImages } from '../controllers/mediaLibrary.js';

test('media extraction limits fields, normalizes markup and ignores historical revisions',()=>{
  const src = 'https://example.test/picture.png';
  const items = articleImages([{
    title:'Photo journal',image:src,imageAlt:'Lake',imageCredit:'Team',
    content:'<img src="https://example.test/picture.png"><img src="https://example.test/second.png?a=1&amp;b=2" alt="Lake &amp; sky">',
    previousRevision:{image:'https://example.test/old.png'},
    workingCopy:{content:'<p><img src="https://example.test/pending.jpg"></p>'}
  }]);
  assert.equal(items.length,3);
  assert.deepEqual(items[1],{src,title:'Photo journal',alt:'Lake',credit:'Team'});
  assert.equal(items[2].src,'https://example.test/second.png?a=1&b=2');
  assert.equal(items[2].alt,'Lake & sky');
});

test('media extraction rejects insecure links and embedded user information',()=>{
  const images = articleImages([{title:'Source',image:'http://example.test/a.png',
    content:'<img src="data:,text"><img src="//example.test/foo"><img src="https://name@example.test/bar">'}]);
  assert.deepEqual(images,[]);
});
