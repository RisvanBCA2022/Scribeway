import mongoose from 'mongoose';
import { cleanPolicy, policyKeys } from '../../shared/policies.js';
import { cleanSite, siteDefaults } from '../../shared/site.js';

// Only used to create the record on first start, or if its owner is missing.
const firstOwner = () => (process.env.OWNER_EMAIL || 'mohammedrisvan16@gmail.com').trim().toLowerCase();

const siteSchema = new mongoose.Schema({
  _id:String, ownerEmail:String, name:String, description:String, about:String, scoring:String,
  contactEmail:String, privacyUrl:String, termsUrl:String, readership:Boolean, imageStorage:String,
  trending:{ type:[new mongoose.Schema({ label:String, url:String }, { _id:false })], default:undefined },
  menuPins:{ type:[String], default:undefined }, menuHidden:{ type:[String], default:undefined },
  policies:{ type:new mongoose.Schema({ privacy:String, terms:String, updatedAt:Date }, { _id:false }), default:undefined },
}, { timestamps:true, versionKey:false });
export const Site = mongoose.model('Site', siteSchema);

function firstSettings() {
  const site = { ...siteDefaults };
  const earlier = { contactEmail:process.env.VITE_PUBLIC_CONTACT_EMAIL, privacyUrl:process.env.VITE_PRIVACY_URL,
    termsUrl:process.env.VITE_TERMS_URL, readership:process.env.READERSHIP_ANALYTICS === 'true' };
  for (const [key, value] of Object.entries(earlier)) {
    if (!value) continue;
    try { Object.assign(site, cleanSite({ ...site, [key]:value })); }
    catch { console.warn('Skipped an invalid site setting from the environment: ' + key); }
  }
  return { ...site, ownerEmail:firstOwner() };
}

let current;
const settings = () => current ??= firstSettings();
export const ownerEmail = () => settings().ownerEmail;
export const isOwnerEmail = email => typeof email === 'string' && email.toLowerCase() === ownerEmail();
// Never includes the owner's email, because this reaches every visitor.
export const publicSite = () => ({ ...Object.fromEntries(Object.keys(siteDefaults).map(key => [key, settings()[key]])),
  ...Object.fromEntries(policyKeys.map(key => [key + 'Page', Boolean(policyText(key))])) });
export const policyText = key => settings().policies?.[key] || '';

function use(record) {
  const first = firstSettings();
  const saved = Object.fromEntries(Object.entries(record || {}).filter(([, value]) => value !== undefined && value !== null));
  current = { ...first, ...saved, ownerEmail:record?.ownerEmail?.trim().toLowerCase() || first.ownerEmail };
}

export async function loadSite() {
  let record = await Site.findById('main').lean();
  if (!record) {
    try { await Site.create({ _id:'main', ...firstSettings() }); }
    catch (error) { if (error.code !== 11000) throw error; }
    record = await Site.findById('main').lean();
  }
  use(record);
}

export async function saveSite(input) {
  const record = await Site.findOneAndUpdate({ _id:'main' }, { $set:cleanSite(input), $setOnInsert:{ ownerEmail:ownerEmail() } },
    { upsert:true, returnDocument:'after' }).lean();
  use(record);
  return publicSite();
}

export async function savePolicies(input) {
  const policies = Object.fromEntries(policyKeys.map(key => ['policies.' + key, cleanPolicy(input?.[key])]));
  const record = await Site.findOneAndUpdate({ _id:'main' }, { $set:policies, $setOnInsert:{ ownerEmail:ownerEmail() } },
    { upsert:true, returnDocument:'after' }).lean();
  use(record);
}
