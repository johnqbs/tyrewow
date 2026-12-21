// Operations: what A1 Today and A5 Orders and fulfilment show and do (BRIEF.md "Business logic 6 and 7";
// requirements 18 Dec "Admin and portal screens"). Every count and list here is computed from the demo state.
import { orderById, orderTotals, orderReadyFrom, shopArrival, advanceOrder, firstRunDayFrom } from './orders.js';
import { isCheckOverdue, stockCheckDue, replacementFor, runOn } from './providers.js';
import { startOfDay, addDays, nz, DAY, fromNZ } from './time.js';
import { message } from '../data/templates.js';
import { dayShort, dayMed, dateShort, time, plural } from '../ui/format.js';

const tyreOf = (state, serial) => state.tyres.find((t) => t.serial === serial);
const modelOf = (state, t) => state.catalogue.find((m) => m.id === t.modelId);
const providerOf = (state, id) => state.providers.find((p) => p.id === id);
const shopOf = (state, id) => state.shops.find((s) => s.id === id);
export const modelName = (m) => (m ? `${m.brand} ${m.model}` : 'Tyre');
export const mm = (d) => (d == null ? '–' : Number(d).toFixed(1) + ' mm');
const sizeOf = (m) => (m ? `${m.width}/${m.profile}R${m.rim}` : '');

// ---------- Order buckets (A5 filter chips) ----------
export const ORDER_FILTERS = [
  ['needs-action', 'Needs action'], ['awaiting', 'Awaiting provider'], ['collecting', 'Collecting'],
  ['to-pack', 'To pack'], ['packed', 'Packed'], ['dispatched', 'Dispatched'], ['all', 'All']
];
/** Which A5 chip an order belongs to. Closed orders (delivered, fitted, refunded) show under All only. */
export function orderBucket(o) {
  if (o.exception) return 'needs-action';
  switch (o.status) {
    case 'Awaiting provider': return 'awaiting';
    case 'Set aside': return 'collecting';
    case 'Paid': case 'Collected': case 'Needs action': return 'to-pack';
    case 'Packed': return 'packed';
    case 'Dispatched': return 'dispatched';
    default: return 'done';
  }
}
const BUCKET_BADGE = {
  'needs-action': ['Needs action', 'b-red'], awaiting: ['Awaiting provider', 'b-red'], collecting: ['Set aside', 'b-blue'],
  'to-pack': ['To pack', 'b-amber'], packed: ['Packed', 'b-green'], dispatched: ['Dispatched', 'b-grey']
};
/** The status badge on A5 (label and colour class). */
export function orderBadge(o) {
  const b = BUCKET_BADGE[orderBucket(o)];
  if (b) return b;
  return [o.status, ['Refunded', 'Cancelled'].includes(o.status) ? 'b-grey' : 'b-green'];
}
export function filterCounts(state) {
  const c = Object.fromEntries(ORDER_FILTERS.map(([k]) => [k, 0]));
  state.orders.forEach((o) => { const b = orderBucket(o); if (c[b] != null) c[b]++; c.all++; });
  return c;
}
/** Orders for a chip, newest first (A5 list). */
export function ordersIn(state, filter) {
  const list = filter === 'all' ? state.orders.slice() : state.orders.filter((o) => orderBucket(o) === filter);
  return list.sort((a, b) => b.placedAt - a.placedAt);
}

/** "Today", "1 day", "3 days": calendar days since the order was placed. */
export function ageText(placedAt, now) {
  const d = Math.round((startOfDay(now) - startOfDay(placedAt)) / DAY);
  return d <= 0 ? 'Today' : plural(d, 'day');
}

/** Who the order is for, as staff see it: "Jordan L." or the trade account's name. */
export function orderWho(state, o, full = false) {
  if (o.kind === 'trade') { const a = state.tradeAccounts.find((x) => x.id === o.tradeId); return a ? a.name : 'Trade account'; }
  const c = state.customers.find((x) => x.id === o.customerId) || o.contact;
  if (!c) return 'Guest';
  return full ? `${c.first} ${c.last}`.trim() : `${c.first} ${String(c.last || '').charAt(0)}${c.last ? '.' : ''}`.trim();
}
export function orderContact(state, o) {
  if (o.kind === 'trade') { const a = state.tradeAccounts.find((x) => x.id === o.tradeId) || {}; return a.contact || {}; }
  const c = state.customers.find((x) => x.id === o.customerId) || o.contact || {};
  return { name: `${c.first || ''} ${c.last || ''}`.trim(), email: c.email, phone: c.mobile };
}
/** Where the order goes: "To Mt Albert Tyre & Auto", "To your address (courier)", "Trade, to shop address". */
export function deliveryText(state, o) {
  if (o.kind === 'trade') return 'Trade, to shop address';
  if (o.delivery.type === 'shop') { const s = shopOf(state, o.delivery.shopId); return 'To ' + (s ? s.name : 'the fitting shop'); }
  return 'To your address (courier)';
}

