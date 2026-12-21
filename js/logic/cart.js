// Cart, holds and the 4-tyre retail limit (BRIEF.md "Business logic 4 and 5"; requirements 15 and 18 Dec; A9).
// A cart is keyed by person: a customer id (or "guest") on the website, "trade:<account id>" in the trade shop.
import { priceOf } from './pricing.js';
import { MINUTE } from './time.js';
import { nextBest } from './matching.js';

export const isTradeKey = (key) => String(key).startsWith('trade:');

export function cartOf(state, key) {
  return state.carts[key] || null;
}
function ensureCart(state, key, now) {
  if (!state.carts[key]) state.carts[key] = { key, serials: [], prices: {}, from: {}, holdStart: now, holdUntil: now, status: 'held', failures: 0, paymentUntil: null };
  return state.carts[key];
}
export const cartTyres = (state, key) => {
  const c = cartOf(state, key);
  return c ? c.serials.map((s) => state.tyres.find((t) => t.serial === s)).filter(Boolean) : [];
};
export const cartCount = (state, key) => { const c = cartOf(state, key); return c ? c.serials.length : 0; };
export const cartNet = (state, key) => { const c = cartOf(state, key); return c ? c.serials.reduce((a, s) => a + (c.prices[s] || 0), 0) : 0; };

/** The limit (A9, default 4) counts every tyre in the cart, used and new, for retail customers only. */
export function limitCheck(state, key, adding) {
  const max = state.settings.maxPerOrder;
  const have = cartCount(state, key);
  if (isTradeKey(key) || have + adding <= max) return { ok: true, have, max, canAdd: Infinity };
  const canAdd = Math.max(0, max - have);
  return {
    ok: false, have, max, canAdd,
    title: `Up to ${max} tyres per order`,
    // Wording from Main-v8-2 limitMsg
    message: have >= max
      ? `Your cart already has ${have} tyres, the most for one order. Check out these tyres first.`
      : `Your cart already has ${have} ${have === 1 ? 'tyre' : 'tyres'}, so you can add ${canAdd} more. Lower the number on this tyre, or check out first.`
  };
}
// Tyre page: ticking one more than the limit (C1b).
export const tickLimitMessage = (state) => `You can order up to ${state.settings.maxPerOrder} tyres at a time. To choose a different tyre, remove one first with ×.`;

function holdTyre(t, key, until) { t.status = 'held'; t.holdId = key; t.holdUntil = until; }
function releaseTyre(t) { if (t.status === 'held' || t.status === 'payment-pending') { t.status = 'available'; t.holdId = null; t.holdUntil = null; } }

// Each Add to cart resets the timer to the hold time, up to the longest hold in total (A9: 15 and 30 minutes).
function resetTimer(state, c, now) {
  const s = state.settings;
  if (!c.serials.length || c.status === 'expired') c.holdStart = now;
  c.holdUntil = Math.min(now + s.holdMinutes * MINUTE, c.holdStart + s.holdMaxMinutes * MINUTE);
  c.status = 'held';
}

/**
 * Add tyres to a cart and hold them. Nothing is added if the limit blocks it or if any tyre is no longer
 * on sale (sold to someone else): the caller shows the replacement first.
 * `from` is the model whose card or tyre page added them; the cart groups tyres into sets by it.
 */
export function addToCart(state, key, serials, now, from = null) {
  const lim = limitCheck(state, key, serials.length);
  if (!lim.ok) return { ok: false, limit: lim };
  const tyres = serials.map((s) => state.tyres.find((t) => t.serial === s));
  const gone = tyres.filter((t) => !t || !(t.status === 'available' || (t.status === 'held' && t.holdId === key))).map((t, i) => t ? t.serial : serials[i]);
  if (gone.length) return { ok: false, gone };
  const c = ensureCart(state, key, now);
  if (c.status === 'expired') { c.serials = []; c.prices = {}; c.from = {}; }
  c.from = c.from || {};
  resetTimer(state, c, now);
  tyres.forEach((t) => {
    if (!c.serials.includes(t.serial)) {
      c.serials.push(t.serial);
      c.prices[t.serial] = priceOf(state, t, { trade: isTradeKey(key) }); // held prices are locked (A9)
    }
    if (from) c.from[t.serial] = from;
  });
  c.serials.forEach((s) => holdTyre(state.tyres.find((t) => t.serial === s), key, c.holdUntil));
  return { ok: true, cart: c };
}

