// Orders, statuses, Ready from dates and GST (BRIEF.md "Business logic 6"; requirements 11, 15 and 18 Dec).
import { totals, sum, priceOf } from './pricing.js';
import { nz, addWorkingDays, nextWorkingDay, addWorkingHours, startOfDay, addDays } from './time.js';
import { cartOf, emptyCart } from './cart.js';
import { message } from '../data/templates.js';
import { planCollection } from './providers.js';
import { dayShort, dayMed, dateShort, time } from '../ui/format.js';

export const RETAIL_STATUSES = ['Paid', 'Awaiting provider', 'Set aside', 'Collected', 'Packed', 'Dispatched', 'Delivered to shop', 'Delivered', 'Fitted'];
export const CLOSED = ['Fitted', 'Delivered', 'Cancelled', 'Refunded'];

export const orderById = (state, id) => state.orders.find((o) => o.id === id);
export const orderNet = (order) => sum(order.lines.map((l) => l.price));
export const orderTotals = (state, order) => totals(orderNet(order), state.settings.gstRate);

/** Collection runs are on Tuesdays and Thursdays. */
export const isRunDay = (ms) => [2, 4].includes(nz(ms).wd);
export function firstRunDayFrom(ms) { let t = startOfDay(ms); while (!isRunDay(t)) t = addDays(t, 1); return t; }

/**
 * Ready from (BRIEF.md "Mock data"): every tyre at the base: the next working day. Any tyre at a provider site:
 * the first collection run day at least 2 working days after the order.
 * Check: placed Monday 10 Nov, ready Thursday 13 Nov; base-only placed Thursday 6 Nov, ready Friday 7 Nov.
 */
/** A9 "Collection lead time": work days added to Ready from when a tyre is at a provider site. */
export const lead = (state) => (state && state.settings && state.settings.collectionLeadDays != null ? state.settings.collectionLeadDays : 1);
export function readyFrom(placedAt, anyAtProvider, leadDays = 1) {
  return anyAtProvider ? firstRunDayFrom(addWorkingDays(placedAt, 1 + Math.max(0, +leadDays || 0))) : nextWorkingDay(placedAt);
}
/** Delivery to a fitting shop is the working day after Ready from. */
export const shopArrival = (ready) => nextWorkingDay(ready);
export const orderReadyFrom = (state, order) => {
  if (order.readyFrom) return order.readyFrom;
  return readyFrom(order.placedAt, order.lines.some((l) => l.source !== 'base'), lead(state));
};
/** The provider has 4 working hours to set a sold tyre aside (A9). */
export const setAsideDeadline = (state, soldAt) => addWorkingHours(soldAt, state.settings.setAsideHours);

export function nextOrderId(state) { return 'TW-' + (state.seq.order++); }

function deliveryLine(state, order) {
  if (order.delivery.type === 'shop') { const s = state.shops.find((x) => x.id === order.delivery.shopId); return s ? `We deliver them to ${s.name}, who will contact you to book a fitting.` : ''; }
  if (order.delivery.type === 'trade') return `We deliver them to ${order.delivery.address || 'your shop'}.`;
  return 'We deliver them to your address by courier.';
}

/**
 * Create an order from a cart after a successful payment. Base tyres become Sold (to pack); provider tyres
 * become Awaiting provider and the provider is texted and emailed with no customer details.
 * Returns { order, messages }.
 */