// ---------- Lines and supply ----------
/** One order line with its tyre, model and where it is supplied from (A5 table). */
export function lineInfo(state, o, l) {
  const t = tyreOf(state, l.serial) || {};
  const m = modelOf(state, t);
  const atBase = t.location === 'base' || ['collected', 'packed', 'dispatched', 'delivered', 'fitted'].includes(t.status) && l.source !== 'base';
  const p = l.source !== 'base' ? providerOf(state, l.source) : null;
  return { line: l, tyre: t, model: m, name: modelName(m), size: sizeOf(m), provider: p, fromBase: l.source === 'base', atBase, status: lineStatus(state, l, t) };
}
/** A tyre's status in an order, for staff: label, colour and a short line under it. */
export function lineStatus(state, l, t) {
  if (l.refunded) return { label: 'Refunded', cls: 'b-grey', sub: '' };
  switch (t.status) {
    case 'sold': return { label: 'To pack', cls: 'b-amber', sub: '' };
    case 'awaiting-provider': return { label: 'Awaiting provider', cls: 'b-red', sub: t.setAsideBy ? 'Due ' + time(t.setAsideBy) : '' };
    case 'set-aside': return { label: 'Set aside', cls: 'b-blue', sub: t.setAsideAt ? `${dateShort(t.setAsideAt)}, ${time(t.setAsideAt)}` : '' };
    case 'collected': return { label: 'Collected', cls: 'b-green', sub: t.collectedAt ? `${dateShort(t.collectedAt)}, ${time(t.collectedAt)}` : '' };
    case 'packed': return { label: 'Packed', cls: 'b-green', sub: '' };
    case 'dispatched': return { label: 'Dispatched', cls: 'b-grey', sub: '' };
    case 'delivered': return { label: 'Delivered', cls: 'b-green', sub: '' };
    case 'fitted': return { label: 'Fitted', cls: 'b-green', sub: '' };
    case 'not-found': return { label: 'Not found', cls: 'b-red', sub: '' };
    case 'withdrawn': return { label: 'Not as listed', cls: 'b-red', sub: t.rejectReason || '' };
    default: return { label: t.status || '', cls: 'b-grey', sub: '' };
  }
}
const live = (o) => o.lines.filter((l) => !l.refunded);

/** The supply note under an order in the A5 list ("2 tyres to collect from Mt Roskill Tyres"). */
export function supplyNote(state, o) {
  if (o.exception) {
    const p = providerOf(state, o.exception.providerId);
    return (o.exception.type === 'not-found' ? 'Not found at ' : 'Not as listed at ') + (p ? p.name : 'the provider');
  }
  const by = {};
  live(o).forEach((l) => {
    if (l.source === 'base') return;
    const t = tyreOf(state, l.serial);
    if (!t || !['awaiting-provider', 'set-aside'].includes(t.status)) return;
    const k = l.source + '|' + t.status;
    by[k] = (by[k] || 0) + 1;
  });
  return Object.entries(by).map(([k, n]) => {
    const [pid, st] = k.split('|');
    const p = providerOf(state, pid);
    return st === 'awaiting-provider' ? `${plural(n, 'tyre')} at ${p ? p.name : 'a provider'}, not set aside yet` : `${plural(n, 'tyre')} to collect from ${p ? p.name : 'a provider'}`;
  }).join('. ');
}