export function removeFromCart(state, key, serials) {
  const c = cartOf(state, key);
  if (!c) return;
  serials.forEach((s) => {
    const t = state.tyres.find((x) => x.serial === s);
    if (t && t.holdId === key) releaseTyre(t);
    c.serials = c.serials.filter((x) => x !== s);
    delete c.prices[s];
    if (c.from) delete c.from[s];
  });
  if (!c.serials.length) delete state.carts[key];
}

/** "Update cart" on the tyre page swaps the held tyres for the new selection. */
export function swapInCart(state, key, removeSerials, addSerials, now, from = null) {
  const keep = cartCount(state, key) - removeSerials.filter((s) => (cartOf(state, key) || { serials: [] }).serials.includes(s)).length;
  const lim = limitCheck(state, key, 0);
  if (!isTradeKey(key) && keep + addSerials.length > lim.max) return { ok: false, limit: limitCheck(state, key, addSerials.length - (cartCount(state, key) - keep)) };
  const gone = addSerials.filter((s) => { const t = state.tyres.find((x) => x.serial === s); return !t || !(t.status === 'available' || (t.status === 'held' && t.holdId === key)); });
  if (gone.length) return { ok: false, gone };
  removeFromCart(state, key, removeSerials.filter((s) => !addSerials.includes(s)));
  return addToCart(state, key, addSerials, now, from);
}

export function emptyCart(state, key) {
  const c = cartOf(state, key);
  if (!c) return;
  c.serials.forEach((s) => { const t = state.tyres.find((x) => x.serial === s); if (t && t.holdId === key) releaseTyre(t); });
  delete state.carts[key];
}

/**
 * At expiry the tyres go back on sale. Payment pending is not released by expiry.
 * Holds by other shoppers (seed data) are released the same way. Returns the carts that expired.
 */
export function expireHolds(state, now) {
  const expired = [];
  Object.values(state.carts).forEach((c) => {
    if (c.status === 'held' && c.holdUntil <= now) {
      c.serials.forEach((s) => { const t = state.tyres.find((x) => x.serial === s); if (t && t.holdId === c.key && t.status === 'held') releaseTyre(t); });
      c.status = 'expired';
      expired.push(c.key);
    }
    if (c.status === 'payment-pending' && c.paymentUntil <= now) paymentFailed(state, c.key, now);
  });
  state.tyres.forEach((t) => { if (t.status === 'held' && !state.carts[t.holdId] && t.holdUntil && t.holdUntil <= now) releaseTyre(t); });
  return expired;
}

/** After expiry (checkout open): hold the same tyres again. Returns the serials that are gone. */
export function reHold(state, key, now) {
  const c = cartOf(state, key);
  if (!c) return { held: [], gone: [] };
  const gone = c.serials.filter((s) => { const t = state.tyres.find((x) => x.serial === s); return !t || !(t.status === 'available' || (t.status === 'held' && t.holdId === key)); });
  const held = c.serials.filter((s) => !gone.includes(s));
  c.holdStart = now;
  c.status = 'held';
  c.holdUntil = now + state.settings.holdMinutes * MINUTE;
  held.forEach((s) => holdTyre(state.tyres.find((t) => t.serial === s), key, c.holdUntil));
  return { held, gone };
}

export function expireNow(state, key, now) {
  const c = cartOf(state, key);
  if (!c || c.status !== 'held') return false;
  c.holdUntil = now;
  expireHolds(state, now);
  return true;
}

