// Customer website shell and trade-portal shell: utility bar, header and footer copied from Home v8
// (signed off 1 Dec) and T3. On phones and tablets the nav moves into a slide-in menu.
import { url, asset } from '../paths.js';
import { icon, NZ_FLAG } from './icons.js';
import { esc } from './dom.js';
import { getState, subscribe } from '../store.js';

const navLink = (label, href, active, ico = '', count = null) =>
  `<a class="nav-a${ico ? ' nav-ico' : ''}" href="${url(href)}"${active ? ' aria-current="page"' : ''}>${ico}${esc(label)}${count == null ? '' : `<span class="cart-count"><span class="sr">, </span><span data-cart-count>${count}</span><span class="sr"> tyres</span></span>`}</a>`;

function utilityBar() {
  return `<div class="ubar"><div class="wrap">
    <span class="nzb">${NZ_FLAG}New Zealand Business</span>
    <a href="${url('site/info/contact.html')}">${icon('mail', 16)}Contact</a>
  </div></div>`;
}

export function cartCount(s, key) { const c = s.carts[key]; return c ? c.serials.length : 0; }

// Links for each role in the trade portal (BRIEF.md: Shop tyres, Deals and Orders for Buyer,
// Fitting jobs for Installer, My stock and payouts for Provider).
export function tradeNav(account, settings = {}) {
  const r = account ? account.roles : [];
  const out = [];
  if (r.includes('Buyer')) out.push(['Shop tyres', 'trade/shop.html', 'shop'], ...(settings.deals === false ? [] : [['Deals', 'trade/shop.html?deals=1', 'deals']]), ['Orders', 'trade/orders.html', 'orders']);
  if (r.includes('Installer')) out.push(['Fitting jobs', 'trade/fitting-jobs.html', 'fitting']);
  if (r.includes('Provider')) out.push(['My stock & payouts', 'trade/provider.html', 'provider']);
  return out;
}

function header({ main, account, active }) {
  const hasAccount = !!account;
  const accountLinks = account.map((a) =>
    (a.badge || '') + navLink(a.label, a.href, active === a.key, a.ico ? icon(a.ico, a.key === 'cart' ? 22 : 20) : '', a.count)).join('');
  return `<header class="hdr"><div class="wrap">
    <a class="logo" href="${url(main.home)}" aria-label="Tyrewow home"><img src="${asset('logo-tyrewow.png')}" alt="Tyrewow, certified used tyres" width="157" height="52"></a>
    <nav class="nav-links" aria-label="Main">${main.links.map(([l, h, k]) => navLink(l, h, active === k)).join('')}</nav>
    ${hasAccount ? `<nav class="nav-links acct" aria-label="Account">${accountLinks}</nav>` : ''}
    <div class="hdr-mobile">
      ${main.cart ? `<a class="nav-a nav-ico" href="${url(main.cart.href)}" data-cart-link aria-label="Cart, ${main.cart.count} tyres">${icon('cart', 22)}<span class="cart-label">Cart</span><span class="cart-count" data-cart-count>${main.cart.count}</span></a>` : ''}
      <button type="button" class="menu-btn" data-shell="menu" aria-expanded="false" aria-controls="site-drawer" aria-label="Menu">${icon('menu', 22)}</button>
    </div>
  </div></header>`;
}

function drawer({ main, account, who }) {
  const links = main.links.concat(account.filter((a) => a.key !== 'cart').map((a) => [a.label, a.href]));
  return `<div class="drawer-back" data-shell="close" hidden></div>
  <div class="drawer" id="site-drawer" role="dialog" aria-modal="true" aria-label="Menu" hidden>
    <div class="drawer-head"><img src="${asset('logo-tyrewow.png')}" alt="Tyrewow" height="36" style="height:36px;width:auto">
      <button type="button" class="iconbtn" data-shell="close" aria-label="Close menu">${icon('close', 18)}</button></div>
    ${who ? `<div class="who">${esc(who)}</div>` : ''}
    <nav aria-label="Menu">${links.map(([l, h]) => `<a href="${url(h)}">${esc(l)}</a>`).join('')}</nav>
  </div>`;
}

function footer() {
  const col = (title, links) => `<div class="fcol"><div class="fh">${title}</div>${links.map(([l, h]) => `<a href="${url(h)}">${esc(l)}</a>`).join('')}</div>`;
  return `<footer class="ftr" id="contact"><div class="wrap">
    <div class="cols">
      <div class="brand">
        <img src="${asset('logo-tyrewow-on-dark.png')}" alt="Tyrewow, certified used tyres" width="193" height="64" loading="lazy">
        <p>Quality-certified used tyres for vehicle owners and tyre shops across New Zealand.</p>
        <div class="phone">[0800 000 000]</div>
        <div class="mail">[email address]</div>
      </div>
      ${col('Shop', [['All Tyres', 'site/index.html#shop'], ['Tyre Sizing Guide', 'site/info/sizing.html'], ['Cart', 'site/cart.html']])}
      ${col('Company', [['About Us', 'site/about.html'], ['Trade Accounts', 'trade/apply.html'], ['Installer Partners', 'trade/apply.html'], ['Contact Us', 'site/info/contact.html']])}
      ${col('Support', [['Delivery & Fitting', 'site/info/delivery.html'], ['Warranty', 'site/info/warranty.html'], ['Returns Policy', 'site/info/returns.html'], ['Terms & Conditions', 'site/info/terms.html'], ['Privacy', 'site/info/privacy.html']])}
    </div>
    <div class="legal"><span>© 2026 Tyrewow. All rights reserved.</span><span>Certified Used Tyres</span></div>
  </div></footer>`;
}

