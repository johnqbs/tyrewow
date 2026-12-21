// Trade (milestone 7): the application (T1, T2), the trade dashboard (T3), the trade shop (T8), trade checkout (T4),
// the order placed page (T9) and Orders and invoices (T5). BRIEF.md "Business logic 9": trade prices when signed in,
// Deals only for trade accounts, bestSet with no limit, "Add N" and "Choose tyres", and a printable tax invoice.
import { priceOf, totals, sum } from './pricing.js';
import { bestSet, candidates, compareTyres } from './matching.js';
import { cartOf, cartTyres, addToCart } from './cart.js';
import { parseQuery } from './search.js';
import { readyFrom, lead, orderReadyFrom, shopArrival } from './orders.js';
import { isEmail, isCardNumber, cardExpiryError, isPostcode } from './checkout.js';
import { MIN_PASSWORD } from './accounts.js';
import { nz, startOfDay } from './time.js';
import { message } from '../data/templates.js';
import { DISPLAY_YEAR_OFFSET } from '../data/seed.js';

const str = (v) => String(v == null ? '' : v).trim();
const digits = (v) => str(v).replace(/\D/g, '');
export const tradeKey = (id) => 'trade:' + id;
export const accountById = (state, id) => state.tradeAccounts.find((a) => a.id === id) || null;
export const modelById = (state, id) => state.catalogue.find((m) => m.id === id) || null;
export const sizeOf = (m) => `${m.width}/${m.profile}R${m.rim}`;
const tyreModel = (state, t) => modelById(state, t.modelId);

// ---------- Deals (requirements Changes Required #3: one "Deals" filter, trade accounts only) ----------
export const DEALS = { 'todays-offer': "Today's offer", clearance: 'Clearance', special: 'Special' };
export const dealLabel = (t) => (t && DEALS[t.deal]) || '';
/** On sale to trade: everything retail customers can buy, plus Deal tyres (never shown to retail customers). */
export const dealsOn = (state) => !state || !state.settings || state.settings.deals !== false;
export const tradeOnSale = (t, state) => t.status === 'available' && (!t.background || (!!t.deal && dealsOn(state)));
export const tradePrice = (state, t) => priceOf(state, t, { trade: true });
export const retailPrice = (state, t) => priceOf(state, t);
export const dealsLive = (state) => (dealsOn(state) ? state.tyres.filter((t) => t.deal && t.status === 'available') : []);
/** One card per model with a live Deal, the cheapest tyre first (T3 "Deals for you today"). */
export function dealCards(state) {
  const out = [];
  dealsLive(state).forEach((t) => {
    let c = out.find((x) => x.model.id === t.modelId);
    if (!c) { c = { model: tyreModel(state, t), tyre: t, count: 0 }; out.push(c); }
    c.count++;
    if (tradePrice(state, t) < tradePrice(state, c.tyre)) c.tyre = t;
  });
  return out.map((c) => Object.assign(c, { label: dealLabel(c.tyre), trade: tradePrice(state, c.tyre), retail: retailPrice(state, c.tyre) }));
}

