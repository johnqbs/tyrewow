// Checkout (C10): delivery choices, fitting shops, validation and payment outcomes.
// Sources: BRIEF.md "Business logic 5 and 6"; requirements 15 Dec section 6 (one-page checkout) and the
// ordering deep dive of 18 Dec (section 5 "Checkout: details, delivery and fitting shops" and section 6
// "Payment and creating the order"); provider stock section 6 (Ready from and next free fitting).
import { SUBURBS, SHOP_POS, DEFAULT_AREA } from '../data/places.js';
import { DISPLAY_YEAR_OFFSET } from '../data/seed.js';
import { readyFrom, lead, shopArrival, createOrderFromCart } from './orders.js';
import { addWorkingDays, nz } from './time.js';
import { cartOf, cartTyres, startPayment, paymentFailed, paymentCancelled } from './cart.js';

/** A9 "Delivery options and Afterpay": private address delivery can be switched off ("Coming soon"). */
export function deliveryChoices(state) {
  const s = state.settings;
  return { address: s.privateDelivery !== false, shop: s.fittingShops !== false, afterpay: s.afterpay !== false };
}

/** Ready from if the cart were ordered now: the slowest tyre decides (a tyre at a provider needs a collection run). */
export function cartReadyFrom(state, key, now) {
  return readyFrom(now, cartTyres(state, key).some((t) => t.location !== 'base'), lead(state));
}

// ---------- Fitting shops ----------
/** A suburb name (or its start) or a 4-digit postcode. */
export function findArea(q) {
  const t = String(q || '').trim().toLowerCase();
  if (!t) return null;
  if (/^\d{4}$/.test(t)) return SUBURBS.find((s) => s.postcode === t) || null;
  return SUBURBS.find((s) => s.name.toLowerCase() === t) || SUBURBS.find((s) => s.name.toLowerCase().startsWith(t)) || null;
}
const rad = (d) => (d * Math.PI) / 180;
/** Distance by road, estimated as 1.35 times the straight line, to one decimal place. */
export function roadKm(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 1.35 * 10) / 10;
}
/** A shop is offered only while it is active and its trade account is an active installer (deep dive section 5 row 5; A7 "Paused"). */
export function isActiveInstaller(state, shop) {
  if (!shop || !shop.active) return false;
  const acc = state.tradeAccounts.find((a) => a.id === shop.tradeId);
  return !acc || (acc.status === 'Active' && acc.roles.includes('Installer'));
}
/** The shop's next free fitting: its first free working day on or after the tyres reach it (Ready from, then delivery to the shop). */
export const nextFreeFitting = (shop, ready) => addWorkingDays(shopArrival(ready), shop.fitLag || 0);

/**
 * The shop list on C10: active installers, nearest first. From the default area (Mt Roskill) the distances are the
 * board's; from any other suburb or postcode they are estimated. Returns null for an area it cannot find.
 */
export function fittingShops(state, { area = DEFAULT_AREA, ready = null, limit = 4 } = {}) {
  const origin = findArea(area);
  if (!origin) return null;
  const board = origin.name === DEFAULT_AREA;
  return state.shops.filter((s) => isActiveInstaller(state, s)).map((shop) => ({
    shop,
    km: board ? shop.km : roadKm(origin, SHOP_POS[shop.id] || origin),
    next: ready ? nextFreeFitting(shop, ready) : null
  })).sort((a, b) => a.km - b.km).slice(0, limit);
}

// ---------- Validation (BRIEF.md "Business logic 6") ----------
const str = (v) => String(v == null ? '' : v).trim();
export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(str(v));
/** NZ mobile numbers start 02 (or +64 2) and have 9 to 11 digits, for example 021 000 0000. */
export const isNZMobile = (v) => /^(?:\+?64|0)2\d{7,9}$/.test(str(v).replace(/[\s\-()]/g, ''));
export const isPostcode = (v) => /^\d{4}$/.test(str(v));
/** Tyres cannot go to a PO Box, private bag or parcel locker (deep dive section 5 row 3). */
export const isPOBox = (v) => /\b(p\.?\s*o\.?\s*box|post\s*office\s*box|private\s*bag|parcel\s*locker)\b/i.test(str(v));
/** Card numbers pass the Luhn check (the payment provider's hosted fields would do this in the product). */
export function isCardNumber(v) {
  const d = str(v).replace(/[\s-]/g, '');
  if (!/^\d{13,19}$/.test(d)) return false;
  let sum = 0;
  [...d].reverse().forEach((c, i) => { let n = +c; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; });
  return sum % 10 === 0;
}
/** "MM / YY", not before the current month (display year: see seed.js). */
export function cardExpiryError(v, now) {
  const m = str(v).match(/^(\d{1,2})\s*\/\s*(\d{2})$/);
  if (!m || +m[1] < 1 || +m[1] > 12) return 'Enter the expiry date as MM / YY.';
  const p = nz(now);
  const y = 2000 + +m[2];
  const cy = p.y + DISPLAY_YEAR_OFFSET;
  if (y < cy || (y === cy && +m[1] < p.m)) return 'This card has expired. Use another card.';
  return '';
}

function addressErrors(f, pre, e, delivery) {
  const k = (n) => pre + n;
  const what = pre ? 'the billing ' : 'your ';
  if (!str(f[k('street')])) e[k('street')] = `Enter ${what}street address.`;
  else if (delivery && (isPOBox(f[k('street')]) || isPOBox(f[k('unit')]))) e[k('street')] = 'We cannot deliver tyres to a PO Box. Enter a street address, or choose a fitting shop.';
  if (!str(f[k('suburb')])) e[k('suburb')] = 'Enter the suburb.';
  if (!str(f[k('city')])) e[k('city')] = 'Enter the city.';
  if (!str(f[k('postcode')])) e[k('postcode')] = 'Enter the postcode.';
  else if (!isPostcode(f[k('postcode')])) e[k('postcode')] = 'Enter a 4-digit postcode.';
}

