export const policyLimit = 20000;
export const policyTitles = { privacy:'Privacy policy', terms:'Terms of use' };
export const policyKeys = Object.keys(policyTitles);
// The site's own page, or the owner's outside link when there is no page.
export const policyLink = (site, key) => site[key + 'Page'] ? { to:'/' + key } : site[key + 'Url'] ? { href:site[key + 'Url'] } : null;

// Returns tidy text, or throws with a message for the form.
export function cleanPolicy(value) {
  if (typeof value !== 'string' || value.length > policyLimit) throw Error('Keep this page to ' + policyLimit.toLocaleString('en') + ' characters.');
  const text = value.replace(/\r\n?/g, '\n').trim();
  const missing = /\[[A-Z][A-Z ]+\]/.exec(text);
  if (missing) throw Error('Replace ' + missing[0] + ' with your own details first.');
  return text;
}
// A line starting with "## " is a heading. Everything else is a paragraph.
export const policyBlocks = text => text.split(/\n{2,}|\n(?=## )|(?<=^## .*)\n/m).map(part => part.trim()).filter(Boolean)
  .map(part => part.startsWith('## ') ? { heading:part.slice(3).trim() } : { text:part });

const contact = site => site.contactEmail || '[CONTACT EMAIL]';
export const policyDrafts = {
  privacy:site => `This page explains what ${site.name} keeps about you and why. It applies from [START DATE]. ${site.name} is run by [YOUR NAME], based in [YOUR COUNTRY].

## Reading without an account
You can read everything without an account. Your reading settings, interests and guide progress are kept in your own browser.

## If you create an account
We keep your username, email address, profile picture, short bio and, if you use one, a protected form of your password. If you sign in with Google, Google shares your name, email address and picture with us. We also keep your comments, likes, reading list, guide progress, interests and reading settings.
Other people can see your username, picture, bio and comments. They cannot see your email address.

## Cookies
One cookie keeps you signed in for up to 24 hours. We do not use advertising cookies.

## Counting visits
When visit counting is on, we count article visits with a random number that is not linked to you or stored in a cookie. Visit records are deleted after about 31 days. We skip this if your browser sends Do Not Track or Global Privacy Control.

## Services we use
Render runs the site and MongoDB stores its data. Firebase, from Google, handles Google sign-in. Cloudinary or Firebase stores uploaded images. Google Fonts supplies the typefaces. Resend may send password emails. Articles can show pictures and videos from other sites, including YouTube and Vimeo. These services can see your internet address when your browser contacts them.

## How long we keep things
Notifications and activity records are deleted after 90 days. Account details stay until the account is deleted. Deleting your account does not delete your comments. You can delete those first, or ask us to.

## Your choices
You can change your details, delete your comments or delete your account from your dashboard. To ask for a copy of your data, a correction or its removal, write to ${contact(site)}.

## Changes
We will update this page when something changes and show the new date at the top.`,
  terms:site => `These terms apply when you use ${site.name}. They apply from [START DATE]. ${site.name} is run by [YOUR NAME], based in [YOUR COUNTRY].

## Using the site
You may read and share links to our articles freely. Please ask before republishing a whole article or its pictures.

## Your account
Keep your password private and use your own details. You must be at least [MINIMUM AGE] years old to create an account.

## Comments
You stay the owner of what you write, and you allow us to show it on this site. Do not post anything illegal, hateful, threatening, private about someone else, or meant as advertising. We may remove comments or close accounts that break these rules.

## Writers
Writers keep ownership of their articles and allow us to publish them here. Only submit work and pictures that you have the right to use. We may edit, decline or remove articles.

## Reviews and guides
Reviews are the writer's own opinion. Guides are written with care, but we cannot promise that they are free of mistakes or fit your situation.

## Links and other sites
We link to other sites and show videos from them. We are not responsible for what they contain.

## Responsibility
The site is provided as it is. As far as the law allows, we are not responsible for losses that come from using it.

## Law and contact
The law of [YOUR COUNTRY] applies. Questions, complaints and removal requests can be sent to ${contact(site)}.

## Changes
We may update these terms and will show the new date at the top.`,
};
