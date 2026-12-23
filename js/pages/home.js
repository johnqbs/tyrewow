// Home (Main-v8-2 option B, the default; Main-v8-1 option A when the control page picks it).
// Search, filters, the "Tyres needed" question, grid and list views, and Add to cart on each card (it adds the
// tyres, then opens their tyre page).
// Every rule comes from js/logic/: shopModels and cardFor (search.js), addToCart and limitCheck (cart.js).
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { shopModels, cardFor } from '../logic/search.js';
import { addToCart, cartCount, cartOf } from '../logic/cart.js';
import { esc, delegate, patch, session } from '../ui/dom.js';
import { url, asset } from '../paths.js';
import { money } from '../ui/format.js';
import { brandLogo, miniPhoto, madeYear, CAM } from '../ui/tyre-art.js';
import { askQuantity, limitPopup } from '../ui/shop-modals.js';
import { pickText, availText } from '../ui/tyre-text.js';
import { cartToast, noticeToast } from '../ui/toast.js';

boot();
const root = document.getElementById('shop-root');
const KEY = 'tw-home';
const ui = Object.assign({ q: '', qty: null, cq: {}, sel: {}, layout: 'grid', filters: {}, filtersOpen: false, sort: 'recommended' }, session.get(KEY, {}));
const save = () => session.set(KEY, ui);
// The tyre page's breadcrumb links back with ?q=<size>.
const q0 = new URLSearchParams(location.search).get('q');
if (q0 != null) { ui.q = q0; ui.filters = {}; save(); history.replaceState(null, '', location.pathname + '#shop'); }
const cartKey = () => getState().persons.site || 'guest';
const optionA = () => getState().options.home === 'A';
// Option A asks the quantity first (2 until changed); option B shows every tyre ("Any").
const searchQty = () => optionA() ? (ui.qty || 2) : (ui.qty || 0);

// ---------- Icons used only here (copied from Main-v8-2) ----------
const ICO = {
  search: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#44506B" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" class="srch-ico"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  filter: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  target: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0049E2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/></svg>',
  grid: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7.5" height="7.5" rx="1.2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.2"/></svg>',
  list: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1.2"/><circle cx="4" cy="12" r="1.2"/><circle cx="4" cy="18" r="1.2"/></svg>',
  ruler: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16L16 3l5 5L8 21z"/><path d="M7 12l2 2M10 9l2 2M13 6l2 2"/></svg>',
  arrow: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0049E2" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  close: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0A1A44" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  okDot: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="flex:none;display:block"><circle cx="12" cy="12" r="11" fill="#1FAE46"/><path d="M7 12.5l3 3 7-7" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  cart: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h3l2.6 12.2a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 2-1.5L22 7H6"/></svg>'
};
const QC = `<span class="qc">Quality Certified${ICO.okDot}</span>`;

// Filter choices as drawn on Main-v8-2.
const FILTERS = [
  ['brand', 'Brand', 'All brands', ['Bridgestone', 'Continental', 'Goodyear', 'Hankook', 'Michelin', 'Yokohama']],
  ['width', 'Width', 'Any', ['185', '195', '205', '215', '225']],
  ['profile', 'Profile', 'Any', ['55', '60', '65', '75']],
  ['rim', 'Rim', 'Any', [['15', '15"'], ['16', '16"'], ['17', '17"'], ['18', '18"']]],
  ['pattern', 'Tread pattern', 'Any', ['Asymmetric', 'Directional', 'Non-directional']]
];

// ---------- Rendering ----------
function needChip(cls = '') {
  const q = searchQty();
  const a = optionA();
  return `<div class="need ${cls}">${ICO.target}<span>Tyres needed: <strong>${a ? q : (q ? q : 'Any')}</strong></span>
    <button type="button" class="need-btn" data-action="ask" data-arg="${cls}">${a || q ? 'Change' : 'Set'}</button>
    ${!a && q ? `<button type="button" class="need-btn" data-action="clear-qty" data-arg="${cls}" aria-label="Clear tyres needed, show all tyres">Clear</button>` : ''}</div>`;
}