/** "2 at the base, 2 kept at Mt Roskill Tyres until sold." */
export function supplySummary(state, o) {
  const ls = live(o);
  const base = ls.filter((l) => l.source === 'base').length;
  const prov = {};
  ls.filter((l) => l.source !== 'base').forEach((l) => { prov[l.source] = (prov[l.source] || 0) + 1; });
  const parts = Object.entries(prov).map(([pid, n]) => `${n} kept at ${(providerOf(state, pid) || {}).name} until sold`);
  if (!parts.length) return ls.length === 1 ? 'The tyre is at the base.' : `All ${ls.length} at the base.`;
  return `${base ? base + ' at the base, ' : ''}${parts.join(', ')}. Tyres at a provider are picked when they arrive at the base.`;
}

/** Every tyre still to supply is at the base (from the base or collected), so the order can be packed. */
export function packCheck(state, o) {
  const waiting = live(o).filter((l) => { const t = tyreOf(state, l.serial); return !t || !['sold', 'collected', 'packed'].includes(t.status); }).length;
  return { ok: waiting === 0 && !o.exception && ['Paid', 'Collected', 'Set aside', 'Awaiting provider'].includes(o.status), waiting };
}

/** The collection run that holds this order's provider tyres (A5 "Collection" box). */
export function orderRuns(state, o) {
  const out = [];
  live(o).filter((l) => l.source !== 'base').forEach((l) => {
    const run = state.runs.find((r) => r.stops.includes(l.serial));
    if (!run) return;
    let g = out.find((x) => x.run.id === run.id && x.providerId === l.source);
    if (!g) { g = { run, providerId: l.source, provider: providerOf(state, l.source), tyres: [] }; out.push(g); }
    g.tyres.push(tyreOf(state, l.serial));
  });
  return out;
}

/** The next four run days (Tuesday and Thursday) from a time, for "Change collection day". */
export function nextRunDays(now, n = 4) {
  const days = [];
  let t = firstRunDayFrom(now);
  while (days.length < n) { days.push(t); t = firstRunDayFrom(addDays(t, 1)); }
  return days;
}

/** Move an order's uncollected provider tyres to the run on another day; the provider is told (A15). */
export function changeCollectionDay(state, orderId, day, now) {
  const o = orderById(state, orderId);
  const serials = live(o).filter((l) => l.source !== 'base').map((l) => l.serial).filter((s) => ['awaiting-provider', 'set-aside'].includes((tyreOf(state, s) || {}).status));
  state.runs.forEach((r) => { r.stops = r.stops.filter((s) => !serials.includes(s)); });
  const run = runOn(state, day);
  serials.forEach((s) => run.stops.push(s));
  if (o.collectionRun) o.collectionRun = run.id;
  o.events.push({ at: now, what: 'Collection moved to ' + dayShort(day) });
  const msgs = [];
  const byP = {};
  serials.forEach((s) => { const t = tyreOf(state, s); (byP[t.providerId] = byP[t.providerId] || []).push(s); });
  Object.entries(byP).forEach(([pid, ss]) => {
    const p = providerOf(state, pid);
    const m = message(state, 'collection-booked', p.name, { count: plural(ss.length, 'tyre'), provider_name: p.name, collection_day: dayShort(day) }, { ref: { provider: p.id, serials: ss.slice() } });
    if (m) msgs.push(m);
  });
  return { run, serials, messages: msgs };
}

/** A5 "Mark packed": every tyre checked against its record and packed. */
export function markPacked(state, id, now) {
  const o = orderById(state, id);
  if (!packCheck(state, o).ok) return null;
  advanceOrder(state, id, 'Packed', now);
  o.lines.filter((l) => l.refunded).forEach((l) => { const t = tyreOf(state, l.serial); if (t && t.status === 'packed') t.status = 'available'; });
  return o;
}
/** A5 "Mark dispatched": by the shop run, courier or trade van, with a tracking or run reference. */
export function markDispatched(state, id, sendBy, reference, now) {
  const o = orderById(state, id);
  if (o.status !== 'Packed') return [];
  o.sendBy = sendBy; o.tracking = reference || null;
  return advanceOrder(state, id, 'Dispatched', now, { dispatchedAt: now });
}
/** Courier or trade delivery confirmed (address and trade orders); shop orders are received in T7. */
export function markDelivered(state, id, now) {
  const o = orderById(state, id);
  const shop = o.kind === 'retail' && o.delivery.type === 'shop';
  return advanceOrder(state, id, shop ? 'Delivered to shop' : 'Delivered', now, shop ? { receivedAt: now } : { deliveredAt: now });
}
export function sendByOptions(state, o) {
  const ready = orderReadyFrom(state, o);
  const shopDay = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][nz(shopArrival(ready)).wd];
  const opts = [];
  if (o.kind === 'retail' && o.delivery.type === 'shop') opts.push(['shop-run', `Shop delivery run (${shopDay})`]);
  opts.push(['courier', 'Courier']);
  if (o.kind === 'trade') opts.unshift(['trade-van', `Trade van (${shopDay})`]);
  return opts;
}

