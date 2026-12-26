import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSite, siteDefaults } from '../../shared/site.js';
import { Site, isOwnerEmail, loadSite, ownerEmail, publicSite, saveSite } from '../utils/site.js';
import { sessionUser } from '../utils/session.js';

const lean = value => ({ lean:async () => value });

test('site settings accept safe values only', () => {
  assert.deepEqual(cleanSite({ ...siteDefaults, name:'  My \n site ', ownerEmail:'x@example.test', extra:1 }), { ...siteDefaults, name:'My site' });
  for (const change of [{ name:'' }, { name:'x'.repeat(41) }, { name:{} }, { description:' ' }, { about:'x'.repeat(1001) },
    { contactEmail:'nope' }, { contactEmail:'a@b.co?bcc=c@d.co' }, { contactEmail:7 }, { privacyUrl:'http://example.test' },
    { privacyUrl:'javascript:alert(1)' }, { termsUrl:'https://' }, { readership:'true' }])
    assert.throws(() => cleanSite({ ...siteDefaults, ...change }), Error, JSON.stringify(change));
  assert.throws(() => cleanSite(undefined));
});

test('first start copies earlier settings and an incomplete record keeps the owner', async t => {
  const saved = { ...process.env };
  t.after(() => { process.env = saved; });
  Object.assign(process.env, { OWNER_EMAIL:' Boss@Example.test ', VITE_PUBLIC_CONTACT_EMAIL:'desk@example.test', VITE_TERMS_URL:'not a link', READERSHIP_ANALYTICS:'true' });
  let record = null;
  t.mock.method(console, 'warn', () => {});
  t.mock.method(Site, 'findById', () => lean(record));
  t.mock.method(Site, 'create', async value => { record = value; });
  await loadSite();
  assert.deepEqual([record._id, record.ownerEmail, record.contactEmail, record.termsUrl, record.readership], ['main', 'boss@example.test', 'desk@example.test', '', true]);
  assert.equal(isOwnerEmail('BOSS@example.test'), true);
  assert.equal('ownerEmail' in publicSite(), false);

  record = { _id:'main', name:'Kept', ownerEmail:'' };
  await loadSite();
  assert.deepEqual([publicSite().name, ownerEmail()], ['Kept', 'boss@example.test']);
  record = { _id:'main', ownerEmail:'next@example.test' };
  await loadSite();
  assert.equal(sessionUser({ email:'boss@example.test' }, true).isAdmin, false);
  assert.equal(sessionUser({ email:'next@example.test' }, true).isAdmin, true);
  assert.equal(sessionUser({ email:'next@example.test' }, false).isAdmin, false);

  let update;
  t.mock.method(Site, 'findOneAndUpdate', (_, change) => { update = change; return lean({ ...record, ...change.$set }); });
  await saveSite({ ...siteDefaults, name:'New name', ownerEmail:'thief@example.test' });
  assert.equal('ownerEmail' in update.$set, false);
  assert.deepEqual([publicSite().name, ownerEmail()], ['New name', 'next@example.test']);
});
