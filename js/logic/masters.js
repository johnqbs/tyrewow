// Master data (A13) and the one master list editor (A14). One rule for every list: deactivate, never delete,
// so old orders and tyre records keep their names. Every change is written to the Audit log (pages do that).
// Some lists mirror live records instead of holding their own rows: installer shops (the checkout shop list),
// providers (Partners and payouts), delivery options (the A9 private address switch) and templates (A15).
import { catalogueTiles } from './catalogue.js';

export const MASTER_GROUPS = [
  ['catalogue', 'Catalogue', 'What a tyre is'],
  ['stock', 'Stock', 'How a tyre moves through the building'],
  ['sourcing', 'Sourcing and partners', 'Where tyres come from, who keeps them until they sell, and who fits them'],
  ['selling', 'Selling', 'Prices, delivery and tax'],
  ['after', 'After the sale', 'Returns and messages']
];

const HOW_REJECT = ['Turn a reason off instead of deleting it. Past rejections keep their wording.', 'Drag to change the order shown in the driver app.', 'Reasons are for staff only and never shown on the website.'];
const how = (noun, where, last) => [`Turn ${noun} off instead of deleting it. Past records keep their wording.`, `Drag to change the order shown ${where}.`, last].filter(Boolean);

// A13 tiles in board order. desc is the tile text, word for word; intro is the A14 line under the list name.
export const MASTER_DEFS = [
  { id: 'brands', group: 'catalogue', title: 'Brands', desc: 'Logo, display name, active', icon: 'layers', noun: 'brand', intro: 'Every tyre model belongs to one brand. Logos are managed in Catalogue.', how: how('a brand', 'in search and filters', 'A brand with no tyres available is not shown on the website.') },
  { id: 'skus', group: 'catalogue', title: 'Tyre models and SKUs', desc: 'Brand, model, size, tread pattern. Bulk add in Catalogue.', icon: 'box', href: 'admin/catalogue.html' },
  { id: 'sizes', group: 'catalogue', title: 'Sizes', desc: 'Width, profile, rim. Powers search and filters.', icon: 'sliders', noun: 'size', intro: 'Width, profile and rim, as customers search for them.', how: how('a size', 'in the size search', 'New sizes are added here automatically when a SKU with a new size is added in Catalogue.') },
  { id: 'tread-patterns', group: 'catalogue', title: 'Tread patterns', desc: 'Asymmetric, Directional, Non-directional', icon: 'layers', locked: true, noun: 'pattern', intro: 'Matching tyres always share a tread pattern (A9).' },
  { id: 'grades', group: 'catalogue', title: 'Grades', desc: 'A++, A+, A, B, C. Staff only, never shown on the website', icon: 'star', locked: true, noun: 'grade', intro: 'Set at grading (A3). Staff only, never shown on the website. Grades do not set the price.' },
  { id: 'tyre-statuses', group: 'stock', title: 'Tyre statuses', one: 'tyre status', desc: 'In inspection to Fitted, including the provider steps', icon: 'clock', locked: true, noun: 'status', intro: 'The steps every tyre moves through, from inspection to fitted. The system sets them.' },
  { id: 'reject-reasons', group: 'stock', title: 'Reject reasons', desc: 'Used when a tyre is rejected at sourcing, inspection or pickup', icon: 'x', noun: 'reason', nounPlural: 'reasons',
    intro: 'Staff pick one when a tyre is rejected in the driver app, at inspection, or at pickup from a provider.', col: ['Used (last 90 days)', (r) => `${r.used || 0} times`], how: HOW_REJECT },
  { id: 'storage-locations', group: 'stock', title: 'Storage locations', desc: 'Base racks, and bays at provider sites', icon: 'pin', noun: 'location', intro: 'Where a tyre is kept. Staff only, never shown to customers.', col: ['Site', (r) => r.note || ''], how: how('a location', 'when a tyre is stored', 'Locations are staff only and never shown on the website.') },
  { id: 'photo-types', group: 'stock', title: 'Photo types', desc: 'Whole tyre, side wall, tread, date stamp. All 4 required', icon: 'camera', noun: 'photo type', intro: 'The photos taken of every tyre on the grey mat. All 4 are required before a tyre can be listed.' },
  { id: 'sourcing-points', group: 'sourcing', title: 'Sourcing points', desc: 'Retailers and wholesale suppliers', icon: 'pin', noun: 'sourcing point', intro: 'Where tyres come from. Picked in the driver app and kept on the tyre passport.', col: ['Kind', (r) => r.note || ''], how: how('a sourcing point', 'in the driver app', 'Sourcing points are staff only and never shown on the website.') },
  { id: 'installer-shops', group: 'sourcing', title: 'Installer shops', desc: 'Appear in the checkout shop list', icon: 'users', bound: true, noun: 'shop', intro: 'Trade accounts with the Installer role. Active shops appear in the checkout shop list.', col: ['Area', (r) => r.note || ''],
    how: ['Turn a shop off to take it out of the checkout shop list at once. Its past orders keep its name.', 'Add a shop by approving a trade account with the Installer role (Trade accounts).'] },
  { id: 'incentive-tiers', group: 'sourcing', title: 'Monthly incentive tiers', one: 'incentive tier', desc: 'Rate by tyres taken [rates TBC]', icon: 'dollar', noun: 'tier', intro: 'The retailer incentive is a count of tyres taken per retailer per month (A7). The rates are [TBC].', col: ['Rate', (r) => r.note || ''] },
  { id: 'providers', group: 'sourcing', title: 'Providers and sites', one: 'provider', desc: 'Consignment partners, their sites, bays and opening hours', icon: 'pin', isNew: true, bound: true, readOnly: true, noun: 'provider', intro: 'Providers keep listed tyres at their sites until they sell. Manage them in Partners and payouts.', col: ['Site', (r) => r.note || ''],
    how: ['Each provider has a site, bays and opening hours. Their tyres show on the website only after the stock check.', 'Change a provider in Partners and payouts, where their stock and statements are.'] },
  { id: 'payout-rules', group: 'sourcing', title: 'Payout rules', desc: 'Payout per tyre by size group and tread band [TBC]', icon: 'dollar', isNew: true, noun: 'payout rule', intro: 'What a provider earns per tyre sold, by size group and tread band. Amounts are [TBC].', col: ['Payout', (r) => r.note || ''] },
  { id: 'price-lists', group: 'selling', title: 'Price lists and tiers', one: 'price list', desc: 'By size group and tread depth band. Retail, Standard trade, Volume', icon: 'dollar', noun: 'price list', intro: 'Each trade account has one tier. The prices themselves are on Pricing, Deals and rules (A9).', col: ['Used for', (r) => r.note || ''] },
  { id: 'deal-types', group: 'selling', title: 'Deal types', desc: "Today's offer, Clearance, Specials", icon: 'tag', noun: 'deal type', intro: 'Deals show to signed-in trade accounts only, never to retail customers.' },
  { id: 'delivery-options', group: 'selling', title: 'Delivery options and fees', one: 'delivery option', desc: 'Partner tyre shop and private address. [Fees TBC]', icon: 'truck', bound: true, noun: 'option', intro: 'How a retail order reaches the customer. Delivery to a private address is the same switch as on Pricing, Deals and rules.', col: ['Fee', (r) => r.note || ''] },
  { id: 'tax', group: 'selling', title: 'Tax', one: 'tax rate', desc: 'GST 15%, shown as price + GST', icon: 'receipt', noun: 'tax rate', intro: 'Prices are shown as price + GST. The tax invoice shows GST separately.', col: ['Shown as', (r) => r.note || ''] },
  { id: 'payment-methods', group: 'selling', title: 'Payment methods', desc: 'Card at launch, Afterpay [TBC]. Trade credit later', icon: 'card', bound: true, noun: 'payment method', intro: 'Card at launch. Afterpay is a switch on Pricing, Deals and rules [TBC]. Trade credit later.', col: ['When', (r) => r.note || ''] },
  { id: 'return-reasons', group: 'after', title: 'Return reasons', desc: 'Customer picks one when reporting a problem', icon: 'undo', noun: 'reason', nounPlural: 'reasons', intro: 'The choices on Report a problem (C8). Customers see the active ones, in this order.', how: how('a reason', 'on Report a problem', 'Fault-free tyres cannot be returned, whichever reason is picked.') },
  { id: 'claim-outcomes', group: 'after', title: 'Claim outcomes', desc: 'Replace, refund, decline, ask for tyre back', icon: 'check', noun: 'outcome', intro: 'Staff pick one when deciding a claim (A10).' },
  { id: 'couriers', group: 'after', title: 'Couriers', desc: 'Used on dispatch and tracking', icon: 'truck', noun: 'courier', intro: 'Picked when an order is marked dispatched (A5).', col: ['Used for', (r) => r.note || ''] },
  { id: 'templates', group: 'after', title: 'Email and text templates', desc: 'In Settings and templates', icon: 'mail', href: 'admin/settings.html?section=templates' }
];
/** "reject reason", "brand": one item of the list, for the Audit log. */
export const oneOf = (d) => d.one || d.title.toLowerCase().replace(/s$/, '');
export const defOf = (id) => MASTER_DEFS.find((d) => d.id === id) || null;
export const editorLists = () => MASTER_DEFS.filter((d) => !d.href);