/** The staff timeline on A5: paid, provider set aside, collected, packed, delivered, fitted. */
export function staffSteps(state, o) {
  const ls = live(o);
  const prov = ls.filter((l) => l.source !== 'base').map((l) => tyreOf(state, l.serial));
  const order = ['Paid', 'Awaiting provider', 'Needs action', 'Set aside', 'Collected', 'Packed', 'Dispatched', 'Delivered to shop', 'Delivered', 'Fitted'];
  const at = order.indexOf(o.status);
  const past = (s) => at >= order.indexOf(s);
  const shop = o.kind === 'retail' && o.delivery.type === 'shop' ? shopOf(state, o.delivery.shopId) : null;
  const ready = orderReadyFrom(state, o);
  const steps = [{ label: 'Paid', sub: `${dateShort(o.placedAt)}, ${time(o.placedAt)}`, done: true }];
  if (prov.length) {
    const aside = prov.filter((t) => ['set-aside', 'collected', 'packed', 'dispatched', 'delivered', 'fitted'].includes(t.status));
    const last = aside.map((t) => t.setAsideAt || 0).sort((a, b) => b - a)[0];
    steps.push({ label: `Provider set aside (${aside.length} of ${prov.length})`, sub: aside.length === prov.length && last ? `${dateShort(last)}, ${time(last)}` : 'Within 4 working hours of the sale', done: aside.length === prov.length });
    const runs = orderRuns(state, o);
    const collected = prov.every((t) => ['collected', 'packed', 'dispatched', 'delivered', 'fitted'].includes(t.status));
    steps.push({ label: 'Collected from provider', sub: runs.length ? `${dayMed(runs[0].run.day)} run` : 'Next collection run', done: collected });
  }
  steps.push({ label: 'Packed', sub: `All ${plural(ls.length, 'tyre')} checked against their records`, done: past('Packed') });
  if (shop) {
    steps.push({ label: 'Delivered to shop', sub: `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][nz(shopArrival(ready)).wd]} shop run`, done: past('Delivered to shop') });
    steps.push({ label: 'Fitted (shop confirms)', sub: 'Order closes', done: past('Fitted') });
  } else {
    steps.push({ label: 'Dispatched', sub: o.kind === 'trade' ? 'Trade van or courier' : 'By courier', done: past('Dispatched') });
    steps.push({ label: 'Delivered', sub: 'Order closes', done: past('Delivered') || o.status === 'Delivered' });
  }
  const cur = steps.findIndex((s) => !s.done);
  if (cur >= 0) steps[cur].now = true;
  return steps;
}

/** "Messages sent automatically" on A5, each marked (sent) once its moment has passed. */
export function orderMessages(state, o) {
  const order = ['Paid', 'Awaiting provider', 'Needs action', 'Set aside', 'Collected', 'Packed', 'Dispatched', 'Delivered to shop', 'Delivered', 'Fitted'];
  const at = order.indexOf(o.status);
  const past = (s) => at >= order.indexOf(s);
  const shop = o.kind === 'retail' && o.delivery.type === 'shop';
  const sent = (on) => (on ? ' (sent)' : '');
  const out = [{ icon: 'mail', text: `Order confirmed, ready from ${dayShort(orderReadyFrom(state, o))}${sent(true)}` }];
  const prov = {};
  live(o).filter((l) => l.source !== 'base').forEach((l) => { prov[l.source] = (prov[l.source] || 0) + 1; });
  Object.entries(prov).forEach(([pid, n]) => out.push({ icon: 'phone', text: `To ${(providerOf(state, pid) || {}).name}: ${plural(n, 'tyre')} sold, please set aside (sent). No customer details.` }));
  out.push({ icon: 'mail', text: `Dispatched, to the customer${shop ? ' and the shop' : ''}${sent(past('Dispatched'))}` });
  out.push({ icon: 'mail', text: `Delivered, to the customer${sent(shop ? past('Delivered to shop') : o.status === 'Delivered' || past('Delivered'))}` });
  if (shop) out.push({ icon: 'mail', text: `Fitted, thank you${sent(past('Fitted'))}` });
  return out;
}

