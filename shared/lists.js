export const listOrders = { up:'1 first', down:'Countdown to 1', none:'No numbers' };
export const newEntry = 'Name this entry';
const entities = { amp:'&', lt:'<', gt:'>', quot:'"', '#39':"'", apos:"'", nbsp:' ' };
const words = html => html.replace(/<[^>]*>/g, '').replace(/&(#39|\w+);/g, (all, name) => entities[name] ?? all).replace(/\s+/g, ' ').trim();
// A heading that ends with a colon introduces something else.
export const isEntry = name => Boolean(name) && !name.endsWith(':');
export const entryNumber = (index, total, order) => order === 'none' ? null : order === 'down' ? total - index : index + 1;

// The entries of a list, in the order they are written.
export function listEntries(html, order) {
  const names = [...(html || '').matchAll(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/gi)].filter(([, attributes]) => !attributes.includes('box-')).map(match => words(match[2])).filter(isEntry);
  return names.map((name, index) => ({ name, number:entryNumber(index, names.length, order) }));
}