export function createOrderFromCart(state, key, details, now) {
  const c = cartOf(state, key);
  const trade = key.startsWith('trade:');
  const id = nextOrderId(state);
  const lines = c.serials.map((s) => { const t = state.tyres.find((x) => x.serial === s); return Object.assign({ serial: s, price: c.prices[s], source: t.location === 'base' ? 'base' : t.providerId }, trade ? { retail: priceOf(state, t) } : {}); });
  const anyProvider = lines.some((l) => l.source !== 'base');
  const order = {
    id, kind: trade ? 'trade' : 'retail', placedAt: now, lines,
    customerId: trade ? undefined : details.customerId, contact: details.contact || null, tradeId: trade ? key.slice(6) : undefined,
    delivery: details.delivery, payment: details.payment, specConfirmedAt: details.specConfirmedAt || null, spec: details.spec || null,
    status: anyProvider ? 'Awaiting provider' : 'Paid', readyFrom: readyFrom(now, anyProvider, lead(state)), events: [{ at: now, what: 'Paid' }], reference: details.reference || null
  };
  const messages = [];
  const byProvider = {};
  lines.forEach((l) => {
    const t = state.tyres.find((x) => x.serial === l.serial);
    t.orderId = id; t.holdId = null; t.holdUntil = null; t.soldAt = now;
    if (l.source === 'base') t.status = 'sold';
    else { t.status = 'awaiting-provider'; t.setAsideBy = setAsideDeadline(state, now); planCollection(state, t.serial, now); (byProvider[l.source] = byProvider[l.source] || []).push(t); }
  });
  if (anyProvider) order.setAsideBy = setAsideDeadline(state, now);
  state.orders.unshift(order);
  emptyCart(state, key);
  const name = details.contact ? details.contact.first : '';
  const to = details.contact ? details.contact.email : '';
  const count = lines.length === 1 ? '1 tyre' : lines.length + ' tyres';
  const ref = { order: id };
  if (trade) {
    // Trade buyer confirmation (A15 "Trade order placed", added 21 Dec 2026)
    const acc = (state.tradeAccounts || []).find((a) => a.id === order.tradeId);
    const c = (acc && acc.contact) || {};
    const m = message(state, 'trade-order-placed', to || c.email || (acc ? acc.name : ''), { order_no: id, contact_name: name || String(c.name || '').split(' ')[0], business_name: acc ? acc.name : '', count, ready_from: dayShort(order.readyFrom) }, { ref });
    if (m) messages.push(m);
  } else {
    // Customer confirmation (A15 "Order confirmed")
    const m = message(state, 'order-confirmed', to, { order_no: id, customer_name: name, ready_from: dayShort(order.readyFrom), delivery_line: deliveryLine(state, order) }, { ref });
    if (m) messages.push(m);
    // The installer shop the customer picked (A15 "New fitting job", added 21 Dec 2026)
    const shop = order.delivery && order.delivery.type === 'shop' ? state.shops.find((x) => x.id === order.delivery.shopId) : null;
    if (shop) {
      const mf = message(state, 'fitting-job', shopContact(state, shop), { order_no: id, customer_name: name, shop_name: shop.name, count, ready_from: dayShort(shopArrival(order.readyFrom)) }, { ref: { order: id, aud: 'installer' }, mobile: shopPhone(state, shop) });
      if (mf) messages.push(mf);
    }
  }
  // Provider set-aside requests (A15 "Tyres sold, please set aside"): no customer details
  Object.entries(byProvider).forEach(([pid, tyres]) => {
    const p = state.providers.find((x) => x.id === pid);
    const run = firstRunDayFrom(addWorkingDays(now, 2));
    const vals = { count: tyres.length === 1 ? '1 tyre' : tyres.length + ' tyres', tyres: tyres.map((t) => t.serial).join(', '), deadline: time(order.setAsideBy) + ' ' + dayShort(order.setAsideBy), collection_day: dayShort(run) };
    const mm = message(state, 'set-aside', p.name, vals, { ref: { provider: pid, serials: tyres.map((t) => t.serial) }, mobile: p.contact && p.contact.mobile });
    if (mm) messages.push(mm);
  });
  return { order, messages };
}