/** The exception banner on A5: what went wrong, the next best match and the refund for that tyre. */
export function exceptionInfo(state, o) {
  const e = o.exception;
  if (!e) return null;
  const t = tyreOf(state, e.serial);
  const m = modelOf(state, t);
  const line = o.lines.find((l) => l.serial === e.serial);
  const p = providerOf(state, e.providerId);
  let rep = e.replacement ? tyreOf(state, e.replacement) : null;
  if (rep && rep.status !== 'available') rep = replacementFor(state, t);
  const rm = rep ? modelOf(state, rep) : null;
  const refund = Math.round(line.price * (1 + state.settings.gstRate) * 100) / 100;
  return { e, tyre: t, model: m, line, provider: p, replacement: rep, repModel: rm, refund, samePrice: true };
}

// ---------- A1 Today ----------
/** "Needs action now": problems that block an order or the shop, most urgent first. */
export function needsAction(state, now) {
  const out = [];
  state.orders.filter((o) => o.exception).forEach((o) => {
    const x = exceptionInfo(state, o);
    const what = `${x.tyre.serial} (${modelName(x.model)}, ${mm(x.tyre.tread)})`;
    out.push(o.exception.type === 'not-found'
      ? { tone: 'red', icon: 'warn', title: `Tyre not found at provider: order ${o.id}`, text: `${x.provider ? x.provider.name : 'The provider'} pressed "Cannot find it" for ${what}. Offer the customer the next best match from the base, or refund that tyre.`, action: 'Resolve', href: 'admin/orders.html?id=' + o.id, rank: 0 }
      : { tone: 'red', icon: 'warn', title: `Rejected at pickup: order ${o.id}`, text: `The driver found ${what} not as listed at ${x.provider ? x.provider.name : 'the provider'}: ${o.exception.reason}. Offer the customer the next best match, or refund that tyre.`, action: 'Resolve', href: 'admin/orders.html?id=' + o.id, rank: 0 });
  });
  const today = startOfDay(now);
  state.tyres.filter((t) => t.status === 'awaiting-provider' && t.setAsideBy).sort((a, b) => a.setAsideBy - b.setAsideBy).forEach((t) => {
    const p = providerOf(state, t.providerId);
    const late = t.setAsideBy <= now;
    const when = startOfDay(t.setAsideBy) === today ? `${time(t.setAsideBy)} today` : `${time(t.setAsideBy)} ${dayShort(t.setAsideBy)}`;
    out.push(late
      ? { tone: 'red', icon: 'clock', title: `Not set aside in time: order ${t.orderId}`, text: `${p.name} has not confirmed ${t.serial}. The ${state.settings.setAsideHours}-working-hour window ended at ${when}. Call before the run, or offer the customer the next best match.`, action: 'Call provider', act: 'call', arg: t.providerId, rank: 1 }
      : { tone: 'amber', icon: 'clock', title: `Not set aside yet: order ${t.orderId}`, text: `${p.name} has not confirmed ${t.serial}. The ${state.settings.setAsideHours}-working-hour window ends at ${when}.`, action: 'Call provider', act: 'call', arg: t.providerId, rank: 2 });
  });
  state.providers.forEach((p) => {
    const hidden = state.tyres.filter((t) => t.providerId === p.id && t.status === 'hidden').length;
    if (!isCheckOverdue(state, p, now) && !hidden) return;
    out.push({ tone: 'amber', icon: 'eye', title: `Stock check overdue: ${p.name}`, text: `${plural(hidden, 'tyre')} hidden from the shop since ${dateShort(stockCheckDue(state, p))}. They come back once the provider taps "Confirm still here" in their portal.`, action: 'Send reminder', act: 'remind', arg: p.id, rank: 3 });
  });
  reinspection(state, now).forEach((g) => {
    out.push({ tone: 'blue', icon: 'refresh', title: `Due for re-inspection: ${plural(g.tyres.length, 'tyre')}`, text: `Listed at ${g.provider.name} for more than ${state.settings.reinspectDays} days. They stay on sale until ${g.dayName}'s run re-checks and re-photographs them.`, action: g.added ? `Added to ${g.dayName} run` : `Add to ${g.dayName} run`, act: g.added ? null : 'reinspect', arg: g.provider.id, done: g.added, rank: 4 });
  });
  return out.sort((a, b) => a.rank - b.rank);
}

