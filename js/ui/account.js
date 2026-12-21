// Pieces shared by the customer account pages (C6, C7, C8 and the tax invoice): the account menu,
// the sign-in prompt for guests, order status badges and the order's one-line descriptions.
import { url } from '../paths.js';
import { esc } from './dom.js';
import { icon } from './icons.js';
import { customerStatus } from '../logic/orders.js';

export const TICK = (size = 13, colour = 'currentColor') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${colour}" stroke-width="${size > 20 ? 2.8 : 2.4}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;display:block"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
export const QSEAL = '<span class="qseal"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="display:block;flex:none"><circle cx="12" cy="12" r="11" fill="#1FAE46"></circle><path d="M7 12.5l3 3 7-7" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></path></svg>Quality Certified</span>';

/** The account menu on C7 (Orders, My details, Addresses, Password) with Sign out. */
export function accountNav(active) {
  const item = (key, label, ico, href) => `<a href="${url(href)}"${active === key ? ' aria-current="page" class="on"' : ''}>${icon(ico, 20)}${esc(label)}</a>`;
  return `<nav aria-label="Account" class="card acc-nav">
    ${item('orders', 'Orders', 'receipt', 'site/account/orders.html')}
    ${item('details', 'My details', 'user', 'site/account/orders.html?tab=details')}
    ${item('addresses', 'Addresses', 'pin', 'site/account/orders.html?tab=addresses')}
    ${item('password', 'Password', 'lock', 'site/account/orders.html?tab=password')}
    <button type="button" class="acc-out" data-action="signout">${icon('logout', 20)}Sign out</button>
  </nav>`;
}

/** Guests see this in place of their orders. `next` is where sign-in returns to. */
export function signInPrompt(title, next) {
  return `<h1 class="d acc-h1">${esc(title)}</h1>
    <div class="card pad acc-prompt">
      <p>Sign in to see your orders, track them and download tax invoices.</p>
      <a class="btn btn-primary" href="${url('site/sign-in.html?next=' + encodeURIComponent(next))}">${icon('account', 18)}Sign in</a>
    </div>`;
}

export function statusBadge(order) {
  const st = customerStatus(order);
  if (st === 'Fitted' || st === 'Delivered') return `<span class="badge b-green">${TICK()}${esc(st)}</span>`;
  if (st === 'Refunded' || st === 'Cancelled') return `<span class="badge b-grey">${esc(st)}</span>`;
  return `<span class="badge b-blue">${esc(st)}</span>`;
}

/** "2 tyres, 195/65R15" (C7); "4 tyres, 2 sizes" when the sizes differ. */
export function itemsText(state, order) {
  const sizes = [...new Set(order.lines.map((l) => { const t = state.tyres.find((x) => x.serial === l.serial); const m = t && state.catalogue.find((x) => x.id === t.modelId); return m ? m.size : ''; }))];
  const n = order.lines.length;
  return `${n} ${n === 1 ? 'tyre' : 'tyres'}, ${sizes.length === 1 ? sizes[0] : sizes.length + ' sizes'}`;
}

/** Each tyre as "Continental EcoContact 6, 195/65R15", with "× 2" for repeats (C7 "Tyres"). */
export function tyreNames(state, order) {
  const counts = new Map();
  order.lines.forEach((l) => {
    const t = state.tyres.find((x) => x.serial === l.serial);
    const m = t && state.catalogue.find((x) => x.id === t.modelId);
    const name = m ? `${m.brand} ${m.model}, ${m.size}` : l.serial;
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  return [...counts.entries()].map(([name, n]) => n > 1 ? `${name} × ${n}` : name);
}

/** Where the order goes: the fitting shop, or the customer's address. */
export function deliveryOf(state, order) {
  if (order.delivery.type === 'shop') { const s = state.shops.find((x) => x.id === order.delivery.shopId); return { shop: s, label: 'Fitting shop', name: s ? s.name : '', address: s ? s.address : '' }; }
  const a = order.delivery.address || {};
  return { shop: null, label: 'Delivery address', name: 'To your address', address: [a.unit, a.street, a.suburb, a.city].filter(Boolean).join(', ') + (a.postcode ? ' ' + a.postcode : '') };
}