/**
 * Every error on the checkout form, keyed by field: required fields, email format, NZ mobile, 4-digit postcode,
 * no PO Box for address delivery, the card fields and, when needed, the billing address.
 * f: { first, last, email, mobile, dl: 'addr'|'shop', street, unit, suburb, city, postcode, shopId,
 *      pm: 'card'|'ap', cardNo, cardExp, cardCvc, cardName, same, bstreet, bsuburb, bcity, bpostcode }
 */
export function validateCheckout(state, f, now) {
  const e = {};
  const ch = deliveryChoices(state);
  if (!str(f.first)) e.first = 'Enter your first name.';
  if (!str(f.last)) e.last = 'Enter your last name.';
  if (!str(f.email)) e.email = 'Enter your email address.';
  else if (!isEmail(f.email)) e.email = 'Enter an email address like name@example.co.nz.';
  if (!str(f.mobile)) e.mobile = 'Enter your mobile number.';
  else if (!isNZMobile(f.mobile)) e.mobile = 'Enter a New Zealand mobile number, for example 021 000 0000.';
  if (f.dl === 'addr') {
    if (!ch.address) e.dl = 'Delivery to your address is coming soon. Choose a partner tyre shop.';
    else addressErrors(f, '', e, true);
  } else if (!isActiveInstaller(state, state.shops.find((s) => s.id === f.shopId))) e.shopId = 'Choose a partner tyre shop.';
  if (f.pm === 'ap') {
    if (!ch.afterpay) e.pm = 'Afterpay is not available. Pay by card.';
  } else {
    if (!isCardNumber(f.cardNo)) e.cardNo = 'Enter a valid card number.';
    const ex = cardExpiryError(f.cardExp, now);
    if (ex) e.cardExp = ex;
    if (!/^\d{3,4}$/.test(str(f.cardCvc))) e.cardCvc = 'Enter the 3 or 4 digit security code.';
    if (!str(f.cardName)) e.cardName = 'Enter the name on the card.';
    if (f.dl !== 'addr' || !f.same) addressErrors(f, 'b', e, false);
  }
  return e;
}

/** The order details kept with the payment attempt: never the card number, only its last 4 digits. */
export function orderDetails(state, f, customerId) {
  const delivery = f.dl === 'addr'
    ? { type: 'address', address: { street: str(f.street), unit: str(f.unit), suburb: str(f.suburb), city: str(f.city), postcode: str(f.postcode) }, instructions: str(f.instr) }
    : { type: 'shop', shopId: f.shopId };
  const method = f.pm === 'ap' ? 'afterpay' : 'card';
  return {
    customerId: customerId || null,
    contact: { first: str(f.first), last: str(f.last), email: str(f.email), mobile: str(f.mobile) },
    delivery,
    payment: { method, status: 'Paid', last4: method === 'card' ? str(f.cardNo).replace(/\D/g, '').slice(-4) : null }
  };
}

// ---------- Payment (BRIEF.md "Business logic 5"; A9 payment pending and failed payments) ----------
export const PAYMENT_OUTCOMES = [
  ['success', 'Success'], ['declined', 'Declined'], ['3ds', '3-D Secure wait (10 seconds)'], ['afterpay-cancelled', 'Afterpay cancelled']
];
const WAIT = { '3ds': 10000 };
const DEFAULT_WAIT = 1500;

/**
 * Pay: the tyres move to Payment pending (up to 20 minutes, which hold expiry does not release) while the bank
 * answers. One attempt at a time (deep dive section 6 row 1). The outcome is the demo tools' "Next payment",
 * which then returns to success.
 */
export function beginPayment(state, key, details, now) {
  const c = cartOf(state, key);
  if (!c || c.status !== 'held' || !c.serials.length) return null;
  const outcome = state.nextPayment || 'success';
  state.nextPayment = 'success';
  startPayment(state, key, now);
  c.payment = { method: details.payment.method, outcome, at: now, readyAt: now + (WAIT[outcome] || DEFAULT_WAIT), details };
  return c.payment;
}

/**
 * The bank's answer, once it is due. Success creates the order (with the stored specification confirmation),
 * empties the cart and logs the confirmation email. A decline returns the tyres to Held; after the set number
 * of failures they are released. A cancel at Afterpay returns them to Held without counting as a failure.
 */
export function settlePayment(state, key, now) {
  const c = cartOf(state, key);
  if (!c || c.status !== 'payment-pending' || !c.payment || now < c.payment.readyAt) return null;
  const p = c.payment;
  if (p.outcome === 'declined') {
    const r = paymentFailed(state, key, now);
    return { status: 'declined', method: p.method, released: r.released, failures: r.failures, left: Math.max(0, state.settings.failedPaymentsBeforeRelease - r.failures) };
  }
  if (p.outcome === 'afterpay-cancelled') { paymentCancelled(state, key, now); return { status: 'cancelled', method: p.method }; }
  const details = Object.assign({}, p.details, { spec: c.spec || null, specConfirmedAt: c.spec ? c.spec.at : null });
  const { order, messages } = createOrderFromCart(state, key, details, now);
  return { status: 'paid', order, messages };
}