/** Tyres at provider sites listed longer than the re-inspection age (A9), grouped by provider. */
export function reinspection(state, now) {
  const limit = state.settings.reinspectDays * DAY;
  const by = {};
  state.tyres.filter((t) => t.location === 'site' && t.status === 'available' && t.listedAt && now - t.listedAt > limit).forEach((t) => { (by[t.providerId] = by[t.providerId] || []).push(t); });
  const day = nextRunDays(addDays(now, 1), 4).find((d) => nz(d).wd === 4) || nextRunDays(addDays(now, 1), 1)[0];
  const dayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][nz(day).wd];
  return Object.entries(by).map(([pid, tyres]) => ({ provider: providerOf(state, pid), tyres, day, dayName, added: tyres.every((t) => t.reinspectOn) }));
}
export function addReinspection(state, providerId, now) {
  const g = reinspection(state, now).find((x) => x.provider.id === providerId);
  if (!g) return null;
  g.tyres.forEach((t) => { t.reinspectOn = g.day; });
  return g;
}

/** Days old of the oldest order still to pack. */
export function todayTiles(state, now) {
  const toPack = state.orders.filter((o) => orderBucket(o) === 'to-pack');
  const oldest = toPack.reduce((a, o) => Math.min(a, o.placedAt), Infinity);
  const allBase = toPack.every((o) => packCheck(state, o).ok);
  const collect = state.tyres.filter((t) => t.orderId && ['awaiting-provider', 'set-aside'].includes(t.status));
  const sites = new Set(collect.map((t) => t.providerId)).size;
  const aside = collect.filter((t) => t.status === 'set-aside').length;
  const inspect = state.tyres.filter((t) => t.status === 'in-inspection').length;
  const drafts = state.statements.filter((s) => s.status === 'Draft');
  const month = drafts.length ? drafts[0].month : null;
  const apps = state.applications.filter((a) => a.status === 'Pending');
  const provApps = apps.filter((a) => a.wants.includes('Provider')).length;
  const claims = state.claims.filter((c) => c.status === 'New');
  const words = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
  const claim = claims[0];
  let claimText = 'No new requests.';
  if (claim) {
    const o = orderById(state, claim.orderId);
    const days = Math.round((startOfDay(now) - startOfDay(claim.openedAt)) / DAY);
    const opened = days <= 0 ? 'today' : days === 1 ? 'yesterday' : days + ' days ago';
    const n = o ? o.lines.length : 0;
    const k = o ? Math.max(1, o.lines.findIndex((l) => l.serial === claim.serial) + 1) : 1;
    claimText = `Opened ${opened}.` + (n ? ` Tyre ${k} of ${n === 1 ? 'an order of 1' : 'a set of ' + n}.` : '');
  }
  return [
    { key: 'pack', icon: 'box', tone: 'blue', n: toPack.length, title: 'Orders to pack', text: toPack.length ? `Oldest is ${ageText(oldest, now) === 'Today' ? 'from today' : ageText(oldest, now) + ' old'}. ${allBase ? 'All tyres are at the base.' : 'Some wait for provider tyres.'}` : 'Nothing to pack right now.', action: 'Start packing', href: 'admin/orders.html?f=to-pack' },
    { key: 'collect', icon: 'truck', tone: 'amber', n: collect.length, title: 'Tyres to collect', text: collect.length ? `Sold tyres at ${plural(sites, 'provider site')}. ${aside} set aside, ${collect.length - aside} waiting for the provider.` : 'No sold tyres at provider sites.', action: 'Plan collections', href: 'admin/index.html#run-sheet' },
    { key: 'inspect', icon: 'scan', tone: 'blue', n: inspect, title: 'Tyres to inspect', text: 'From the last sourcing run, at the base.', action: 'Open receiving', href: 'admin/receiving.html' },
    { key: 'statements', icon: 'dollar', tone: 'blue', n: drafts.length, title: 'Provider statements', text: month ? `${monthName(month)} payouts, ready to approve. Then export the bank file.` : 'Nothing to approve.', action: 'Review statements', href: 'admin/partners.html' },
    { key: 'apps', icon: 'user', tone: 'blue', n: apps.length, title: 'Trade applications', text: apps.length ? `Waiting for approval.${provApps ? ` ${provApps === 1 ? 'One wants' : (words[provApps] || provApps) + ' want'} to provide tyres.` : ''}` : 'None waiting.', action: 'Review', href: 'admin/trade-accounts.html' },
    { key: 'claims', icon: 'refresh', tone: 'blue', n: claims.length, title: claims.length === 1 ? 'Return request' : 'Return requests', text: claimText, action: 'Open claim', href: 'admin/returns.html' + (claim ? '?id=' + claim.id : '') }
  ];
}
const monthName = (key) => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(key.split('-')[1]) - 1];