const str = (v) => String(v == null ? '' : v).trim();
const lists = (state) => state.masterLists || (state.masterLists = {});

/** The rows of a list, live where the list mirrors other records. Each row: { name, active, note?, used?, isNew?, readOnly? }. */
export function listRows(state, id) {
  if (id === 'installer-shops') return state.shops.map((s) => ({ name: s.name, active: s.active !== false, note: s.area, key: s.id }));
  if (id === 'providers') return state.providers.map((p) => { const site = (state.sourcingSites || []).find((x) => x.providerId === p.id);
    return { name: p.name, active: true, note: `${p.area} · ${site ? site.bays.length : 0} bays · ${p.hours}`, key: p.id, readOnly: true }; });
  if (id === 'delivery-options') return [
    { name: 'Partner tyre shop', active: true, note: '[Fees TBC]', readOnly: true },
    { name: 'Private address', active: state.settings.privateDelivery !== false, note: '[Fees TBC]', setting: 'privateDelivery' }];
  if (id === 'payment-methods') return [{ name: 'Card', active: true, note: 'At launch', readOnly: true }];
  return lists(state)[id] || [];
}
/** The count on the A13 tile and in the A14 list menu. */
export function listCount(state, id) {
  if (id === 'skus') return catalogueTiles(state).skus;
  if (id === 'brands') return catalogueTiles(state).brands;
  if (id === 'templates') return (state.templates || []).length;
  return listRows(state, id).length + ((state.masterExtra || {})[id] || 0);
}
export const activeNames = (state, id) => listRows(state, id).filter((r) => r.active !== false).map((r) => r.name);

