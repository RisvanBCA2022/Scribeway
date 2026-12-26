export const siteLimits = { name:40, description:200, about:1000, scoring:3000 };
const required = ['name','description','about'];
export const siteDefaults = {
  name:'Scribeway',
  description:'Independent reviews, tutorials, essays and practical guides from Scribeway creators.',
  about:'Scribeway publishes independent reviews, practical guides, tutorials, stories and essays. Readers can follow a byline to discover more work by the same creator.',
  scoring:'', contactEmail:'', privacyUrl:'', termsUrl:'', readership:false, imageStorage:'firebase', trending:[], menuPins:[], menuHidden:[],
};
export const trendingLimit = 6;
export const menuNameLimit = 12;
export const imageStorages = { cloudinary:'Cloudinary', firebase:'Firebase Storage' };

// The public scoring page, or null until the owner has written one.
export function scoringPage(site) {
  if (!site.scoring) return null;
  const text = site.scoring.replace(/\s+/g, ' ');
  return { path:'/how-we-score', title:'How we score', description:text.length > 160 ? text.slice(0, 157).trimEnd() + '...' : text };
}
const labels = { name:'site name', description:'short description', about:'About text' };

// A page on this site, or a full https address elsewhere.
function trendingLinks(rows) {
  if (!Array.isArray(rows) || rows.length > trendingLimit) throw Error('Add up to ' + trendingLimit + ' trending links.');
  return rows.map(row => ({ label:typeof row?.label === 'string' ? row.label.trim() : '', url:typeof row?.url === 'string' ? row.url.trim() : '' }))
    .filter(({ label, url }) => label || url).map(({ label, url }) => {
      if (!label || label.length > 40) throw Error('Give each trending link a short name of up to 40 characters.');
      if (url.length > 500 || /[\s\\]/.test(url) || !(/^\/(?!\/)/.test(url) || (/^https:\/\//i.test(url) && URL.canParse(url))))
        throw Error('The trending link “' + label + '” needs an address that starts with / or https://.');
      return { label, url };
    });
}

// Returns the settings a visitor may see, or throws with a message for the form.
export function cleanSite(input) {
  const site = {};
  for (const key of required) {
    const max = siteLimits[key];
    const value = typeof input?.[key] === 'string' ? input[key].trim() : '';
    if (!value || value.length > max) throw Error('Enter a ' + labels[key] + ' of 1 to ' + max + ' characters.');
    site[key] = key === 'about' ? value : value.replace(/\s+/g, ' ');
  }
  if (input.scoring !== undefined) {
    if (typeof input.scoring !== 'string' || input.scoring.trim().length > siteLimits.scoring)
      throw Error('Keep the scoring text to ' + siteLimits.scoring + ' characters.');
    site.scoring = input.scoring.trim();
  }
  site.contactEmail = input.contactEmail ?? '';
  if (typeof site.contactEmail !== 'string' || (site.contactEmail && !/^[^\s@?&]{1,64}@[^\s@?&]+\.[^\s@?&]+$/.test(site.contactEmail)) || site.contactEmail.length > 254)
    throw Error('Enter a valid contact email, or leave it empty.');
  for (const key of ['privacyUrl', 'termsUrl']) {
    site[key] = input[key] ?? '';
    if (typeof site[key] !== 'string' || site[key].length > 500 || (site[key] && (!/^https:\/\/\S+$/i.test(site[key]) || !URL.canParse(site[key]))))
      throw Error('Policy links must start with https://, or be empty.');
  }
  if (typeof input.readership !== 'boolean') throw Error('Choose whether to measure readership.');
  site.readership = input.readership;
  if (input.trending !== undefined) site.trending = trendingLinks(input.trending);
  for (const key of ['menuPins', 'menuHidden']) if (input[key] !== undefined) {
    if (!Array.isArray(input[key]) || input[key].some(name => typeof name !== 'string' || name.trim().length > 100)) throw Error('Write one subject on each line.');
    site[key] = [...new Set(input[key].map(name => name.trim()).filter(Boolean))];
    if (site[key].length > menuNameLimit) throw Error('Choose up to ' + menuNameLimit + ' subjects for each menu list.');
  }
  if (input.imageStorage !== undefined) {
    if (typeof input.imageStorage !== 'string' || !Object.hasOwn(imageStorages, input.imageStorage)) throw Error('Choose where to store images.');
    site.imageStorage = input.imageStorage;
  }
  return site;
}