function filterPanel() {
  if (!ui.filtersOpen) return '';
  return `<div id="f-panel" class="fpanel" role="region" aria-labelledby="f-title">
    <div class="fp-head"><h2 id="f-title" class="d">Filters</h2><button type="button" class="iconbtn" data-action="filters" aria-label="Close filters">${ICO.close}</button></div>
    <div class="fp-grid">${FILTERS.map(([k, label, any, opts]) => `<div><label class="lbl" for="f-${k}">${label}</label>
      <select class="in" id="f-${k}" data-filter="${k}"><option value="">${any}</option>${opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(ui.filters[k] || '') === v ? ' selected' : ''}>${esc(l)}</option>`; }).join('')}</select></div>`).join('')}</div>
    <div class="fp-acts"><button type="button" class="btn btn-ghost" data-action="clear-filters">Clear</button><button type="button" class="btn btn-primary" data-action="filters" style="min-width:160px">Show tyres</button></div>
  </div>`;
}

function cardData(s, row) {
  const m = row.model;
  const a = optionA();
  const max = Math.min(row.left, s.settings.maxPerOrder);
  let q = a ? searchQty() : (ui.cq[m.id] || searchQty() || s.settings.homeStartQty || 1);
  q = Math.max(1, Math.min(q, max));
  const c = cardFor(s, m.id, q);
  const shown = Math.min(3, row.left);
  let sel = ui.sel[m.id] || 0;
  if (sel > shown) sel = 0;
  return { m, q, max, c, shown, sel, a, href: url(`site/tyre.html?model=${encodeURIComponent(m.id)}&qty=${q}`) };
}

function media(d, h) {
  const photo = d.sel > 0;
  return `<div class="cmedia" style="height:${h}px">
    ${photo ? `<span class="cphoto">${tyreSideSmall(d.m.brand + ' ' + d.m.model + ', actual photo, tyre T' + d.sel)}</span>` : `<img src="${asset('tyre-representative.jpg')}" alt="Stock image of the tyre model" width="${h - 12}" height="${h - 12}" loading="lazy">`}
    <span class="cap">${photo ? 'Actual photo, tyre T' + d.sel : 'Stock image'}</span>
  </div>
  <div class="cthumbs" role="group" aria-label="Photos">
    <button type="button" class="thumb sm${d.sel === 0 ? ' on' : ''}" aria-label="Show stock image" aria-pressed="${d.sel === 0}" data-action="img" data-arg="${d.m.id}|0"><img src="${asset('tyre-representative.jpg')}" alt="" width="40" height="40" loading="lazy"></button>
    ${Array.from({ length: d.shown }, (_, i) => i + 1).map((k) => `<button type="button" class="thumb sm${d.sel === k ? ' on' : ''}" aria-label="Show actual photo of tyre T${k}" aria-pressed="${d.sel === k}" data-action="img" data-arg="${d.m.id}|${k}">${miniPhoto()}${CAM}<span class="ulab">T${k}</span></button>`).join('')}
  </div>`;
}
const tyreSideSmall = (label) => `<svg width="100%" height="100%" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(label)}" style="display:block"><rect width="160" height="120" fill="#E3E7EE"/><rect y="88" width="160" height="32" fill="#CFD5DF"/><ellipse cx="80" cy="96" rx="40" ry="5" fill="#B3BBC8"/><circle cx="80" cy="54" r="38" fill="#262A32"/><circle cx="80" cy="54" r="33" fill="none" stroke="#3A3F4A" stroke-width="6" stroke-dasharray="4 2.5"/><circle cx="80" cy="54" r="19" fill="#2F343E"/></svg>`;

function stepper(d) {
  const name = d.m.brand + ' ' + d.m.model;
  return `<div class="cstep" role="group" aria-label="Number of tyres for ${esc(name)}">
    <button type="button" class="${d.q <= 1 ? 'is-off' : ''}" aria-label="One fewer tyre" aria-disabled="${d.q <= 1}" data-action="dec" data-arg="${d.m.id}">&minus;</button>
    <output aria-live="polite">${d.q}</output>
    <button type="button" class="${d.q >= d.max ? 'is-off' : ''}" aria-label="One more tyre" aria-disabled="${d.q >= d.max}" data-action="inc" data-arg="${d.m.id}"${d.q >= d.max ? ` data-why="${d.max >= getState().settings.maxPerOrder ? 'limit' : 'stock'}"` : ''}>+</button></div>`;
}