const canChange = (id) => { const d = defOf(id); return d && !d.href && !d.locked; };
export function nameError(state, id, name, exceptIndex = -1) {
  const n = str(name);
  const d = defOf(id);
  if (!n) return `Enter the ${d ? d.noun : 'name'}.`;
  if (n.length > 80) return 'Keep it under 80 characters.';
  if (listRows(state, id).some((r, i) => i !== exceptIndex && r.name.toLowerCase() === n.toLowerCase())) return 'This is already on the list.';
  return '';
}
/** "Add a reason" (or brand, size...): added at the end, active. */
export function addItem(state, id, name, now) {
  const d = defOf(id);
  if (!canChange(id) || d.bound) return { error: 'Items on this list are added elsewhere.' };
  const error = nameError(state, id, name);
  if (error) return { error };
  const row = { name: str(name), active: true, addedAt: now };
  if (id === 'reject-reasons') row.used = 0;
  (lists(state)[id] = lists(state)[id] || []).push(row);
  return { row };
}
/** Rename: past records keep the wording they were saved with. */
export function renameItem(state, id, index, name) {
  const d = defOf(id);
  const rows = lists(state)[id];
  if (!canChange(id) || d.bound || !rows || !rows[index]) return { error: 'This item cannot be renamed here.' };
  const error = nameError(state, id, name, index);
  if (error) return { error };
  const from = rows[index].name;
  rows[index].name = str(name);
  return { from, to: rows[index].name };
}
/** Turn an item on or off. Never deletes. For mirrored lists this changes the live record. */
export function setActive(state, id, index, on) {
  if (!canChange(id)) return { error: 'This list is locked by policy.' };
  if (id === 'installer-shops') { const s = state.shops[index]; if (!s) return { error: 'Not found.' }; s.active = !!on; return { row: { name: s.name, active: s.active } }; }
  if (id === 'delivery-options') { if (index !== 1) return { error: 'Delivery to a partner tyre shop is always on.' }; state.settings.privateDelivery = !!on; return { row: { name: 'Private address', active: !!on } }; }
  const rows = lists(state)[id];
  if (!rows || !rows[index] || defOf(id).readOnly) return { error: 'Not found.' };
  if (!on && rows.filter((r) => r.active !== false).length === 1) return { error: 'Keep at least one item on, so staff always have a choice.' };
  rows[index].active = !!on;
  return { row: rows[index] };
}
/** Drag to reorder (or the arrow keys on the handle). */
export function moveItem(state, id, from, to) {
  const rows = lists(state)[id];
  if (!canChange(id) || defOf(id).bound || !rows) return false;
  if (from < 0 || from >= rows.length || to < 0 || to >= rows.length || from === to) return false;
  const [r] = rows.splice(from, 1);
  rows.splice(to, 0, r);
  return true;
}