/** What the customer sees: plain steps, never provider names or locations (C6, C7). */
export function customerSteps(state, order) {
  const ready = orderReadyFrom(state, order);
  const shop = order.delivery.type === 'shop' ? state.shops.find((s) => s.id === order.delivery.shopId) : null;
  const idx = RETAIL_STATUSES.indexOf(order.status);
  const past = (status) => RETAIL_STATUSES.indexOf(status) <= idx && idx >= 0;
  const steps = [
    { label: 'Order placed and paid', sub: `${dateShort(order.placedAt)}, ${time(order.placedAt)}`, done: true },
    { label: 'We are preparing your tyres', sub: `Ready from ${dayMed(ready)}. Being checked and packed`, done: past('Packed') },
    shop ? { label: `Delivered to ${shop.name}`, sub: past('Delivered to shop') ? '' : 'We will email you', done: past('Delivered to shop') }
      : { label: 'Delivered to your address', sub: past('Dispatched') ? 'On its way by courier' : 'We will email you', done: past('Delivered') },
    shop ? { label: 'Fitting booked by the shop', sub: '', done: !!order.fitting || past('Fitted') } : null,
    shop ? { label: 'Fitted', sub: '', done: past('Fitted') } : null
  ].filter(Boolean);
  const cur = steps.findIndex((s) => !s.done);
  if (cur >= 0) steps[cur].now = true;
  return steps;
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
/**
 * "What happens next" on the order confirmation (C6): prepare, deliver (to the shop or the address), fitting, done.
 * Dates come from Ready from; the step in progress follows the order's status.
 */
export function confirmationSteps(state, order) {
  const ready = orderReadyFrom(state, order);
  const shop = order.delivery.type === 'shop' ? state.shops.find((s) => s.id === order.delivery.shopId) : null;
  const n = order.lines.length;
  const cust = state.customers.find((c) => c.id === order.customerId) || order.contact || {};
  const idx = RETAIL_STATUSES.indexOf(order.status);
  const past = (status) => idx >= 0 && RETAIL_STATUSES.indexOf(status) <= idx;
  const they = n === 1 ? 'it arrives' : 'they arrive';
  const steps = shop ? [
    { label: 'We prepare your tyres', sub: `Ready from ${dayMed(ready)}. ${n === 1 ? 'Your tyre is' : `Your ${WORDS[n] || n} tyres are`} checked and packed.`, done: past('Packed') },
    { label: `Delivered to ${shop.name}`, sub: `Estimated ${dayMed(shopArrival(ready))}. We will email you when ${they}.`, done: past('Delivered to shop') },
    { label: 'The shop contacts you to book a fitting', sub: `They will call or text ${cust.mobile || 'you'}.`, done: !!order.fitting || past('Fitted') },
    { label: 'Fitted and done', sub: 'Your order is marked complete once the shop confirms.', done: past('Fitted') }
  ] : [
    { label: 'We prepare your tyres', sub: `Ready from ${dayMed(ready)}. ${n === 1 ? 'Your tyre is' : `Your ${WORDS[n] || n} tyres are`} checked and packed.`, done: past('Packed') },
    { label: 'Delivered to your address', sub: `By courier: [delivery time and fee to be confirmed]. We will email you when ${n === 1 ? 'it is' : 'they are'} on the way.`, done: past('Delivered') },
    { label: 'Delivered and done', sub: 'Your order is marked complete once the courier confirms delivery.', done: past('Delivered') }
  ];
  const cur = steps.findIndex((x) => !x.done);
  if (cur >= 0) steps[cur].now = true;
  return steps;
}

/** A short status the customer sees (C7): Preparing, Delivered, Fitted. */
export function customerStatus(order) {
  if (order.status === 'Fitted') return 'Fitted';
  if (order.status === 'Delivered') return 'Delivered';
  if (order.status === 'Delivered to shop') return 'At the shop';
  if (order.status === 'Dispatched') return 'On its way';
  if (order.status === 'Refunded' || order.status === 'Cancelled') return order.status;
  return 'Preparing';
}

/** Move an order on (A5, T7) and record the event. Returns the A15 messages to send. */
export function advanceOrder(state, id, status, now, extra = {}) {
  const o = orderById(state, id);
  o.status = status;
  o.events.push({ at: now, what: status });
  Object.assign(o, extra);
  const tyreStatus = { 'Packed': 'packed', 'Dispatched': 'dispatched', 'Delivered to shop': 'delivered', 'Delivered': 'delivered', 'Fitted': 'fitted' }[status];
  if (tyreStatus) o.lines.forEach((l) => { const t = state.tyres.find((x) => x.serial === l.serial); if (t) t.status = tyreStatus; });
  // Guests have no account: their emails go to the contact details given at checkout.
  const cust = state.customers.find((c) => c.id === o.customerId) || o.contact;
  const shop = state.shops.find((s) => s.id === (o.delivery || {}).shopId);
  const addr = o.delivery && o.delivery.type === 'address' ? addressLine(o.delivery.address) : '';
  const vals = { order_no: o.id, customer_name: cust ? cust.first : '', shop_name: shop ? shop.name : 'your address', shop_address: shop ? shop.address : '', tracking_link: o.tracking || '[tracking link]', address: addr || 'your address' };
  const map = { 'Dispatched': 'order-dispatched', 'Delivered to shop': 'delivered-to-shop', 'Delivered': 'order-delivered', 'Fitted': 'fitted' };
  const msgs = [];
  if (map[status] && o.kind === 'retail' && cust) { const m = message(state, map[status], cust.email, vals, { ref: { order: o.id }, mobile: cust.mobile }); if (m) msgs.push(m); }
  // "Order dispatched" also goes to the installer shop (A15: To Customer, installer shop)
  if (status === 'Dispatched' && o.kind === 'retail' && shop) { const m = message(state, 'order-dispatched', shopContact(state, shop), vals, { ref: { order: o.id, aud: 'installer' }, mobile: shopPhone(state, shop) }); if (m) msgs.push(m); }
  return msgs;
}
const addressLine = (a) => (a ? [a.unit && a.street ? `${a.unit}/${a.street}` : a.street, a.suburb, a.city].filter(Boolean).join(', ') : '');
/** Where a message to an installer shop goes: its trade account's email, or the shop's name. */
export function shopContact(state, shop) {
  const acc = (state.tradeAccounts || []).find((a) => a.id === shop.tradeId);
  return (acc && acc.contact && acc.contact.email) || shop.name;
}
function shopPhone(state, shop) {
  const acc = (state.tradeAccounts || []).find((a) => a.id === shop.tradeId);
  return (acc && acc.contact && acc.contact.phone) || '';
}