const tag = (m) => m.isNew ? '<span class="new-b">New tyre</span>' : '<span class="used-b">Used tyre</span>';
const nameEl = (d) => d.a ? `${esc(d.m.brand)} ${esc(d.m.model)}` : `<a class="tname" href="${d.href}">${esc(d.m.brand)} ${esc(d.m.model)}</a>`;
const addBtn = (d, cls = '') => `<button type="button" class="btn btn-primary cadd ${cls}" data-action="add" data-arg="${d.m.id}">${ICO.cart}${d.q === 1 ? 'Add to cart' : 'Add ' + d.q + ' to cart'}</button>`;
const priceEl = (d, big = 28) => `<span class="cprice" style="font-size:${big}px">${money(d.c.total)}</span><span class="gst">+ GST</span>`;

function gridCard(s, row) {
  const d = cardData(s, row);
  return `<article class="card tcard" data-href="${d.href}">
    <div class="ctop">${brandLogo(d.m.brand, 32)}${tag(d.m)}</div>
    ${media(d, 156)}
    <div class="cinfo">
      <div class="crow"><span class="csize">${esc(d.m.size)} ${esc(d.m.rating)}</span>${QC}</div>
      <h3 class="cname">${nameEl(d)}</h3>
      <div class="cspec">Tread Pattern: <strong>${esc(d.m.pattern)}</strong></div>
      ${d.m.isNew ? `<div class="mfg">Manufactured <strong>${madeYear(d.m.year)}</strong></div>` : ''}
    </div>
    <div class="cbuy">
      <span class="avail">${ICO.okDot}${esc(availText(d.m, row.left, d.c.from))}</span>
      ${d.a ? `<div class="cpa"><div class="cpline"><span class="qlbl">${d.q === 1 ? '1 tyre:' : d.q + ' tyres:'}</span>${priceEl(d)}</div><span class="pickline">${esc(pickText(d.m, d.c.tyres))}</span></div>`
        : `<div class="cpb"><div><span class="steplbl">Tyres</span>${stepper(d)}</div><div class="cpline">${priceEl(d)}</div></div>`}
      <div class="cacts">${addBtn(d)}${d.a ? `<a class="seeall" href="${d.href}">See all tyres</a>` : ''}</div>
    </div>
  </article>`;
}

function listCard(s, row) {
  const d = cardData(s, row);
  return `<article class="card tcard is-list" data-href="${d.href}">
    <div class="lmedia">${media(d, 110)}</div>
    <div class="linfo">
      <div class="row" style="gap:8px">${brandLogo(d.m.brand, 32)}${tag(d.m)}${QC}</div>
      <div class="csize lg">${esc(d.m.size)} ${esc(d.m.rating)}</div>
      <h3 class="cname sm">${nameEl(d)}</h3>
      <div class="cspec">Tread Pattern: <strong>${esc(d.m.pattern)}</strong></div>
      ${d.m.isNew ? `<div class="mfg">Manufactured <strong>${madeYear(d.m.year)}</strong></div>` : ''}
    </div>
    <div class="lbuy">
      ${d.a ? `<div class="cpline"><span class="qlbl">${d.q === 1 ? '1 tyre:' : d.q + ' tyres:'}</span>${priceEl(d, 32)}</div><span class="pickline">${esc(pickText(d.m, d.c.tyres))}</span>`
        : `<div class="lstep"><span class="qlbl">Tyres</span>${stepper(d)}<span class="cpline">${priceEl(d, 32)}</span></div>`}
      <span class="avail">${ICO.okDot}${esc(availText(d.m, row.left, d.c.from))}</span>
      <div class="cacts">${addBtn(d, 'wide')}${d.a ? `<a class="seeall" href="${d.href}">See all tyres</a>` : ''}</div>
    </div>
  </article>`;
}