/** Today's run sheet: provider collections first, then the courier and the shop delivery loop, then sourcing visits. */
export function runSheet(state, now) {
  const today = startOfDay(now);
  const run = state.runs.find((r) => startOfDay(r.day) === today);
  const driver = state.staff.find((s) => s.id === (run ? run.driver : 'tama')) || {};
  const stops = run ? run.stops.map((s) => tyreOf(state, s)).filter((t) => t && ['set-aside', 'awaiting-provider', 'collected'].includes(t.status)) : [];
  const byP = [];
  stops.forEach((t) => { let g = byP.find((x) => x.provider.id === t.providerId); if (!g) { g = { provider: providerOf(state, t.providerId), tyres: [] }; byP.push(g); } g.tyres.push(t); });
  const waiting = byP.filter((g) => g.tyres.some((t) => t.status === 'awaiting-provider')).map((g) => g.provider.name);
  const going = state.orders.filter((o) => ['to-pack', 'packed'].includes(orderBucket(o)) && packCheck(state, o).ok || orderBucket(o) === 'packed');
  const parcels = going.filter((o) => o.kind === 'retail' && o.delivery.type === 'address').length;
  const loop = {};
  going.filter((o) => o.delivery.shopId).forEach((o) => { const s = shopOf(state, o.delivery.shopId); if (s) loop[s.area] = (loop[s.area] || 0) + 1; });
  const next = state.runs.filter((r) => startOfDay(r.day) > today).sort((a, b) => a.day - b.day)[0];
  return { run, driver, collections: byP, waiting, parcels, loop: Object.entries(loop), plan: state.sourcingPlan, next };
}

/** Tyres sold per day over the last 7 days: earlier sales history plus the orders in the demo. */
export function salesWeek(state, now) {
  const days = [];
  for (let k = 6; k >= 0; k--) {
    const d = startOfDay(addDays(now, -k));
    const key = new Date(d + 13 * 3600000).toISOString().slice(0, 10);
    const fromOrders = state.orders.filter((o) => startOfDay(o.placedAt) === d).reduce((a, o) => a + o.lines.length, 0);
    days.push({ day: d, label: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][nz(d).wd], n: fromOrders + ((state.salesHistory || {})[key] || 0) });
  }
  return { days, total: days.reduce((a, x) => a + x.n, 0) };
}

/** Available stock by location: the base, then each provider site, and any hidden tyres. */
export function stockByLocation(state) {
  const avail = state.tyres.filter((t) => t.status === 'available');
  const rows = [{ name: 'Base', base: true, n: avail.filter((t) => t.location === 'base').length }];
  state.providers.forEach((p) => rows.push({ name: p.name, n: avail.filter((t) => t.providerId === p.id && t.location === 'site').length, hidden: state.tyres.filter((t) => t.providerId === p.id && t.status === 'hidden').length }));
  return { rows, total: avail.length, atSites: avail.filter((t) => t.location === 'site').length };
}

/** Sizes running low on the shop: sizes with 1 to 4 tyres left among the models customers see. */
export function lowSizes(state, shopModelIds, limit = 3) {
  const by = {};
  state.tyres.filter((t) => t.status === 'available' && shopModelIds.includes(t.modelId) && !t.background).forEach((t) => {
    const m = modelOf(state, t); if (!m || m.isNew) return;
    const k = m.id; by[k] = by[k] || { model: m, n: 0 }; by[k].n++;
  });
  return Object.values(by).filter((x) => x.n <= limit).sort((a, b) => a.n - b.n).map((x) => ({ size: sizeOf(x.model), name: modelName(x.model), n: x.n }));
}

export { orderTotals, fromNZ };