// Payment timing (A9): Pay moves the tyres to Payment pending for up to 20 minutes.
export function startPayment(state, key, now) {
  const c = cartOf(state, key);
  c.status = 'payment-pending';
  c.paymentUntil = now + state.settings.paymentPendingMinutes * MINUTE;
  c.serials.forEach((s) => { const t = state.tyres.find((x) => x.serial === s); t.status = 'payment-pending'; t.holdId = key; });
}
/** A failure returns the tyres to Held. After the set number of failures they are released. */
export function paymentFailed(state, key, now) {
  const c = cartOf(state, key);
  if (!c) return { released: true };
  c.failures = (c.failures || 0) + 1;
  if (c.failures >= state.settings.failedPaymentsBeforeRelease) {
    const serials = c.serials.slice();
    emptyCart(state, key);
    return { released: true, serials, failures: c.failures };
  }
  backToHeld(state, c, now);
  return { released: false, failures: c.failures };
}
function backToHeld(state, c, now) {
  c.status = 'held';
  c.paymentUntil = null;
  c.payment = null;
  if (c.holdUntil < now) c.holdUntil = now + state.settings.holdMinutes * MINUTE;
  c.serials.forEach((s) => holdTyre(state.tyres.find((t) => t.serial === s), c.key, c.holdUntil));
}
/** The customer cancelled at Afterpay (or the bank): the tyres go back to Held; it does not count as a failed payment. */
export function paymentCancelled(state, key, now) {
  const c = cartOf(state, key);
  if (!c) return { released: true };
  backToHeld(state, c, now);
  return { released: false, failures: c.failures || 0 };
}

/**
 * Hold the same tyres again after the hold ran out (cart "Hold them again", and checkout when its timer
 * reaches zero: requirements 18 Dec, ordering deep dive section 1 row 4). Any tyre that sold in the meantime
 * is replaced by the next best match for its set. Returns [{ gone, by }] with the tyres (by is null when
 * nothing matches).
 */
export function reHoldReplacing(state, key, now) {
  const c0 = cartOf(state, key);
  if (!c0) return [];
  const from = Object.assign({}, c0.from || {});
  const r = reHold(state, key, now);
  return r.gone.map((g) => {
    const set = from[g];
    removeFromCart(state, key, [g]);
    const rest = cartOf(state, key) ? cartOf(state, key).serials : [];
    const nb = set ? nextBest(state, set, rest.filter((x) => from[x] === set), { holdId: key }) : null;
    if (nb) addToCart(state, key, [nb.serial], now, set);
    return { gone: state.tyres.find((t) => t.serial === g), by: nb || null, set };
  });
}

/**
 * Check before you order (C3b): the confirmation is stored with the serials it covers, as the record that the
 * customer confirmed the specification (requirements 15 Dec, development notes). Any change to the tyres
 * clears it, so the pop-up appears again at Checkout (deep dive section 5 row 7).
 */
export function confirmSpec(state, key, now) {
  const c = cartOf(state, key);
  if (!c) return null;
  c.spec = { at: now, serials: c.serials.slice() };
  return c.spec;
}
export function specConfirmed(state, key) {
  const c = cartOf(state, key);
  if (!c || !c.spec || !c.serials.length) return false;
  return c.spec.serials.slice().sort().join() === c.serials.slice().sort().join();
}

/**
 * Signing in keeps the guest's cart (requirements 15 Dec: guest checkout with a Sign in link). If the account
 * already has a cart, the guest's tyres join it while the retail limit allows; the rest go back on sale.
 */
export function moveCart(state, fromKey, toKey, now) {
  const a = cartOf(state, fromKey);
  if (!a || fromKey === toKey) return { moved: 0, released: [] };
  const b = cartOf(state, toKey);
  if (!b || !b.serials.length || b.status === 'expired') {
    delete state.carts[fromKey];
    a.key = toKey;
    state.carts[toKey] = a;
    a.serials.forEach((s) => { const t = state.tyres.find((x) => x.serial === s); if (t && t.holdId === fromKey) t.holdId = toKey; });
    return { moved: a.serials.length, released: [] };
  }
  const room = isTradeKey(toKey) ? Infinity : Math.max(0, state.settings.maxPerOrder - b.serials.length);
  const take = a.status === 'held' ? a.serials.slice(0, room) : [];
  const released = a.serials.filter((s) => !take.includes(s));
  const from = Object.assign({}, a.from || {});
  emptyCart(state, fromKey);
  take.forEach((s) => addToCart(state, toKey, [s], now, from[s] || null));
  return { moved: take.length, released };
}
