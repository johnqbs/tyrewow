// Demo tool actions (BRIEF.md "Demo tools"): the events a real system would get from time passing, other
// customers, banks and providers. Each function changes the state passed in and returns what happened, so
// tests.html can check it; js/demo/tools.js writes them through the store with an audit entry marked demo.
import { cannotFind, applyStockChecks } from '../logic/providers.js';
import { cartOf, expireNow } from '../logic/cart.js';
import { approveApplication, approvalErrors, TIERS } from '../logic/partners.js';
import { createClaim, PROBLEMS } from '../logic/claims.js';
import { firstRunDayFrom } from '../logic/orders.js';
import { addWorkingHours, addDays, nz, fromNZ, DAY, HOUR, MINUTE } from '../logic/time.js';

// ---------- Clock ----------
export const CLOCK_STEPS = [
  ['15m', '+15 minutes'], ['1h', '+1 hour'], ['4wh', '+4 working hours'],
  ['run', 'Next collection run day'], ['14d', '+14 days'], ['month', 'End of month']
];

/** Where each clock button moves the demo clock to. A run day and the month end land at 8 am. */
export function clockTarget(now, step) {
  if (step === '15m') return now + 15 * MINUTE;
  if (step === '1h') return now + HOUR;
  if (step === '4wh') return addWorkingHours(now, 4);
  if (step === '14d') return addDays(now, 14);
  if (step === 'run') { const p = nz(firstRunDayFrom(addDays(now, 1))); return fromNZ(p.y, p.m, p.d, 8, 0); }
  if (step === 'month') { const p = nz(now); return fromNZ(p.y, p.m + 1, 1, 8, 0); }
  return now;
}

// ---------- Stock ----------
const modelName = (state, t) => { const m = state.catalogue.find((x) => x.id === t.modelId); return m ? `${m.brand} ${m.model} ${m.size}` : t.modelId; };
export const tyreLabel = (state, t) => `${t.serial} · ${modelName(state, t)}${t.tread == null ? '' : ' · ' + Number(t.tread).toFixed(1) + ' mm'}`;

/**
 * Tyres "Sell a tyre to someone else" can pick: Available, or held by another cart. The tyres chosen on the
 * open tyre page come first, then that model's other tyres, then the cart's model, then every shop model.
 */
export function sellableTyres(state, { myKey = null, modelId = null, chosen = [] } = {}) {
  const ok = (t) => !t.background && (t.status === 'available' || (t.status === 'held' && t.holdId !== myKey));
  const groups = [];
  const used = new Set();
  const add = (label, list) => { const l = list.filter((t) => ok(t) && !used.has(t.serial)); l.forEach((t) => used.add(t.serial)); if (l.length) groups.push({ label, tyres: l }); };
  const cart = myKey && state.carts[myKey];
  const cartModels = cart ? [...new Set(cart.serials.map((x) => (state.tyres.find((t) => t.serial === x) || {}).modelId))] : [];
  if (chosen.length) add('Chosen on this page', chosen.map((s) => state.tyres.find((t) => t.serial === s)).filter(Boolean));
  if (modelId) add('This tyre', state.tyres.filter((t) => t.modelId === modelId));
  if (cartModels.length) add('Tyres like the ones in the cart', state.tyres.filter((t) => cartModels.includes(t.modelId)));
  add('Other tyres on the shop', state.tyres.filter((t) => !t.background));
  return groups;
}

/** The tyre becomes Sold to another customer. A hold by another cart is taken off that cart. */
export function sellTyre(state, serial, now, myKey = null) {
  const t = state.tyres.find((x) => x.serial === serial);
  if (!t || !(t.status === 'available' || (t.status === 'held' && t.holdId !== myKey))) return null;
  if (t.status === 'held') {
    const c = state.carts[t.holdId];
    if (c) { c.serials = c.serials.filter((s) => s !== serial); delete c.prices[serial]; if (c.from) delete c.from[serial]; }
  }
  t.status = 'sold';
  t.soldAt = now;
  t.soldElsewhere = true;
  t.holdId = null;
  t.holdUntil = null;
  return t;
}

/**
 * "Expire my hold and sell one tyre": the hold ends and the first held tyre is sold to someone else at once,
 * so checkout shows the next best match (S8). Returns the sold serial, or null when nothing is held.
 */
export function expireAndSell(state, key, now) {
  const c = cartOf(state, key);
  if (!c || c.status !== 'held' || !c.serials.length) return null;
  const serial = c.serials[0];
  expireNow(state, key, now);
  return sellTyre(state, serial, now, null) ? serial : null;
}

// ---------- Providers ----------
/** Sold tyres still at a provider site: "Provider cannot find a tyre" picks one. */
export const providerSoldTyres = (state) => state.tyres.filter((t) => t.providerId && t.location === 'site' && ['awaiting-provider', 'set-aside'].includes(t.status) && t.orderId);

export function providerCannotFind(state, serial, now) {
  const t = state.tyres.find((x) => x.serial === serial);
  if (!t || !providerSoldTyres(state).includes(t)) return null;
  return cannotFind(state, serial, now) || t;
}

/** "Make a stock check overdue": the provider's last check moves back past the limit, so its unsold tyres hide. */
export function makeCheckOverdue(state, providerId, now) {
  const p = state.providers.find((x) => x.id === providerId);
  if (!p) return null;
  p.lastCheck = now - state.settings.stockCheckDays * DAY - MINUTE;
  return applyStockChecks(state, now);
}

// ---------- Customers ----------
const DONE = ['Fitted', 'Delivered'];
/** Tyres on delivered or fitted retail orders with no open claim: "Report a faulty tyre" picks one. */
export function faultyCandidates(state) {
  const open = new Set(state.claims.filter((c) => c.status !== 'Closed').map((c) => c.serial));
  return state.orders.filter((o) => o.kind === 'retail' && DONE.includes(o.status))
    .flatMap((o) => (o.lines || []).filter((l) => !l.refunded && !open.has(l.serial)).map((l) => {
      const t = state.tyres.find((x) => x.serial === l.serial);
      const c = state.customers.find((x) => x.id === o.customerId);
      return { orderId: o.id, serial: l.serial, label: `${o.id} · ${l.serial}${t ? ' · ' + modelName(state, t) : ''}${c ? ' · ' + c.first + ' ' + c.last : ''}` };
    }));
}

export function reportFaulty(state, orderId, serial, now) {
  const o = state.orders.find((x) => x.id === orderId);
  if (!o || !faultyCandidates(state).some((x) => x.orderId === orderId && x.serial === serial)) return null;
  return createClaim(state, { orderId, serial, customerId: o.customerId, problem: PROBLEMS[0], text: 'Sent from the demo tools, as if from Report a problem.', photos: 1 }, now);
}

// ---------- Trade ----------
/** "Approve all trade applications": every pending one, with the roles it asked for. */
export function approveAll(state, now) {
  const out = [];
  state.applications.filter((a) => ['Pending', 'Info requested'].includes(a.status)).forEach((app) => {
    const d = { tier: TIERS[0], roles: app.wants.slice(), site: app.site || app.address || '', area: app.area || '', payoutRule: 'Standard table', settlement: 'Monthly' };
    if (!d.site && (d.roles.includes('Provider') || d.roles.includes('Installer'))) d.site = `${app.business} [address TBC]`;
    if (!d.area && d.roles.includes('Installer')) d.area = '[service area TBC]';
    if (Object.keys(approvalErrors(d)).length) return;
    const res = approveApplication(state, app.id, d, now);
    if (res) out.push(Object.assign({ app }, res));
  });
  return out;
}
