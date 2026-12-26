// Turns stored article HTML into the reader's version: heading links, copy
// buttons, note and spoiler boxes, and checklists that can be ticked.

import { entryNumber, isEntry } from '../../../shared/lists.js';
import { subjectSlug } from '../../../shared/subjects.js';
import { videoFrom } from './video';

// A short stable id, so ticks survive reordering and new items.
function itemId(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const tidy = text => text.replace(/\s+/g,' ').trim();
const element = (doc, tag, className) => Object.assign(doc.createElement(tag),{className});

function boxKind(node) {
  const marked = [node,...(/^[UO]L$/.test(node.tagName) ? node.querySelectorAll('li') : [])];
  return ['spoiler','note'].find(kind => marked.some(item => item.classList.contains('box-' + kind)));
}

function groupBoxes(doc) {
  let box, open;
  for (const node of Array.from(doc.body.children)) {
    const kind = boxKind(node);
    if (!kind) { box = null; continue; }
    if (!box || open !== kind) {
      open = kind;
      box = element(doc, kind === 'spoiler' ? 'details' : 'aside', kind + '-box');
      node.before(box);
      if (kind === 'spoiler') {
        const summary = doc.createElement('summary');
        const label = tidy(node.textContent);
        // A first line ending in a colon names the spoiler without giving it away.
        const named = node.tagName === 'P' && label.length > 1 && label.length <= 100 && label.endsWith(':') &&
          node.nextElementSibling && boxKind(node.nextElementSibling) === 'spoiler';
        summary.textContent = named ? 'Spoiler: ' + label.slice(0,-1) : 'Spoiler';
        box.append(summary);
        if (named) { node.remove(); continue; }
      }
    }
    box.append(node);
    for (const item of [node,...node.querySelectorAll('li')]) item.classList.remove('box-note','box-spoiler');
  }
}

function buildChecklists(doc, headings) {
  const lists = [], seen = new Map();
  let heading;
  for (const node of doc.querySelectorAll('h2,h3,li[data-list]')) {
    if (node.tagName !== 'LI') { heading = headings.find(item => item.id === node.id); continue; }
    let root = node.closest('ul,ol');
    while (root.parentElement.closest('ul,ol')) root = root.parentElement.closest('ul,ol');
    let list = lists.find(item => item.root === root);
    if (!list) {
      list = { root, ids:[] };
      lists.push(list);
      root.classList.add('checklist');
    }
    const text = element(doc,'span','check-text');
    text.append(...Array.from(node.childNodes).filter(child => !/^[UO]L$/.test(child.nodeName)));
    const first = Array.from(text.childNodes).find(child => tidy(child.textContent));
    const titled = first?.nodeName === 'STRONG' && tidy(first.textContent) !== tidy(text.textContent);
    if (titled) { first.classList.add('check-title'); text.classList.add('has-title'); }
    const key = tidy((heading?.title || '') + '|' + (titled ? first : text).textContent).toLowerCase();
    const count = (seen.get(key) || 0) + 1;
    seen.set(key,count);
    const id = itemId(count > 1 ? key + '|' + count : key);
    const label = element(doc,'label','check-item');
    const input = doc.createElement('input');
    input.type = 'checkbox';
    input.dataset.check = id;
    input.setAttribute('autocomplete','off');
    label.append(input,text);
    node.prepend(label);
    node.removeAttribute('data-list');
    list.ids.push(id);
    heading?.items.push(id);
  }
  return lists.map(({root,ids},index) => {
    const status = element(doc,'div','check-progress');
    status.dataset.checklist = index;
    const bar = element(doc,'progress','meter');
    bar.max = ids.length;
    bar.setAttribute('value','0');
    bar.setAttribute('aria-label','Checklist progress');
    const count = doc.createElement('span');
    count.textContent = '0 of ' + ids.length + ' done';
    status.append(bar,count);
    root.before(status);
    return ids;
  });
}

function enlargeImages(doc) {
  for (const line of doc.querySelectorAll('p.box-gallery')) {
    const pictures = Array.from(line.children);
    if (pictures.length < 2 || tidy(line.textContent) || pictures.some(node => node.tagName !== 'IMG')) { line.classList.remove('box-gallery'); continue; }
    const gallery = element(doc,'div','gallery');
    gallery.setAttribute('role','group');
    gallery.setAttribute('aria-label','Gallery, ' + pictures.length + ' images');
    gallery.append(...pictures);
    line.replaceWith(gallery);
  }
  for (const image of doc.querySelectorAll('img')) {
    if (image.closest('a,label,button,table,h1,h2,h3,h4,h5,h6')) continue;
    const button = element(doc,'button','zoom');
    button.type = 'button';
    button.dataset.zoom = '';
    button.setAttribute('aria-label','Enlarge image' + (image.alt ? ': ' + image.alt : ''));
    const width = image.getAttribute('width');
    if (/^(33|50)%$/.test(width || '')) { button.style.width = width; image.removeAttribute('width'); button.classList.add('sized'); }
    image.replaceWith(button);
    button.append(image);
  }
}

// A line that holds only a video address becomes a player. Named links stay links.
function addVideos(doc) {
  for (const line of doc.querySelectorAll('p,body > a')) {
    const text = tidy(line.textContent);
    if (!/^https?:\/\/\S+$/.test(text) || line.querySelector('img')) continue;
    const link = line.tagName === 'A' ? line : line.querySelector('a');
    const video = videoFrom(link ? link.getAttribute('href') || '' : text);
    if (!video) continue;
    const figure = element(doc,'figure','video' + (video.tall ? ' tall' : ''));
    if (video.file) {
      const player = Object.assign(doc.createElement('video'),{ controls:true, preload:'metadata', src:video.file });
      player.setAttribute('playsinline','');
      figure.append(player);
    } else {
      const button = element(doc,'button','video-play');
      button.type = 'button';
      button.dataset.video = video.embed;
      button.dataset.name = video.name;
      button.setAttribute('aria-label','Play ' + video.name + ' video');
      if (video.poster) button.style.backgroundImage = 'url("' + video.poster + '")';
      button.append(Object.assign(element(doc,'span','play-mark'),{ textContent:'Play' }));
      figure.append(button);
    }
    const caption = doc.createElement('figcaption');
    caption.append(Object.assign(doc.createElement('a'),{ href:video.page, textContent:video.file ? 'Open the video file' : 'Watch on ' + video.name }));
    figure.append(caption);
    line.replaceWith(figure);
  }
}

// Turns the entries of a list into numbered sections. The first picture under a heading becomes the entry's cover.
function rankEntries(doc, headings, { order, matches = {} }) {
  const entries = Array.from(doc.body.children).filter(node => node.tagName === 'H2' && isEntry(tidy(node.textContent)));
  entries.forEach((heading, index) => {
    const name = tidy(heading.textContent), number = entryNumber(index, entries.length, order);
    const section = element(doc,'section','ranked');
    let next = heading.nextElementSibling;
    heading.before(section);
    const head = element(doc,'div','rank-head'), label = element(doc,'div','rank-name');
    section.append(head);
    if (number !== null) label.append(Object.assign(element(doc,'span','rank-number'),{ textContent:number }));
    label.append(heading);
    while (next && next.tagName !== 'H2') { const following = next.nextElementSibling; section.append(next); next = following; }
    const first = section.children[1], picture = first?.tagName === 'P' && !tidy(first.textContent) && first.children.length === 1 && first.querySelector(':scope > .zoom');
    if (picture) {
      picture.removeAttribute('style'); picture.classList.remove('sized');
      head.classList.add('has-picture');
      head.append(picture);
      first.remove();
    }
    head.append(label);
    const slug = subjectSlug(name), match = Object.hasOwn(matches, slug) && matches[slug];
    if (match) {
      if (typeof match.score === 'number') {
        const ring = element(doc,'p','score-ring');
        ring.dataset.band = match.score >= 8 ? 'high' : match.score >= 6 ? 'middle' : 'low';
        ring.style.setProperty('--score', match.score * 10 + '%');
        ring.append(Object.assign(doc.createElement('strong'),{ textContent:match.score }), Object.assign(element(doc,'span','sr-only'),{ textContent:' out of 10, our score' }));
        head.append(ring);
      }
      const more = element(doc,'p','rank-link');
      more.append(Object.assign(doc.createElement('a'),{ href:'/subjects/' + encodeURIComponent(slug), textContent:(typeof match.score === 'number' ? 'Read our review of ' : 'See our posts about ') + name }));
      section.append(more);
    }
    const outline = headings.find(item => item.id === heading.id);
    if (outline && number !== null) outline.title = number + '. ' + outline.title;
  });
  headings.forEach(item => { item.title = item.title.replace(/:$/,''); });
}

export function articleMarkup(html, list) {
  const doc = new DOMParser().parseFromString(html,'text/html');
  groupBoxes(doc);
  const used = new Set();
  const headings = Array.from(doc.querySelectorAll('h2,h3')).filter(node => !node.closest('.spoiler-box')).map((node,index) => {
    const title = node.textContent.trim();
    const base = 'section-' + (title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'') || index + 1);
    let id = base;
    let suffix = 2;
    while (used.has(id)) id = base + '-' + suffix++;
    used.add(id);
    node.id = id;
    return { id,title,items:[] };
  });
  const checklists = buildChecklists(doc,headings);
  enlargeImages(doc);
  addVideos(doc);
  doc.querySelectorAll('pre').forEach(node => {
    const button = element(doc,'button','copy-code text-action');
    button.type = 'button';
    button.dataset.copyCode = '';
    button.textContent = 'Copy code';
    node.before(button);
  });
  if (list) rankEntries(doc,headings,list);
  return { html:doc.body.innerHTML, headings, checklists };
}
