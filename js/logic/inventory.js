// Inventory (A4): every tyre by serial with owner, location, status and price; filters, bulk actions and the
// tyre record with its history (BRIEF.md "Mock data: Tyre"; requirements 18 Dec, A4 statuses).
import { priceOf } from './pricing.js';
import { stockCheckDue } from './providers.js';
import { orderById } from './orders.js';
import { DAY, MINUTE, startOfDay } from './time.js';
import { dateShort, dateFull, time, plural, dayShort } from '../ui/format.js';

export const STATUS_CHIPS = [
  ['all', 'All', null],
  ['in-inspection', 'In inspection', ['in-inspection', 'processing']],
  ['available', 'Available', ['available']],
  ['held', 'Held', ['held']],
  ['payment-pending', 'Payment pending', ['payment-pending']],
  ['to-supply', 'Sold, to supply', ['sold', 'awaiting-provider', 'set-aside', 'collected', 'packed', 'not-found']],
  ['dispatched', 'Dispatched', ['dispatched']],
  ['hidden', 'Hidden', ['hidden']],
  ['withdrawn', 'Withdrawn', ['withdrawn']]
];
// The rows the A4 board shows first, in its order; every other tyre follows, newest serial first.
const BOARD_ORDER = ['TW-000842', 'TW-000812', 'TW-000811', 'TW-000810', 'TW-000851', 'TW-000795', 'TW-000820', 'TW-000805', 'TW-000807', 'TW-000813'];

const modelOf = (state, t) => state.catalogue.find((m) => m.id === t.modelId);
const providerOf = (state, id) => state.providers.find((p) => p.id === id);