function render() {
  const s = getState();
  const qty = searchQty();
  const rows = shopModels(s, { query: ui.q, qty, filters: ui.filters, sort: ui.sort });
  const max = s.settings.maxPerOrder;
  const note = (qty > 1 ? `Showing ${rows.length} tyres with ${qty} or more available` : `Showing all ${rows.length} tyres`) + ` · up to ${max} tyres per order`;
  const filtered = ui.q || Object.values(ui.filters).some(Boolean);
  const grid = ui.layout !== 'list';
  patch(root, `
    <div class="sband">
      <form class="srch" role="search" data-form="search">
        ${ICO.search}
        <label for="q-size" class="sr">Search by tyre size or brand</label>
        <input id="q-size" type="text" inputmode="search" autocomplete="off" placeholder="Search by tyre size or brand, e.g. 1956515 or Continental" value="${esc(ui.q)}">
        ${needChip('need-m')}
        <button type="submit" class="btn btn-primary srch-btn">Search</button>
      </form>
      <button type="button" class="fbtn${ui.filtersOpen ? ' is-on' : ''}" aria-label="Filters" aria-expanded="${ui.filtersOpen}" aria-controls="f-panel" data-action="filters">${ICO.filter}</button>
    </div>
    <div class="sg-wrap"><a class="sguide" href="${url('site/info/sizing.html')}"><span class="sg-ico">${ICO.ruler}</span><span class="sg-q">Not sure of your size?</span><span class="sg-link">Tyre Sizing Guide${ICO.arrow}</span></a></div>
    ${filterPanel()}
    <div class="lhead-row">
      <h2 class="d" id="h-stock">Tyres in stock</h2>
      ${needChip('need-d')}
      <span class="rnote" aria-live="polite">${esc(note)}</span>
      <div class="ltools">
        <div class="sortbox"><label class="sr" for="f-sort">Sort by</label><select class="in" id="f-sort" data-sort><option value="recommended"${ui.sort === 'recommended' ? ' selected' : ''}>Sort: Recommended</option><option value="newest"${ui.sort === 'newest' ? ' selected' : ''}>Newest in stock</option></select></div>
        <div role="group" aria-label="Layout" class="vgroup">
          <button type="button" class="vbtn${grid ? ' is-on' : ''}" aria-pressed="${grid}" aria-label="Grid view" data-action="layout" data-arg="grid">${ICO.grid}</button>
          <button type="button" class="vbtn${grid ? '' : ' is-on'}" aria-pressed="${!grid}" aria-label="List view" data-action="layout" data-arg="list">${ICO.list}</button>
        </div>
      </div>
    </div>
    ${rows.length ? `<div class="${grid ? 'tgrid' : 'tlist'}">${rows.map((r) => grid ? gridCard(s, r) : listCard(s, r)).join('')}</div>`
      : `<div class="card empty"><p><strong>No tyres match your search.</strong> Check the size or brand, or show all tyres in stock.</p><button type="button" class="btn btn-primary" data-action="all">Show all tyres</button></div>`}
    ${rows.length && (filtered || qty) ? '<div class="viewall"><button type="button" class="btn btn-ghost" data-action="all">View all tyres in stock</button></div>' : (rows.length ? `<div class="viewall"><a class="btn btn-ghost" href="#shop">View all tyres in stock</a></div>` : '')}
  `);
}