function wireDrawer(root) {
  const d = root.querySelector('#site-drawer');
  const back = root.querySelector('.drawer-back');
  const btn = root.querySelector('[data-shell="menu"]');
  const open = (on) => {
    d.hidden = !on; back.hidden = !on;
    btn.setAttribute('aria-expanded', String(on));
    document.body.style.overflow = on ? 'hidden' : '';
    if (on) d.querySelector('a,button').focus(); else btn.focus();
  };
  btn.addEventListener('click', () => open(true));
  root.addEventListener('click', (e) => { if (e.target.closest('[data-shell="close"]')) open(false); });
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
}

function mount(parts) {
  const main = document.getElementById('main');
  const top = document.createElement('div');
  top.innerHTML = '<a class="skip" href="#main">Skip to content</a>' + parts.top;
  document.body.prepend(...top.childNodes);
  main.insertAdjacentHTML('afterend', parts.bottom);
  if (document.getElementById('site-drawer')) wireDrawer(document.body);
}

// The cart count in the header follows the shared state (a tyre added here or in another tab).
function liveCartCount(keyOf) {
  const update = () => {
    const n = cartCount(getState(), keyOf(getState()));
    document.querySelectorAll('[data-cart-count]').forEach((el) => { if (el.textContent !== String(n)) el.textContent = n; });
    document.querySelectorAll('[data-cart-link]').forEach((el) => el.setAttribute('aria-label', `Cart, ${n} ${n === 1 ? 'tyre' : 'tyres'}`));
  };
  subscribe(update);
}

// The checkout header (C10; requirements 15 Dec section 6 row 1): logo and "Secure checkout" only.
function checkoutHeader() {
  return `<header class="hdr hdr-checkout"><div class="wrap">
    <a class="logo" href="${url('site/index.html')}" aria-label="Tyrewow home"><img src="${asset('logo-tyrewow.png')}" alt="Tyrewow, certified used tyres" width="157" height="52"></a>
    <div class="secure">${icon('lock', 18)}Secure checkout</div>
  </div></header>`;
}

// Customer website (site/)
export function renderSiteShell({ active, variant } = {}) {
  const s = getState();
  if (variant === 'checkout') {
    mount({ top: utilityBar() + checkoutHeader(), bottom: footer() });
    return;
  }
  const person = s.customers.find((c) => c.id === s.persons.site);
  const count = cartCount(s, s.persons.site || 'guest');
  const main = {
    home: 'site/index.html',
    links: [['About', 'site/about.html', 'about'], ['Warranty', 'site/info/warranty.html', 'warranty'], ['Returns Policy', 'site/info/returns.html', 'returns']],
    cart: { href: 'site/cart.html', count }
  };
  const account = [
    person ? { label: person.first + ' ' + person.last, href: 'site/account/orders.html', key: 'account', ico: 'account' } : { label: 'Sign in', href: 'site/sign-in.html', key: 'signin', ico: 'account' },
    { label: 'Cart', href: 'site/cart.html', key: 'cart', ico: 'cart', count },
    { label: 'Trade Accounts', href: 'trade/apply.html', key: 'trade', ico: 'trade' }
  ];
  mount({ top: utilityBar() + header({ main, account, active }) + drawer({ main, account, who: person ? 'Signed in as ' + person.first + ' ' + person.last : '' }), bottom: footer() });
  liveCartCount((st) => st.persons.site || 'guest');
}

// Trade, provider and installer portal (trade/). Public pages (T1, T2) use the customer header.
export function renderPortalShell({ active } = {}) {
  const s = getState();
  const acc = s.tradeAccounts.find((a) => a.id === s.persons.trade);
  const links = tradeNav(acc, s.settings);
  const isBuyer = acc && acc.roles.includes('Buyer');
  const count = cartCount(s, 'trade:' + (acc ? acc.id : ''));
  const main = { home: 'trade/index.html', links, cart: isBuyer ? { href: 'trade/shop.html', count } : null };
  const badge = '<span class="badge b-navy trade-badge">Trade</span>';
  const account = [{ label: acc ? acc.name : 'Trade account', href: 'trade/index.html', key: 'dashboard', ico: 'account', badge }];
  if (isBuyer) account.push({ label: 'Cart', href: 'trade/shop.html', key: 'cart', ico: 'cart', count });
  mount({ top: utilityBar() + header({ main, account, active }) + drawer({ main, account: [{ label: 'Dashboard', href: 'trade/index.html', key: 'dashboard' }], who: acc ? 'Signed in as ' + acc.name + ' (' + acc.roles.join(', ') + ')' : '' }), bottom: footer() });
  liveCartCount((st) => 'trade:' + st.persons.trade);
}
