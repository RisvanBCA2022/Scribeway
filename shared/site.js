export const siteLimits = { name:40, description:200, about:1000 };
export const siteDefaults = {
  name:'Scribeway',
  description:'Independent reviews, tutorials, essays and practical guides from Scribeway creators.',
  about:'Scribeway publishes independent reviews, practical guides, tutorials, stories and essays. Readers can follow a byline to discover more work by the same creator.',
  contactEmail:'', privacyUrl:'', termsUrl:'', readership:false,
};
const labels = { name:'site name', description:'short description', about:'About text' };

// Returns the settings a visitor may see, or throws with a message for the form.
export function cleanSite(input) {
  const site = {};
  for (const [key, max] of Object.entries(siteLimits)) {
    const value = typeof input?.[key] === 'string' ? input[key].trim() : '';
    if (!value || value.length > max) throw Error('Enter a ' + labels[key] + ' of 1 to ' + max + ' characters.');
    site[key] = key === 'about' ? value : value.replace(/\s+/g, ' ');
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
  return site;
}