// ---------- CSV import and export ----------
const cells = (line) => line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
const yes = (v) => !/^(no|n|false|0|off|inactive)$/i.test(str(v));
/** "Upload a CSV, see what will change, then confirm. Errors are listed row by row." Column 1 is the name, column 2 (optional) Active. */
export function previewImport(state, id, text) {
  const out = { add: [], turnOn: [], turnOff: [], same: 0, errors: [] };
  if (!canChange(id) || defOf(id).bound) { out.errors.push({ line: 0, msg: 'This list cannot be imported. ' + (defOf(id) && defOf(id).locked ? 'It is locked by policy.' : 'Its items are added elsewhere.') }); return out; }
  const rows = listRows(state, id);
  const seen = new Set();
  String(text || '').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const c = cells(line);
    if (i === 0 && /^(name|reason|brand|size|item)$/i.test(c[0])) return; // header
    const name = c[0];
    const n = i + 1;
    if (!name) { out.errors.push({ line: n, msg: 'The name is empty.' }); return; }
    if (name.length > 80) { out.errors.push({ line: n, msg: 'The name is over 80 characters.' }); return; }
    if (seen.has(name.toLowerCase())) { out.errors.push({ line: n, msg: `"${name}" is in the file twice.` }); return; }
    seen.add(name.toLowerCase());
    const active = c.length > 1 ? yes(c[1]) : true;
    const ix = rows.findIndex((r) => r.name.toLowerCase() === name.toLowerCase());
    if (ix < 0) out.add.push({ name, active });
    else if (rows[ix].active !== false && !active) out.turnOff.push({ index: ix, name: rows[ix].name });
    else if (rows[ix].active === false && active) out.turnOn.push({ index: ix, name: rows[ix].name });
    else out.same++;
  });
  return out;
}
export function applyImport(state, id, preview, now) {
  if (!canChange(id) || defOf(id).bound || preview.errors.length) return null;
  const rows = (lists(state)[id] = lists(state)[id] || []);
  preview.turnOn.forEach((r) => { rows[r.index].active = true; });
  preview.turnOff.forEach((r) => { rows[r.index].active = false; });
  preview.add.forEach((r) => rows.push(Object.assign({ name: r.name, active: r.active, addedAt: now }, id === 'reject-reasons' ? { used: 0 } : {})));
  return { added: preview.add.length, on: preview.turnOn.length, off: preview.turnOff.length };
}
const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
export function exportCsv(state, id) {
  const d = defOf(id);
  const head = ['Name', 'Active'].concat(d && d.col ? [d.col[0]] : []);
  return [head.join(',')].concat(listRows(state, id).map((r) => [r.name, r.active !== false ? 'Yes' : 'No'].concat(d && d.col ? [d.col[1](r)] : []).map(q).join(','))).join('\n') + '\n';
}

/** A14 "Recent changes": the audit entries for this list, newest first. */
export const recentChanges = (state, id, n = 5) => state.audit.filter((a) => a.ref === id).slice(0, n)
  .map((a) => ({ text: a.short || (a.detail ? `${a.what}: ${a.detail}` : a.what), who: a.who, at: a.at }));