// ---------- T1 application ----------
export const APPLY_ROLES = [
  ['Buyer', 'Buy tyres at trade prices', 'Wholesale pricing and Deals once approved'],
  ['Installer', 'Fit tyres for Tyrewow customers (installer partner)', 'Appear in the shop list at checkout. We deliver the tyres to you.'],
  ['Provider', 'Provide used tyres to Tyrewow (paid when they sell)', 'We inspect and list your tyres where they are. Keep them aside; when one sells we collect it and pay you for it.']
];
export const formatNzbn = (v) => { const d = digits(v); return d.length === 13 ? `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8)}` : str(v); };
/** T1 errors, keyed by field. */
export function applicationErrors(state, f) {
  const e = {};
  if (!str(f.business)) e.business = 'Enter the business name.';
  const n = digits(f.nzbn);
  if (n.length !== 13) e.nzbn = 'Enter the 13-digit NZBN.';
  else if (state.tradeAccounts.some((a) => digits(a.nzbn) === n)) e.nzbn = 'This NZBN already has a trade account. Sign in, or call us if you need another login.';
  else if (state.applications.some((a) => digits(a.nzbn) === n && ['Pending', 'Info requested'].includes(a.status))) e.nzbn = 'We already have an application for this NZBN. We will email you soon.';
  const g = digits(f.gst);
  if (g.length < 8 || g.length > 9) e.gst = 'Enter the GST number: 8 or 9 digits.';
  if (!str(f.street)) e.street = 'Enter the street address.';
  if (!str(f.name)) e.name = 'Enter your full name.';
  if (digits(f.phone).length < 8) e.phone = 'Enter a phone number.';
  if (!isEmail(f.email)) e.email = 'Enter an email address, like name@example.co.nz.';
  if (str(f.password).length < MIN_PASSWORD) e.password = `Use at least ${MIN_PASSWORD} characters.`;
  if (!f.roles || !f.roles.length) e.roles = 'Tick at least one way of working with us.';
  if (!f.terms) e.terms = 'Agree to the trade terms and conditions to apply.';
  return e;
}
/** "Submit application": it lands on A6 as Pending and the applicant is emailed (T2 shows the email). */
export function submitApplication(state, f, now) {
  if (Object.keys(applicationErrors(state, f)).length) return null;
  const business = str(f.business);
  const parts = str(f.street).split(',').map((x) => x.trim()).filter(Boolean);
  const base = 'app-' + business.toLowerCase().replace(/\b(ltd|limited)\b/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  let id = base; let k = 2;
  while (state.applications.some((a) => a.id === id)) id = base + '-' + k++;
  const app = {
    id, business, trading: str(f.trading) || null, nzbn: formatNzbn(f.nzbn), gst: str(f.gst), website: str(f.website) || null,
    wants: f.roles.slice(), applied: now, docs: f.docs ? 'Docs added' : 'No docs', docName: f.docs || null, agreementSignedAt: null,
    site: str(f.street), area: (parts[1] || parts[0] || '').replace(/\s+\d{4}$/, ''),
    contact: { name: str(f.name), role: str(f.role) || null, email: str(f.email), phone: str(f.phone) }, status: 'Pending', fromT1: true
  };
  state.applications.push(app);
  const first = app.contact.name.split(' ')[0];
  const m = message(state, 'trade-received', app.contact.email, { contact_name: first, business_name: business }, { ref: { application: id } });
  // Staff are told too (A15 "New trade application", added 21 Dec 2026)
  const ms = message(state, 'trade-application-new', 'Owner, Operations', { business_name: business, roles: app.wants.join(', ') }, { ref: { application: id } });
  return { application: app, messages: [m, ms].filter(Boolean) };
}

// ---------- Orders (T3, T5, T9) ----------
export const tradeOrders = (state, accId) => state.orders.filter((o) => o.kind === 'trade' && o.tradeId === accId).sort((a, b) => b.placedAt - a.placedAt);
const liveLines = (o) => o.lines.filter((l) => !l.refunded);
export const orderCount = (o) => (o.lines.length ? liveLines(o).length : (o.fill ? o.fill.count : 0));
/** Net, GST and total, plus the retail value of the same tyres and the saving (excl. GST). */
export function orderMoney(state, o) {
  const lines = liveLines(o);
  const net = o.lines.length ? sum(lines.map((l) => l.price)) : (o.fill ? o.fill.net : 0);
  const retail = o.lines.length ? sum(lines.map((l) => (l.retail != null ? l.retail : l.price))) : (o.fill && o.fill.retail != null ? o.fill.retail : net);
  return Object.assign(totals(net, state.settings.gstRate), { retail, saved: Math.max(0, sum([retail, -net])) });
}
const DONE = ['Delivered', 'Delivered to shop', 'Fitted'];
export const isOpenTrade = (o) => !DONE.concat(['Dispatched', 'Refunded', 'Cancelled']).includes(o.status);
/** The status a trade buyer sees: Preparing (with Ready from), Dispatched, Delivered. Never provider names. */
export function tradeStatus(state, o) {
  if (DONE.includes(o.status)) return { key: 'delivered', label: 'Delivered', cls: 'b-green', check: true };
  if (o.status === 'Dispatched') return { key: 'dispatched', label: 'Dispatched', cls: 'b-blue' };
  if (o.status === 'Refunded' || o.status === 'Cancelled') return { key: 'closed', label: o.status, cls: 'b-grey' };
  return { key: 'preparing', label: 'Preparing', cls: 'b-amber', ready: orderReadyFrom(state, o) };
}
export function deliveredTo(state, o) {
  const acc = accountById(state, o.tradeId);
  if (o.delivery && o.delivery.address && o.delivery.other) return o.delivery.address;
  return acc ? acc.name : '';
}
/** "Reorder last order": the models of the latest order and how many of each. */
export function lastOrderModels(state, accId) {
  const o = tradeOrders(state, accId).find((x) => (x.lines.length || (x.fill && x.fill.models)));
  if (!o) return null;
  if (o.fill && o.fill.models && !o.lines.length) return { order: o, models: o.fill.models.map(([id, n]) => [id, n]) };
  const by = {};
  liveLines(o).forEach((l) => { const t = state.tyres.find((x) => x.serial === l.serial); if (t) by[t.modelId] = (by[t.modelId] || 0) + 1; });
  return { order: o, models: Object.entries(by) };
}

// ---------- T3 dashboard ----------
export function dashboardTiles(state, acc, now, { shopJobs, providerView }) {
  const r = acc.roles;
  const out = {};
  if (r.includes('Buyer')) {
    const open = tradeOrders(state, acc.id).filter(isOpenTrade);
    const readies = open.map((o) => orderReadyFrom(state, o)).filter(Boolean).sort((a, b) => a - b);
    out.open = { n: open.length, ready: readies[0] || null };
    out.deals = dealsLive(state).length;
  }
  if (r.includes('Installer') && acc.shopId) out.jobs = shopJobs(state, acc.shopId).filter((o) => o.status !== 'Fitted').length;
  if (r.includes('Provider') && acc.providerId) out.stock = providerView(state, acc.providerId, now).stock.length;
  return out;
}

// ---------- T8 trade shop ----------
/** The account's usual sizes ("Your sizes"): set on the account, or the sizes of its past orders. */
export function yourSizes(state, acc) {
  if (acc.sizes && acc.sizes.length) return acc.sizes.slice();
  const out = [];
  tradeOrders(state, acc.id).forEach((o) => o.lines.forEach((l) => { const t = state.tyres.find((x) => x.serial === l.serial); const m = t && tyreModel(state, t); if (m && !out.includes(sizeOf(m))) out.push(sizeOf(m)); }));
  return out;
}
export const RIMS = [['all', 'All rims'], ['14', 'R14'], ['15', 'R15'], ['16', 'R16'], ['17', 'R17'], ['18', 'R18'], ['19', 'R19+']];
const rimOk = (m, rim) => !rim || rim === 'all' || (rim === '19' ? m.rim >= 19 : m.rim === +rim);
/** Every size with tyres on sale to trade (not counting tyres already in this order), with the lowest trade price. */
export function sizesInStock(state, key, { query = '', rim = 'all', dealsOnly = false, mine = [] } = {}) {
  const inCart = (cartOf(state, key) || { serials: [] }).serials;
  const parsed = parseQuery(query);
  const by = {};
  state.tyres.forEach((t) => {
    const held = inCart.includes(t.serial);
    if (!held && !tradeOnSale(t, state)) return;
    const m = tyreModel(state, t);
    if (!m) return;
    const k = sizeOf(m);
    const s = by[k] = by[k] || { key: k, width: m.width, profile: m.profile, rim: m.rim, count: 0, from: null, inOrder: 0, deals: 0, models: new Set() };
    if (held) { s.inOrder++; return; }
    s.count++; s.models.add(m.id);
    if (t.deal && dealsOn(state)) s.deals++;
    const p = tradePrice(state, t);
    if (s.from == null || p < s.from) s.from = p;
  });
  const all = Object.values(by).filter((s) => s.count || s.inOrder);
  const matches = (s) => {
    const { size, words } = parsed;
    if (size && ((size.width && s.width !== size.width) || (size.profile && s.profile !== size.profile) || (size.rim && s.rim !== size.rim))) return false;
    if (words.length) {
      const names = Array.from(s.models).map((id) => { const m = modelById(state, id); return (m.brand + ' ' + m.model).toLowerCase(); });
      if (!names.some((n) => words.every((w) => n.includes(w)))) return false;
    }
    return true;
  };
  const rank = (s) => { const i = mine.indexOf(s.key); return i < 0 ? 100 : i; };
  const list = all.filter((s) => matches(s) && rimOk(s, rim) && (!dealsOnly || s.deals))
    .sort((a, b) => rank(a) - rank(b) || b.count - a.count || (a.key < b.key ? -1 : 1));
  return { list, total: all.length, query: str(query) };
}
/** Read "Paste a list of sizes": any number of sizes, one per line or separated by commas. */
export function parseSizeList(text) {
  const out = [];
  String(text || '').split(/[\n,;]+/).forEach((line) => {
    const m = line.match(/(\d{3})\s*[\/\s-]?\s*(\d{2})\s*[\/\s-]?\s*(?:zr|r)?\s*(\d{2})/i);
    if (m) { const k = `${m[1]}/${m[2]}R${m[3]}`; if (!out.includes(k)) out.push(k); }
  });
  return out;
}

export const MODEL_FILTERS = [['all', 'All models'], ['deals', 'Deals'], ['Asymmetric', 'Asymmetric'], ['Directional', 'Directional'], ['tread6', 'Tread 6 mm and over']];
export const SORTS = [['price', 'Lowest trade price'], ['tread', 'Deepest tread'], ['count', 'Most available']];
/** Tyres of one model that this order could still add, best match first. */
function modelStock(state, key, modelId) {
  const inCart = (cartOf(state, key) || { serials: [] }).serials;
  return candidates(state, modelId, { trade: true, exclude: inCart }).filter((t) => t.modelId === modelId).sort(compareTyres);
}
/** The tyres "Add N" puts in the order: bestSet with no limit, this model only. */
export function rowPick(state, key, modelId, n) {
  const inCart = (cartOf(state, key) || { serials: [] }).serials;
  return bestSet(state, modelId, n, { trade: true, exclude: inCart }).filter((t) => t.modelId === modelId);
}
/** The model rows for one size (T8). qty is the chosen number per model; it defaults to up to 4. */
export function sizeRows(state, key, size, { filter = 'all', sort = 'price', qty = {} } = {}) {
  const inCart = cartTyres(state, key);
  const models = state.catalogue.filter((m) => sizeOf(m) === size);
  const rows = models.map((m) => {
    const stock = modelStock(state, key, m.id);
    const inOrder = inCart.filter((t) => t.modelId === m.id).length;
    if (!stock.length) return { model: m, avail: 0, inOrder };
    const n = Math.max(1, Math.min(stock.length, qty[m.id] || Math.min(stock.length, 4)));
    const pick = rowPick(state, key, m.id, n);
    const years = stock.map((t) => t.year).filter(Boolean);
    const deal = stock.find((t) => t.deal);
    return {
      model: m, avail: stock.length, inOrder, n, pick, total: sum(pick.map((t) => tradePrice(state, t))),
      from: Math.min(...stock.map((t) => tradePrice(state, t))), deep: stock[0].tread || 0,
      deal: deal ? dealLabel(deal) : '', deals: stock.filter((t) => t.deal).length,
      made: years.length ? [Math.min(...years), Math.max(...years)] : null
    };
  });
  const live = rows.filter((r) => r.avail);
  const gone = rows.filter((r) => !r.avail && r.inOrder);
  const keep = (r) => filter === 'all' || (filter === 'deals' ? !!r.deals : filter === 'tread6' ? r.deep >= 6 : r.model.pattern === filter);
  const by = { price: (a, b) => a.from - b.from, tread: (a, b) => b.deep - a.deep, count: (a, b) => b.avail - a.avail };
  const list = live.filter(keep).sort((a, b) => by[sort](a, b) || (a.model.brand < b.model.brand ? -1 : 1));
  const counts = { all: live.length, deals: live.filter((r) => r.deals).length };
  return { rows: list, gone, counts, tyres: live.reduce((a, r) => a + r.avail, 0), models: live.length, inOrder: inCart.filter((t) => sizeOf(tyreModel(state, t)) === size).length };
}
/** "7.5, 7.0 and 6.5 mm" */
export function treadList(tyres) {
  const v = tyres.map((t) => (t.tread == null ? 'new' : Number(t.tread).toFixed(1)));
  if (!v.length) return '';
  const body = v.length === 1 ? v[0] : `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}`;
  return tyres.every((t) => t.tread == null) ? 'New' : body + ' mm';
}
/** "Add N": hold the picked tyres in the trade order. No limit for trade accounts. */
export function addModel(state, key, modelId, n, now) {
  const pick = rowPick(state, key, modelId, n);
  if (!pick.length) return { ok: false, added: [] };
  const r = addToCart(state, key, pick.map((t) => t.serial), now, modelId);
  return Object.assign(r, { added: r.ok ? pick : [] });
}
/** "Reorder last order": the same models and numbers, best match first. Short models are reported. */
export function reorderLast(state, acc, now) {
  const last = lastOrderModels(state, acc.id);
  if (!last) return { ok: false, reason: 'none' };
  const key = tradeKey(acc.id);
  const serials = []; const short = [];
  last.models.forEach(([modelId, n]) => {
    const inCart = ((cartOf(state, key) || { serials: [] }).serials).concat(serials);
    const pick = bestSet(state, modelId, n, { trade: true, exclude: inCart }).filter((t) => t.modelId === modelId);
    pick.forEach((t) => serials.push(t.serial));
    if (pick.length < n) short.push({ model: modelById(state, modelId), want: n, got: pick.length });
  });
  if (!serials.length) return { ok: false, reason: 'none-left', order: last.order, short };
  const r = addToCart(state, key, serials, now);
  return Object.assign(r, { order: last.order, added: serials.length, short });
}
/** What "Reorder last order" says it did. */
export function reorderMessage(r) {
  const short = (r.short || []).map((x) => `${x.model.brand} ${x.model.model} (${x.got} of ${x.want})`).join(', ');
  return `Added ${r.added} ${r.added === 1 ? 'tyre' : 'tyres'} from ${r.order.id}.${short ? ` Not enough in stock for ${short}.` : ''}`;
}
/** The order panel: tyres grouped by size, in the order they were added. */
export function orderGroups(state, key) {
  const groups = [];
  cartTyres(state, key).forEach((t) => {
    const m = tyreModel(state, t);
    let g = groups.find((x) => x.size === sizeOf(m));
    if (!g) { g = { size: sizeOf(m), items: [] }; groups.push(g); }
    g.items.push({ tyre: t, model: m, price: cartOf(state, key).prices[t.serial] });
  });
  return groups;
}
/** Totals at the locked trade prices, and the saving against retail (excl. GST). */
export function orderSummary(state, key) {
  const c = cartOf(state, key);
  const tyres = cartTyres(state, key);
  const net = sum(tyres.map((t) => c.prices[t.serial]));
  const retail = sum(tyres.map((t) => retailPrice(state, t)));
  return Object.assign(totals(net, state.settings.gstRate), { count: tyres.length, retail, saved: Math.max(0, sum([retail, -net])) });
}

// ---------- T4 checkout ----------
export const addressLine = (a) => [a.street, a.suburb, a.city].map(str).filter(Boolean).join(', ') + (str(a.postcode) ? ' ' + str(a.postcode) : '');
/** Ready from for this order, and the delivery day (the working day after). */
export function tradeDates(state, key, now) {
  const ready = readyFrom(now, cartTyres(state, key).some((t) => t.location !== 'base'), lead(state));
  return { ready, delivered: shopArrival(ready) };
}
export function tradeCheckoutErrors(f, now) {
  const e = {};
  if (f.deliver === 'other') {
    if (!str(f.street)) e.street = 'Enter the street address.';
    if (!str(f.suburb)) e.suburb = 'Enter the suburb.';
    if (!str(f.city)) e.city = 'Enter the town or city.';
    if (!isPostcode(f.postcode)) e.postcode = 'Enter the 4-digit postcode.';
  }
  if (!isCardNumber(f.cardNo)) e.cardNo = 'Enter the 16-digit card number.';
  const ex = cardExpiryError(f.expiry, now);
  if (ex) e.expiry = ex;
  if (!/^\d{3,4}$/.test(str(f.cvc))) e.cvc = 'Enter the 3 or 4 digits on the back of the card.';
  return e;
}
/** What createOrderFromCart needs for a trade order: contact, delivery, card payment and the reference. */
export function tradeOrderDetails(state, acc, f) {
  const c = acc.contact || {};
  const [first, ...rest] = str(c.name || acc.name).split(' ');
  const other = f.deliver === 'other';
  const address = other ? addressLine(f) : (acc.address || '');
  return {
    contact: { first, last: rest.join(' '), email: c.email || '', phone: c.phone || '' },
    delivery: { type: 'trade', shopId: other ? null : (acc.shopId || null), address, other },
    payment: { method: 'card', status: 'Paid', last4: digits(f.cardNo).slice(-4) },
    reference: str(f.reference) || null
  };
}

// ---------- T5 orders and invoices ----------
export const ORDER_FILTERS = [['all', 'All'], ['open', 'Open'], ['delivered', 'Delivered'], ['invoice', 'Needs invoice']];
export function filterOrders(state, accId, filter) {
  const list = tradeOrders(state, accId);
  if (filter === 'open') return list.filter((o) => tradeStatus(state, o).key !== 'delivered' && tradeStatus(state, o).key !== 'closed');
  if (filter === 'delivered') return list.filter((o) => tradeStatus(state, o).key === 'delivered');
  if (filter === 'invoice') return list.filter((o) => !o.invoiceAt);
  return list;
}
/** The three tiles: spent this month (incl. GST), tyres bought this month, saved against retail (excl. GST). */
export function monthSummary(state, accId, now) {
  const p = nz(now);
  const mine = tradeOrders(state, accId).filter((o) => { const q = nz(o.placedAt); return q.y === p.y && q.m === p.m && o.status !== 'Refunded' && o.status !== 'Cancelled'; });
  const money = mine.map((o) => orderMoney(state, o));
  return { spent: sum(money.map((x) => x.total)), tyres: mine.reduce((a, o) => a + orderCount(o), 0), saved: sum(money.map((x) => x.saved)), orders: mine.length };
}
/** Downloading the invoice clears "Needs invoice". */
export function markInvoiced(state, id, now) {
  const o = state.orders.find((x) => x.id === id);
  if (o && !o.invoiceAt) o.invoiceAt = now;
  return o;
}
export function ordersCsv(state, accId, list = tradeOrders(state, accId)) {
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [['Order', 'Date', 'Your reference', 'Tyres', 'Delivered to', 'Status', 'Excl. GST', 'GST', 'Total incl. GST']];
  list.forEach((o) => {
    const m = orderMoney(state, o); const st = tradeStatus(state, o); const d = nz(o.placedAt);
    rows.push([o.id, `${d.y + DISPLAY_YEAR_OFFSET}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`, o.reference || '', orderCount(o), deliveredTo(state, o), st.label, m.net.toFixed(2), m.gst.toFixed(2), m.total.toFixed(2)]);
  });
  return rows.map((r) => r.map(q).join(',')).join('\n');
}
export const isToday = (ms, now) => startOfDay(ms) === startOfDay(now);
