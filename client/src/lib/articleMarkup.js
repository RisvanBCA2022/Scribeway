// Turns stored article HTML into the reader's version: heading links, copy
// buttons, note and spoiler boxes, and checklists that can be ticked.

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

export function articleMarkup(html) {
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
  doc.querySelectorAll('pre').forEach(node => {
    const button = element(doc,'button','copy-code text-action');
    button.type = 'button';
    button.dataset.copyCode = '';
    button.textContent = 'Copy code';
    node.before(button);
  });
  return { html:doc.body.innerHTML, headings, checklists };
}