/** Filter the inventory: status chip, location (all, base, site), owner (all, tyrewow, consignment), size, brand and a search. */
export function inventoryRows(state, { status = 'all', location = 'all', owner = 'all', size = '', brand = '', q = '' } = {}) {
  const chip = STATUS_CHIPS.find(([k]) => k === status);
  const query = String(q || '').trim().toLowerCase();
  const rows = state.tyres.filter((t) => {
    if (chip && chip[2] && !chip[2].includes(t.status)) return false;
    if (location === 'base' && t.location !== 'base') return false;
    if (location === 'site' && t.location !== 'site') return false;
    if (owner !== 'all' && t.owner !== owner) return false;
    const m = modelOf(state, t);
    if (size && m && `${m.width}/${m.profile}R${m.rim}` !== size) return false;
    if (brand && m && m.brand !== brand) return false;
    if (query) {
      const hay = [t.serial, t.orderId, m && m.brand, m && m.model, m && `${m.width}/${m.profile}R${m.rim}`, (providerOf(state, t.providerId) || {}).name, t.bay].join(' ').toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
  const rank = (t) => { const i = BOARD_ORDER.indexOf(t.serial); return i >= 0 ? i : t.background ? 2000 : 1000; };
  return rows.sort((a, b) => rank(a) - rank(b) || (b.serial > a.serial ? 1 : -1));
}
export function chipCounts(state, opts = {}) {
  return Object.fromEntries(STATUS_CHIPS.map(([k]) => [k, inventoryRows(state, Object.assign({}, opts, { status: k })).length]));
}
export const sizesIn = (state) => [...new Set(state.catalogue.map((m) => `${m.width}/${m.profile}R${m.rim}`))].sort();
export const brandsIn = (state) => [...new Set(state.catalogue.map((m) => m.brand))].sort();

/** The status badge and the line under it, as staff see it. */
export function tyreStatus(state, t, now) {
  const o = t.orderId ? `Order ${t.orderId}` : '';
  switch (t.status) {
    case 'in-inspection': return { label: 'In inspection', cls: 'b-grey', sub: t.sourcedAt && startOfDay(t.sourcedAt) === startOfDay(now) ? "From today's run" : t.sourcedAt ? 'Since ' + dateShort(t.sourcedAt) : '' };
    case 'processing': return { label: 'Processing photos', cls: 'b-grey', sub: 'On sale in a few seconds' };
    case 'available': {
      const days = t.location === 'site' && t.listedAt ? Math.floor((now - t.listedAt) / DAY) : 0;
      return { label: 'Available', cls: 'b-green', sub: days > state.settings.reinspectDays ? `Re-inspect: listed ${days} days` : t.reinspectOn ? `Re-check on ${dayShort(t.reinspectOn)}` : '' };
    }
    case 'held': return { label: 'Held', cls: 'b-amber', sub: t.holdUntil ? `In a cart, ${Math.max(0, Math.ceil((t.holdUntil - now) / MINUTE))} min left` : 'In a cart' };
    case 'payment-pending': return { label: 'Payment pending', cls: 'b-amber', sub: t.holdUntil ? `Paying, ${Math.max(0, Math.ceil((t.holdUntil - now) / MINUTE))} min left` : 'Paying' };
    case 'sold': return { label: 'Sold', cls: 'b-navy', sub: o };
    case 'awaiting-provider': return { label: 'Awaiting provider', cls: 'b-red', sub: `${o}${t.setAsideBy ? ', due ' + time(t.setAsideBy) : ''}` };
    case 'set-aside': return { label: 'Set aside', cls: 'b-blue', sub: o };
    case 'collected': return { label: 'Collected', cls: 'b-green', sub: o };
    case 'packed': return { label: 'Packed', cls: 'b-green', sub: o };
    case 'dispatched': return { label: 'Dispatched', cls: 'b-grey', sub: o };
    case 'delivered': return { label: 'Delivered', cls: 'b-grey', sub: o };
    case 'fitted': return { label: 'Fitted', cls: 'b-grey', sub: o };
    case 'returned': return { label: 'Returned', cls: 'b-grey', sub: 'Faulty, returned by the customer' };
    case 'not-found': return { label: 'Not found', cls: 'b-red', sub: o };
    case 'hidden': {
      const p = providerOf(state, t.providerId);
      const late = p ? Math.max(0, Math.floor((now - stockCheckDue(state, p)) / DAY)) : 0;
      return { label: 'Hidden: not confirmed', cls: 'b-red', sub: `Stock check ${late ? plural(late, 'day') + ' late' : 'late'}` };
    }
    case 'withdrawn': return { label: 'Withdrawn', cls: 'b-grey', sub: t.rejectReason || '' };
    default: return { label: t.status, cls: 'b-grey', sub: '' };
  }
}

/** Where the tyre is kept: the base and its rack, or the provider site and bay. */
export function locationOf(state, t) {
  if (t.location === 'site') { const p = providerOf(state, t.providerId); return { base: false, name: p ? p.name : 'Provider site', bay: t.bay }; }
  return { base: true, name: 'Base', bay: t.bay };
}
export const ownerLabel = (t) => (t.owner === 'consignment' ? 'Consignment' : 'Tyrewow');
export const retailPrice = (state, t) => (['in-inspection', 'processing'].includes(t.status) ? null : priceOf(state, t));

/** The tyre's history (A4 tyre record): what has happened, then the steps still to come. */
export function tyreHistory(state, t) {
  const site = t.location === 'site' || t.owner === 'consignment' && t.providerId && t.status !== 'available';
  const p = providerOf(state, t.providerId);
  const o = t.orderId ? orderById(state, t.orderId) : null;
  const out = [];
  const listedBy = t.listedBy || 'Tama Rua';
  if (t.location === 'site' || t.setAsideAt || t.collectedAt) out.push({ label: `Listed at ${p ? p.name : 'the provider site'}`, sub: `${dateShort(t.listedAt || t.sourcedAt)}, ${listedBy} with the driver app. 4 photos, serial tag fitted.`, done: true });
  else if (t.status === 'in-inspection') out.push({ label: 'Received at the base', sub: `${dateShort(t.sourcedAt)}, from ${t.sourcePoint || 'a sourcing run'}. Waiting for receiving and grading.`, done: true });
  else out.push({ label: 'Graded and listed at the base', sub: `${dateShort(t.listedAt || t.sourcedAt)}. Sourced from ${t.sourcePoint || 'a sourcing run'}.`, done: true });
  if (t.status === 'in-inspection') { out.push({ label: 'Set Available', sub: 'After every check on Receiving and grading passes.', done: false }); return out; }
  if (t.soldAt && o) out.push({ label: `Sold in order ${o.id}`, sub: `${dateShort(t.soldAt)}, ${time(t.soldAt)}.${o.lines.some((l) => l.serial === t.serial && l.source !== 'base') ? ' Provider told by text, email and portal.' : ''}`, done: true });
  else out.push({ label: 'Sold', sub: 'When a customer or trade account pays for it.', done: false });
  const viaProvider = o && o.lines.some((l) => l.serial === t.serial && l.source !== 'base');
  if (viaProvider) {
    out.push({ label: 'Set aside by the provider', sub: t.setAsideAt ? `${dateShort(t.setAsideAt)}, ${time(t.setAsideAt)}.` : t.status === 'not-found' ? 'The provider could not find it.' : `Within ${state.settings.setAsideHours} working hours of the sale.`, done: !!t.setAsideAt, warn: t.status === 'not-found' });
    out.push({ label: 'Collected', sub: t.collectedAt ? `${dateShort(t.collectedAt)}, ${time(t.collectedAt)}. Payout line created.` : 'Driver scans the tag and checks the photos. The payout line is created here.', done: !!t.collectedAt });
  }
  const later = ['packed', 'dispatched', 'delivered', 'fitted'].indexOf(t.status);
  out.push({ label: 'Packed, dispatched, fitted', sub: later >= 0 ? `Now ${t.status}.` : 'As for any order.', done: t.status === 'fitted' || t.status === 'delivered', now: later >= 0 && later < 3 });
  const cur = out.findIndex((x) => !x.done);
  if (cur >= 0 && !out.some((x) => x.now)) out[cur].now = true;
  return out;
}

/** The facts on the tyre record. Payout and trade price stay placeholders until the client sets them. */
export function recordFacts(state, t, now) {
  const p = providerOf(state, t.providerId);
  const loc = locationOf(state, t);
  const facts = [
    ['Owner', t.owner === 'consignment' ? `${p ? p.name : 'Provider'} (consignment)` : 'Tyrewow (bought)'],
    ['Location', loc.base ? `Base, ${loc.bay}` : `${loc.name}, ${loc.bay}`],
    ['Listed', t.status === 'in-inspection' ? 'Not yet' : `${dateFull(t.listedAt || t.sourcedAt)}, ${t.location === 'site' ? 'at the site' : 'at the base'}`]
  ];
  if (t.location === 'site' && p) facts.push(['Last confirmed', `${dateFull(t.confirmedAt || p.lastCheck)} (next by ${dateShort(stockCheckDue(state, p))})`]);
  else facts.push(['Sourced', `${dateFull(t.sourcedAt)}${t.sourcePoint ? ', ' + t.sourcePoint : ''}`]);
  if (t.owner === 'consignment') {
    const paid = state.payoutLines.some((l) => l.serial === t.serial);
    facts.push(['Agreed payout', '$[payout], fixed at listing']);
    facts.push(['Payout status', t.status === 'withdrawn' ? 'No payout' : paid || t.collectedAt ? 'Earned at collection' : t.location === 'site' ? 'Due at collection' : 'Due when paid for']);
  } else {
    facts.push(['Bought', 'Owned by Tyrewow']);
    facts.push(['Payout', 'None']);
  }
  const rp = retailPrice(state, t);
  facts.push(['Retail price', rp == null ? 'Set at grading' : `$${rp.toFixed(2)} + GST`]);
  facts.push(['Trade price', rp == null ? 'Set at grading' : `$${priceOf(state, t, { trade: true }).toFixed(2)} + GST`]);
  facts.push(['Grade (internal)', t.grade || 'Not graded']);
  return facts;
}

// ---------- Bulk actions ----------
const inOrder = (t) => !!t.orderId && !['returned'].includes(t.status);
const free = (t) => !inOrder(t) && !['held', 'payment-pending'].includes(t.status);

export function changePrice(state, serials, price) {
  const done = [];
  serials.forEach((s) => { const t = state.tyres.find((x) => x.serial === s); if (t && free(t)) { t.priceOverride = price; done.push(s); } });
  return done;
}
/** Bring a provider-site tyre to the base: it is checked again on Receiving and grading before it sells. */
export function moveToBase(state, serials, now) {
  const done = [];
  serials.forEach((s) => {
    const t = state.tyres.find((x) => x.serial === s);
    if (!t || t.location !== 'site' || !free(t)) return;
    t.location = 'base'; t.bay = 'Receiving'; t.status = 'in-inspection'; t.sourcedAt = now; t.sourcePoint = (providerOf(state, t.providerId) || {}).name || t.sourcePoint;
    t.photos = { whole: true, side: true, tread: true, date: true };
    done.push(s);
  });
  return done;
}
export function addToDeals(state, serials) {
  const done = [];
  serials.forEach((s) => { const t = state.tyres.find((x) => x.serial === s); if (t && free(t)) { t.deal = true; done.push(s); } });
  return done;
}
export const WITHDRAW_REASONS = ['Damage found', 'Taken back by the provider', 'Scrapped'];
export function withdraw(state, serials, reason) {
  const done = [];
  serials.forEach((s) => { const t = state.tyres.find((x) => x.serial === s); if (t && free(t) && t.status !== 'withdrawn') { t.status = 'withdrawn'; t.rejectReason = reason; done.push(s); } });
  return done;
}
/** CSV of the filtered rows (Export). Internal columns included: this file is for staff only. */
export function inventoryCsv(state, rows, now) {
  const head = ['Serial', 'Brand', 'Model', 'Size', 'Tread (mm)', 'Made', 'Grade', 'Owner', 'Provider', 'Location', 'Bay', 'Status', 'Order', 'Retail price excl. GST'];
  const lines = rows.map((t) => {
    const m = modelOf(state, t) || {};
    const p = providerOf(state, t.providerId);
    const rp = retailPrice(state, t);
    return [t.serial, m.brand, m.model, `${m.width}/${m.profile}R${m.rim}`, t.tread == null ? '' : t.tread, t.year || '', t.grade || '', ownerLabel(t), p ? p.name : '', t.location === 'site' ? 'Provider site' : 'Base', t.bay, tyreStatus(state, t, now).label, t.orderId || '', rp == null ? '' : rp.toFixed(2)];
  });
  return [head].concat(lines).map((r) => r.map((v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\n');
}