// ---------- Actions ----------
function ask(afterQuery) {
  askQuantity({
    optionA: optionA(), current: ui.qty || 2, max: getState().settings.maxPerOrder,
    onDone: (n) => {
      if (afterQuery != null) ui.q = afterQuery;
      if (n != null) { ui.qty = n; ui.cq = {}; ui.sel = {}; }
      save(); render();
      if (afterQuery != null) document.getElementById('h-stock').scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  });
}

let leaving = false; // the tyre page is opening after Add to cart: a second press does nothing
function add(modelId) {
  if (leaving) return;
  const s = getState();
  const row = shopModels(s).find((r) => r.model.id === modelId);
  if (!row) return;
  const d = cardData(s, row);
  const key = cartKey();
  const serials = d.c.tyres.map((t) => t.serial);
  const res = write((st) => {
    const r = addToCart(st, key, serials, now(), modelId);
    return r.ok ? { result: r, audit: { portal: 'site', where: 'Home', what: `Added ${serials.length} ${serials.length === 1 ? 'tyre' : 'tyres'} to the cart and held them: ${serials.join(', ')}` } } : { result: r };
  });
  if (res.limit) { limitPopup({ limit: res.limit, count: cartCount(getState(), key) }); return; }
  if (res.gone) { render(); return; }
  // Client review, 22 and 23 Dec: once the tyres are added, a "Product added to cart" toast shows here, then the
  // tyre page opens so the customer sees the exact tyres they added, with their photos (this replaces the Added
  // to cart pop-up on Home).
  const c = cartOf(getState(), key);
  const n = c ? c.serials.filter((x) => (c.from || {})[x] === modelId).length : serials.length;
  const href = url(`site/tyre.html?model=${encodeURIComponent(modelId)}&qty=${n || serials.length}&added=1`);
  const total = d.c.prices.reduce((a, p) => a + p, 0);
  leaving = true;
  cartToast({
    name: `${serials.length} × ${esc(d.m.brand)} ${esc(d.m.model)}`,
    meta: `${esc(d.m.size)} ${esc(d.m.rating)} · <b>${money(total)}</b> + GST`,
    img: `<img src="${asset('tyre-representative.jpg')}" alt="" height="50">`,
    href,
    then: () => { location.href = href; }
  });
}

delegate(root, {
  ask: () => ask(null),
  'clear-qty': () => { ui.qty = 0; ui.cq = {}; save(); render(); },
  filters: () => { ui.filtersOpen = !ui.filtersOpen; save(); render(); if (ui.filtersOpen) document.getElementById('f-brand').focus(); },
  'clear-filters': () => { ui.filters = {}; save(); render(); },
  all: () => { ui.q = ''; ui.filters = {}; ui.filtersOpen = false; if (!optionA()) ui.qty = 0; ui.cq = {}; save(); render(); document.getElementById('h-stock').scrollIntoView({ block: 'start' }); },
  layout: (v) => { ui.layout = v; save(); render(); },
  img: (arg) => { const [id, k] = arg.split('|'); ui.sel[id] = +k; save(); render(); },
  dec: (id, el) => step(id, -1),
  inc: (id, el) => step(id, 1),
  add: (id) => add(id)
});
function step(id, by) {
  const s = getState();
  const row = shopModels(s).find((r) => r.model.id === id);
  if (!row) return;
  const d = cardData(s, row);
  const n = d.q + by;
  if (n < 1 || n > d.max) return;
  ui.cq[id] = n; save(); render();
}
// Client review, 23 Dec: a greyed-out + on a card still answers a press, with a notice that says why.
// (The delegate ignores presses on controls marked aria-disabled, so this listener handles them.)
root.addEventListener('click', (e) => {
  const b = e.target.closest('[data-why]');
  if (!b || !root.contains(b)) return;
  const s = getState();
  const m = s.catalogue.find((x) => x.id === b.dataset.arg) || {};
  if (b.dataset.why === 'limit') {
    const max = s.settings.maxPerOrder;
    noticeToast({ title: `Up to ${max} tyres per order`, text: `You can order up to ${max} tyres at a time, so ${max} is the most for this tyre.` });
  } else {
    const n = (b.closest('.cstep') || b).querySelector('output')?.textContent || '';
    noticeToast({ tone: 'info', title: 'No more of this tyre', text: `There ${n === '1' ? 'is only 1' : 'are only ' + esc(n)} of the ${esc(m.brand)} ${esc(m.model)} in stock. Other brands in ${esc(m.size)} may have more.` });
  }
});
// A click anywhere on a tyre card opens its tyre page (C1). Its own controls keep their job: Add to cart adds,
// the photo thumbnails switch the photo and the stepper sets the number of tyres.
root.addEventListener('click', (e) => {
  const card = e.target.closest('.tcard[data-href]');
  if (!card || e.target.closest('a, button, input, select, label, .cstep, .cthumbs')) return;
  if (e.metaKey || e.ctrlKey) window.open(card.dataset.href, '_blank');
  else location.href = card.dataset.href;
});
root.addEventListener('submit', (e) => {
  if (!e.target.matches('[data-form="search"]')) return;
  e.preventDefault();
  ask(document.getElementById('q-size').value.trim());
});
root.addEventListener('change', (e) => {
  if (e.target.matches('[data-filter]')) { ui.filters[e.target.dataset.filter] = e.target.value; save(); render(); }
  if (e.target.matches('[data-sort]')) { ui.sort = e.target.value; save(); render(); }
});

// ---------- Hero video: plays on tablets and larger, after the page loads, unless motion is reduced ----------
function heroVideo() {
  const v = document.getElementById('hero-video');
  const btn = document.getElementById('vctl');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (innerWidth < 768 || !v) return;
  v.src = asset('hero-video.mp4');
  v.hidden = false;
  btn.hidden = false;
  const icons = { pause: btn.innerHTML, play: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l12 7-12 7z" fill="#0A1A44"/></svg>' };
  const sync = () => { btn.innerHTML = v.paused ? icons.play : icons.pause; btn.setAttribute('aria-label', v.paused ? 'Play background video' : 'Pause background video'); };
  v.addEventListener('playing', () => document.querySelector('.hero').classList.add('playing'));
  v.addEventListener('play', sync); v.addEventListener('pause', sync);
  btn.addEventListener('click', () => { if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); });
  if (!reduce) { const p = v.play(); if (p && p.catch) p.catch(() => sync()); }
  sync();
}
if (document.readyState === 'complete') heroVideo(); else addEventListener('load', heroVideo);

render();
subscribe(render);
