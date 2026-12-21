// Customer accounts (C0, C6 "Create an account"). Guests can check out without one (requirements 15 Dec,
// open question 2). The prototype has no real passwords: signing in picks a sample person.
import { isEmail } from './checkout.js';
import { moveCart } from './cart.js';

export const MIN_PASSWORD = 10; // C0: "At least 10 characters"

export const customerByEmail = (state, email) =>
  state.customers.find((c) => c.email.toLowerCase() === String(email || '').trim().toLowerCase()) || null;

/** Errors for "Create an account", keyed by field. */
export function accountErrors(state, { first, last, email, password }, { names = true } = {}) {
  const e = {};
  if (names && !String(first || '').trim()) e.first = 'Enter your first name.';
  if (names && !String(last || '').trim()) e.last = 'Enter your last name.';
  if (!String(email || '').trim()) e.email = 'Enter your email address.';
  else if (!isEmail(email)) e.email = 'Enter an email address like name@example.co.nz.';
  else if (customerByEmail(state, email)) e.email = 'An account with this email already exists. Sign in instead.';
  if (String(password || '').length < MIN_PASSWORD) e.password = `Choose a password of at least ${MIN_PASSWORD} characters.`;
  return e;
}

export function createAccount(state, { first, last, email, mobile = '' }) {
  const base = String(first || 'customer').toLowerCase().replace(/[^a-z0-9]/g, '') || 'customer';
  let id = base;
  for (let n = 2; state.customers.some((c) => c.id === id); n++) id = base + '-' + n;
  const c = { id, first: String(first).trim(), last: String(last).trim(), email: String(email).trim(), mobile: String(mobile).trim(), addresses: [] };
  state.customers.push(c);
  return c;
}

/** Sign in on the website: the guest's cart comes along (cart.js moveCart). */
export function signIn(state, customerId, now) {
  const from = state.persons.site || 'guest';
  state.persons.site = customerId;
  return moveCart(state, from, customerId, now);
}
/** Sign out: the cart stays with the account; the browser goes back to being a guest. */
export function signOut(state) { state.persons.site = 'guest'; }

/** C6 "Create an account" after a guest order: the order joins the new account. */
export function claimGuestOrder(state, orderId, customerId) {
  const o = state.orders.find((x) => x.id === orderId);
  if (o && !o.customerId) o.customerId = customerId;
  return o;
}

/** A customer's orders on C7, newest first: their own, and guest orders placed with their email address. */
export function ordersFor(state, customerId) {
  const c = state.customers.find((x) => x.id === customerId);
  if (!c) return [];
  const mail = c.email.toLowerCase();
  return state.orders.filter((o) => o.kind === 'retail' && (o.customerId === c.id || (!o.customerId && o.contact && o.contact.email.toLowerCase() === mail)))
    .sort((a, b) => b.placedAt - a.placedAt);
}
