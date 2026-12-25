import test from 'node:test';
import assert from 'node:assert/strict';
import { seriesFields } from '../utils/series.js';
import { releasePage } from '../controllers/discovery.js';
import { publishedArticles } from '../utils/publication.js';

test('series keys are canonical and cannot be chosen separately from the display name',()=>{
  assert.deepEqual(seriesFields({name:'  Winter   Walks ',part:2,key:'other'}),
    {name:'Winter Walks',key:'winter walks',part:2});
  assert.equal(seriesFields(null),null);
  for (const part of [null,0,1.5,'1',10000]) {
    assert.throws(()=>seriesFields({name:'Series',part}),{statusCode:400});
  }
  for (const name of ['   ',{},'A'.repeat(81)]) {
    assert.throws(()=>seriesFields({name,part:1}),{statusCode:400});
  }
});

test('date pagination rejects invalid cursor data and ambiguous offsets',()=>{
  const cursor = '123-000000000000000000000001';
  for (const invalid of ['bad',{},[cursor],'1-unknown']) {
    assert.throws(()=>releasePage(publishedArticles,-1,0,9,invalid),{statusCode:400});
  }
  assert.throws(()=>releasePage(publishedArticles,-1,1,9,cursor),{statusCode:400});
  assert.doesNotThrow(()=>releasePage(publishedArticles,1,0,9,cursor));
});
