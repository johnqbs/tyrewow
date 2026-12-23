// Tyre page (C1b layout for every case: C1a 3 or more left, C1b 2 left, C1c 1 left; C1b-2 photo cards when the
// control page picks it). Ported from the C1b script: quantity stepper, "Your N tyres" with × and Undo, ticks in
// the Available tyres list, Add to cart, then Checkout through "Check before you order".
// Gallery (client review, 22 Dec): the left side shows one tyre at a time, the one picked in "Your N tyres" on the
// right. Picking a tyre loads its photos as thumbnails and puts its whole-tyre photo in the main image; the tyre's
// number, name and tread are shown above the photos and the picked row is marked, so it is clear whose photos they are.
// The rules are in js/logic/matching.js (bestSet, nextBest, weakest, matchNotes) and js/logic/cart.js.
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { candidates, bestSet, nextBest, weakest, matchNotes, orderList, compareTyres } from '../logic/matching.js';
import { addToCart, swapInCart, cartOf, cartCount, tickLimitMessage } from '../logic/cart.js';
import { priceOf } from '../logic/pricing.js';
import { esc, delegate, patch, session } from '../ui/dom.js';
import { url } from '../paths.js';
import { money } from '../ui/format.js';
import { brandLogo, photo, madeYear, stockImage } from '../ui/tyre-art.js';
import { treadRange } from '../ui/tyre-text.js';
import { limitPopup, checkBeforeOrder } from '../ui/shop-modals.js';
import { holdMarkup, startHoldTimers } from '../ui/hold-timer.js';
import { noticeToast } from '../ui/toast.js';

boot();
const root = document.getElementById('tyre-root');
const bar = document.getElementById('tp-bar');
const params = new URLSearchParams(location.search);
const modelId = params.get('model') || '';
const urlQty = Math.max(0, parseInt(params.get('qty'), 10) || 0);
const justAdded = params.get('added') === '1'; // arrived from Add to cart on a home card
const cartKey = () => getState().persons.site || 'guest';
const mm = (d) => d == null ? 'New' : d.toFixed(1) + ' mm';
const plural = (n, w) => n + ' ' + (n === 1 ? w : w + 's');

const ICO = {
  chev: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8793AD" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;display:block"><path d="M9 6l6 6-6 6"/></svg>',
  ok: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="flex:none;display:block;margin-top:1px"><circle cx="12" cy="12" r="11" fill="#1FAE46"/><path d="M7 12.5l3 3 7-7" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  okSm: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="display:block;flex:none"><circle cx="12" cy="12" r="11" fill="#1FAE46"/><path d="M7 12.5l3 3 7-7" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8A4B00" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:1px"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>',
  info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0049E2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:1px"><circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  minus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
  plus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  tick: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;display:block"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  down: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  shield: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0049E2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;display:block"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5L15.5 10"/></svg>',
  cart: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h3l2.6 12.2a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 2-1.5L22 7H6"/></svg>',
  prev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  next: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  eye: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;display:block"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  plusCirc: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  minusCirc: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>'
};

// ---------- Page state: kept for this tab, so a refresh at any step shows the same selection ----------
const UIKEY = 'tw-tyre:' + modelId;
let ui = session.get(UIKEY, null);
if (ui && (ui.qty !== urlQty || justAdded)) ui = null; // a new visit from a card with another quantity picks again
const save = () => session.set(UIKEY, ui);

function cartSet(s) {
  const c = cartOf(s, cartKey());
  return c ? c.serials.filter((x) => (c.from || {})[x] === modelId) : [];
}
function otherSets(s) {
  const c = cartOf(s, cartKey());
  return c ? c.serials.filter((x) => (c.from || {})[x] !== modelId) : [];
}
const opts = (s) => ({ holdId: cartKey(), exclude: otherSets(s) });

function freshUi(s) {
  const inCart = cartSet(s);
  const q = urlQty || inCart.length || s.settings.homeStartQty || 1;
  const sel = inCart.length && (!urlQty || inCart.length === urlQty) ? inCart : bestSet(s, modelId, Math.min(q, s.settings.maxPerOrder), opts(s)).map((t) => t.serial);
  return { qty: urlQty, sel, undo: null, gid: null, gi: 0, acc: null, ob: 'all', more: false, open: null, limit: false, notice: null };
}
const tyreOf = (s, serial) => s.tyres.find((t) => t.serial === serial);
const modelOf = (s, t) => s.catalogue.find((m) => m.id === t.modelId) || {};

// ---------- Derived view ----------
function view(s) {
  const model = s.catalogue.find((m) => m.id === modelId);
  const cands = candidates(s, modelId, opts(s));
  const mine = cands.filter((t) => t.modelId === modelId).sort(compareTyres);
  const others = cands.filter((t) => t.modelId !== modelId);
  const chosen = orderList(s, modelId, ui.sel.map((x) => tyreOf(s, x)).filter(Boolean));
  const price = (t) => {
    const c = cartOf(s, cartKey());
    return c && c.prices[t.serial] != null && t.holdId === cartKey() ? c.prices[t.serial] : priceOf(s, t); // held prices are locked
  };
  const total = chosen.reduce((a, t) => a + price(t), 0);
  const inCart = cartSet(s);
  const c = cartOf(s, cartKey());
  const held = !!c && c.status === 'held';
  const same = inCart.length === ui.sel.length && inCart.every((x) => ui.sel.includes(x));
  const max = s.settings.maxPerOrder;
  return { model, cands, mine, others, chosen, price, total, inCart, held, added: held && same && ui.sel.length > 0, update: held && inCart.length > 0 && !same, max, cart: c, notes: matchNotes(s, modelId, chosen), ref: mine.length ? mine[0].tread : 8 };
}

// ---------- Rendering ----------
function render() {
  const s = getState();
  if (!ui) { ui = freshUi(s); save(); }
  const v = view(s);
  if (!v.model) {
    patch(root, `<h1 class="d page-title">Tyre not found</h1><p class="page-sub">This tyre is no longer listed. Search by tyre size or brand to find tyres in stock.</p><p><a class="btn btn-primary" href="${url('site/index.html#shop')}">Shop tyres</a></p>`);
    bar.hidden = true;
    return;
  }
  document.title = `${v.model.brand} ${v.model.model} ${v.model.size} · Tyrewow`;
  const photos = s.options.photos === 'C1b-2';
  patch(root, `
    <nav class="crumbs" aria-label="Breadcrumb"><a href="${url('site/index.html#shop')}">Shop tyres</a>${ICO.chev}<a href="${url('site/index.html?q=' + encodeURIComponent(v.model.size) + '#shop')}">${esc(v.model.size)}</a>${ICO.chev}<span aria-current="page">${esc(v.model.brand)} ${esc(v.model.model)}</span></nav>
    <div class="tp-top">
      ${photos ? photoCards(s, v) : gallery(s, v)}
      ${buyPanel(s, v, photos)}
    </div>
    ${availableList(s, v)}
    <div class="tp-more">
      <div class="card pad"><h2 class="d tp-h3">Tyre details</h2><div class="hscroll" style="margin-top:12px"><table class="t">
        <thead><tr><th>Detail</th><th>This tyre</th></tr></thead><tbody>
        <tr><td>Brand</td><td>${esc(v.model.brand)}</td></tr><tr><td>Model</td><td>${esc(v.model.model)}</td></tr>
        <tr><td>Size</td><td>${esc(v.model.size)}</td></tr><tr><td>Load and speed index</td><td>${esc(v.model.rating)}</td></tr>
        <tr><td>Tread Pattern</td><td>${esc(v.model.pattern)}</td></tr>
        <tr><td>Tread depth</td><td>${esc(v.model.isNew ? 'New' : (v.mine.length ? treadRange(v.mine) : '–'))}</td></tr>
        <tr><td>Condition</td><td>${v.model.isNew ? `New. Made ${madeYear(v.model.year)}.` : 'Used. Inspected and quality certified.'}</td></tr>
      </tbody></table></div></div>
      <div class="card pad"><h2 class="d tp-h3">Good to know</h2><div class="gtk">
        ${['Every tyre is inspected and measured before it is listed.', 'Tyres in a set can be different brands. We always match size, tread pattern type and tread depth.', 'Fault-free tyres cannot be returned. Faulty tyres are reviewed under our Returns Policy.', 'Each tyre is priced on its own tread depth. Prices are shown as price + GST.'].map((x) => `<div>${ICO.shield}<span>${x}</span></div>`).join('')}
      </div></div>
    </div>`);
  renderBar(v);
}

// The tyre whose photos the gallery shows: the one picked in "Your N tyres", else the first one.
const shownTyre = (v) => v.chosen.find((t) => t.serial === ui.gid) || v.chosen[0] || null;
const PHOTOS = [null, ['whole', 'Whole tyre'], ['side', 'Side wall'], ['tread', 'Tread'], ['date', 'Date stamp']];
let lastShown = null; // to flash the gallery when another tyre is picked

function gallery(s, v) {
  const n = v.chosen.length;
  const gu = shownTyre(v);
  const idx = gu ? v.chosen.indexOf(gu) : -1;
  const gi = gu ? ui.gi || 0 : 0;
  const m = gu ? modelOf(s, gu) : null;
  const name = m ? `${m.brand} ${m.model}` : '';
  const cap = gu && gi ? `Actual photo · ${name}, ${mm(gu.tread)} · ${PHOTOS[gi][1].toLowerCase()}` : 'Representative image';
  const flash = gu && lastShown && lastShown !== gu.serial ? ' flash' : '';
  lastShown = gu ? gu.serial : null;
  const thumb = (k) => `<span class="gth">
      <button type="button" class="thumb${gi === k ? ' on' : ''}" aria-label="${PHOTOS[k][1]} photo of tyre ${idx + 1}" aria-pressed="${gi === k}" data-action="gal" data-arg="${gu.serial}|${k}">${photo(gu, PHOTOS[k][0])}</button>
      <span class="gth-l">${PHOTOS[k][1]}</span></span>`;
  return `<div class="tp-gal">
    ${gu ? `<div class="ghd${flash}" aria-live="polite">
      <span class="ynum is-on" aria-hidden="true">${idx + 1}</span>
      <span class="ghd-t"><strong>Tyre ${idx + 1} of ${n} · ${esc(name)}</strong><span>${esc(mm(gu.tread))} tread · Made ${madeYear(gu.year)} · ${money(v.price(gu))}</span></span>
      ${n > 1 ? `<span class="ghd-nav">
        <button type="button" class="gnav" aria-label="Show the photos of the previous tyre" data-action="step" data-arg="-1">${ICO.prev}</button>
        <button type="button" class="gnav" aria-label="Show the photos of the next tyre" data-action="step" data-arg="1">${ICO.next}</button>
      </span>` : ''}
    </div>` : ''}
    <div class="card tp-hero${flash}">
      ${gi && gu ? `<span class="bigph">${photo(gu, PHOTOS[gi][0], cap)}</span><span class="htag" aria-hidden="true"><span class="ynum is-on">${idx + 1}</span>Tyre ${idx + 1} · ${esc(mm(gu.tread))}</span>` : stockImage(420)}
      <span class="cap">${esc(cap)}</span>
    </div>
    <div class="gstrip" data-gallery role="group" aria-label="${gu ? 'Photos of tyre ' + (idx + 1) : 'Photos'}">
      <span class="gth grep">
        <button type="button" class="thumb rep${gi === 0 ? ' on' : ''}" aria-label="Show representative image" aria-pressed="${gi === 0}" data-action="gal" data-arg="rep">${stockImage(52, '')}</button>
        <span class="gth-l">Representative image</span></span>
      ${gu ? `<span class="gsep" aria-hidden="true"></span>${[1, 2, 3, 4].map(thumb).join('')}` : ''}
    </div>
    <p class="ghint">${gu ? (n > 1 ? `Actual photos of tyre ${idx + 1}. Pick another tyre in Your ${n} tyres to see its photos.` : 'Actual photos of your tyre.') : 'Select tyres to see their actual photos here.'}</p>
  </div>`;
}

function photoCards(s, v) {
  const n = v.chosen.length;
  return `<div class="card pad tp-cards">
    <div class="pc-head"><span class="pc-rep">${stockImage(56)}</span><div><h2 class="d">${n ? 'Photos of your ' + plural(n, 'tyre') : 'Actual photos'}</h2><div class="mini-p" style="margin-top:4px">Every photo is of the exact tyre you will get. Numbers match your list.</div></div></div>
    ${n ? '' : '<div class="pc-empty">Select tyres to see their photos here.</div>'}
    <div class="pgrid${n === 1 ? ' one' : ''}">${v.chosen.map((t, i) => {
      const m = modelOf(s, t);
      return `<article class="pcard"><div class="pch"><span class="ynum">${i + 1}</span><span class="pct"><span class="yt1">${brandLogo(m.brand, 16)}<span class="ym">${esc(m.model)}</span></span><span class="yd"><strong>${esc(mm(t.tread))}</strong> · Made ${madeYear(t.year)}</span></span><strong class="pcp">${money(v.price(t))}</strong>
        <button type="button" class="yx" aria-label="Remove the ${esc(m.brand)} ${esc(mm(t.tread))} tyre" data-action="remove" data-arg="${t.serial}">${ICO.x}</button></div>
        <div class="ptiles">${[['whole', 'Whole tyre'], ['side', 'Side wall'], ['tread', 'Tread'], ['date', 'Date stamp']].map(([k, l]) => `<figure class="ptile"><span class="ptimg">${photo(t, k, l + ' photo of tyre ' + (i + 1))}</span><figcaption>${l}</figcaption></figure>`).join('')}</div>
      </article>`;
    }).join('')}</div>
  </div>`;
}

function buyPanel(s, v, photos) {
  const m = v.model;
  const n = v.chosen.length;
  const left = v.mine.length;
  const avail = left >= 3 ? `${left} tyres` : left === 2 ? 'Only 2 left' : left === 1 ? 'Only 1 left' : 'Sold out';
  const own = v.chosen.filter((t) => t.modelId === modelId).length;
  const undoT = ui.undo ? tyreOf(s, ui.undo) : null;
  const sp = v.notes.spread.toFixed(1);
  const atMax = n >= v.max;
  const incOff = atMax || !nextBest(s, modelId, ui.sel, opts(s)); // + greys out when no more tyres of the size are left
  return `<div class="card pad tp-buy">
    <div class="tp-brand">${brandLogo(m.brand, 40)}${m.isNew ? '<span class="new-b">New tyre</span>' : '<span class="used-b">Used tyre</span>'}</div>
    <div><h1 class="d tp-size">${esc(m.size)}</h1><div class="tp-name">${esc(m.brand)} ${esc(m.model)} · ${esc(m.rating)}</div></div>
    <div><span class="qseal">${ICO.okSm}Quality Certified</span></div>
    <div class="tp-facts">
      <div class="fact"><span class="lbl">Tread Pattern</span><span class="fv">${esc(m.pattern)}</span></div>
      <div class="fact${left < 3 ? ' low' : ''}"><span class="lbl">Available</span><span class="fv">${avail}</span></div>
      <div class="fact"><span class="lbl">Load and speed</span><span class="fv">${esc(m.rating)}</span></div>
    </div>
    <div class="qrow">
      <div><div class="qh" id="qh">How many tyres?</div><div class="qs">We pick the best-matched tyres. Up to ${v.max} tyres per order.</div></div>
      <span class="qty" role="group" aria-labelledby="qh">
        <button class="qb${n <= 1 ? ' is-off' : ''}" type="button" aria-label="One fewer tyre (removes the last tyre in your list)" aria-disabled="${n <= 1}" data-action="dec">${ICO.minus}</button>
        <span class="qn" aria-live="polite">${n}</span>
        <button class="qb${incOff ? ' is-off' : ''}" type="button" aria-label="One more tyre (adds the next best match)" aria-disabled="${incOff}" data-action="inc"${incOff ? ` data-why="${atMax ? 'limit' : 'none'}"` : ''}>${ICO.plus}</button>
      </span>
    </div>
    ${ui.limit ? `<div class="warnbox" role="alert">${ICO.warn}<span>${esc(tickLimitMessage(s))}</span></div>` : ''}
    <div class="ybox">
      <div class="yhead"><span>${n ? 'Your ' + plural(n, 'tyre') : 'Your tyres'}</span><span class="yhint">${photos ? "Each tyre's photos and details are on the left" : 'Tap a tyre to see its photos'}</span></div>
      ${n ? '' : '<div class="ynone">No tyres selected. Use + or tick tyres in the list below.</div>'}
      ${photos ? '' : `<ul class="ylist">${v.chosen.map((t, i) => yrow(s, v, t, i)).join('')}</ul>`}
      ${undoT ? `<div class="undo" role="status"><span>Removed ${esc(modelOf(s, undoT).brand)} ${esc(modelOf(s, undoT).model)}, ${esc(mm(undoT.tread))}.</span><button type="button" data-action="undo">Undo</button></div>` : ''}
      ${n ? `<div class="ytot"><span>Total for ${plural(n, 'tyre')}</span><span class="nw" aria-live="polite"><span class="d tp-total">${money(v.total)}</span> <span class="gst">+ GST</span></span></div>` : ''}
    </div>
    ${n > own && own === left && left < n ? `<div class="tip">${ICO.info}<span>We have ${left} of the ${esc(m.brand)} ${esc(m.model)}, so we added ${n - own} matching ${n - own === 1 ? 'tyre' : 'tyres'} from another brand. You can change them in the list below.</span></div>` : ''}
    ${v.notes.warning ? `<div class="warnbox">${ICO.warn}<span>These tyres differ by ${sp} mm of tread. Fit tyres with similar tread on the same axle.</span></div>` : ''}
    ${v.notes.good ? `<div class="goodbox">${ICO.ok}<span>${v.notes.mixedBrands ? `Good match: same size and tread pattern, tread within ${sp} mm. Fit the same brand on each axle.` : `Good match: same model, tread within ${sp} mm.`}</span></div>` : ''}
    ${ui.notice ? `<div class="warnbox" role="alert">${ICO.warn}<span>${esc(ui.notice)}</span></div>` : ''}
    ${mainButtons(s, v, n)}
  </div>`;
}

function yrow(s, v, t, i) {
  const m = modelOf(s, t);
  const gu = shownTyre(v);
  const viewing = !!gu && gu.serial === t.serial;
  return `<li class="yrow${viewing ? ' is-view' : ''}">
    <button type="button" class="ysel" data-action="show" data-arg="${t.serial}" aria-pressed="${viewing}">
      <span class="yph">${photo(t, 'side')}<span class="ynum sm${viewing ? ' is-on' : ''}" aria-hidden="true">${i + 1}</span></span>
      <span class="ytx"><span class="sr-only">Tyre ${i + 1}, show its photos: </span><span class="yt1">${brandLogo(m.brand, 16)}<span class="ym">${esc(m.model)}</span></span><span class="yd"><strong>${esc(mm(t.tread))}</strong> tread · Made ${madeYear(t.year)}</span>${viewing ? `<span class="yview">${ICO.eye}Photos showing</span>` : ''}</span>
      <strong class="ypr">${money(v.price(t))}</strong>
    </button>
    <button type="button" class="yx" aria-label="Remove the ${esc(m.brand)} ${esc(mm(t.tread))} tyre" data-action="remove" data-arg="${t.serial}">${ICO.x}</button>
  </li>`;
}

function mainButtons(s, v, n) {
  if (!n) return '<span class="btn btn-dis btn-block tp-main" aria-disabled="true">Select tyres</span>';
  if (v.added) {
    return `<div class="addedmsg" role="status">${ICO.ok}<span>${n === 1 ? '1 tyre' : n + ' tyres'} added to your cart and held for ${s.settings.holdMinutes} minutes.</span></div>
      <div class="holdline">${holdMarkup(v.cart.holdUntil)}</div>
      <button type="button" class="btn btn-primary btn-block tp-main" data-action="checkout">${ICO.tick}Checkout · ${money(v.total)} + GST</button>`;
  }
  if (v.update) return `<button type="button" class="btn btn-primary btn-block tp-main" data-action="add">${ICO.cart}Update cart</button>`;
  return `<button type="button" class="btn btn-primary btn-block tp-main" data-action="add">${ICO.cart}${n === 1 ? 'Add 1 tyre to cart' : 'Add ' + n + ' tyres to cart'}</button>`;
}

function lrow(s, v, t, other) {
  const m = modelOf(s, t);
  const on = ui.sel.includes(t.serial);
  const full = ui.sel.length >= v.max;
  const open = ui.open === t.serial;
  const df = t.tread != null && v.mine.length ? t.tread - v.ref : null;
  const ownName = v.mine.length ? modelOf(s, v.mine[0]).brand : '';
  const diff = other && df != null && ownName ? (Math.abs(df) < 0.05 ? 'Same as ' + ownName : (df > 0 ? '+' : '−') + Math.abs(df).toFixed(1) + ' mm vs ' + ownName) : '';
  return `<div class="lrow${on ? ' is-on' : full ? ' is-max' : ''}">
    <div class="lgrid">
      <button type="button" class="cbx2" aria-pressed="${on}" aria-label="Select ${esc(m.brand)} tyre, ${esc(mm(t.tread))}" data-action="toggle" data-arg="${t.serial}">${ICO.tick}</button>
      <button type="button" class="lexp" aria-expanded="${open}" data-action="expand" data-arg="${t.serial}">
        <span class="lth">${photo(t, 'side')}</span>
        <span class="lt">${brandLogo(m.brand, 20)}<span class="ltn">${esc(m.brand)} ${esc(m.model)} <span class="ltx">${esc(m.rating)}</span></span></span>
        <span class="lc ld"><strong>${esc(mm(t.tread))}</strong><span class="ltx lmob">Made ${madeYear(t.year)}</span><span class="ltx">${esc(diff)}</span></span>
        <span class="lc ly">${madeYear(t.year)}</span>
        <span class="lc lp"><strong>${money(v.price(t))}</strong> <span class="ltx">+ GST</span></span>
        <span class="lchev">${open ? 'Hide photos' : 'Photos'}${ICO.down}</span>
      </button>
    </div>
    ${open ? `<div class="lph">
      ${[['side', 'Side wall'], ['tread', 'Tread'], ['date', 'Date stamp'], ['whole', 'Whole tyre']].map(([k, l]) => `<figure class="ltile"><span class="ltimg">${photo(t, k)}</span><figcaption>${l}</figcaption></figure>`).join('')}
      <div class="lphside"><div class="lps-h">Actual photos of this tyre</div><div class="lps-t">${esc(mm(t.tread))} tread, measured at inspection. Made ${madeYear(t.year)}.</div>
        ${on ? `<button type="button" class="btn btn-primary btn-sm" data-action="toggle" data-arg="${t.serial}">${ICO.tick}Selected</button>` : `<button type="button" class="btn btn-ghost btn-sm" data-action="toggle" data-arg="${t.serial}">Select this tyre</button>`}
      </div></div>` : ''}
  </div>`;
}

function availableList(s, v) {
  const m = v.model;
  const n = v.chosen.length;
  const brandsAll = [...new Set(v.others.map((t) => modelOf(s, t).brand))];
  const accOpen = ui.acc != null ? ui.acc : v.chosen.some((t) => t.modelId !== modelId);
  const otherSel = v.chosen.filter((t) => t.modelId !== modelId).length;
  const ob = ui.ob || 'all';
  const filtered = v.others.filter((t) => ob === 'all' || modelOf(s, t).brand === ob)
    .sort((a, b) => (ui.sel.includes(b.serial) - ui.sel.includes(a.serial)) || Math.abs(a.tread - v.ref) - Math.abs(b.tread - v.ref) || b.tread - a.tread);
  const limit = s.settings.otherBrandsBeforeShowAll || 4;
  const more = ui.more || ob !== 'all';
  const shown = more ? filtered : filtered.slice(0, limit);
  const fromP = v.others.length ? Math.min(...v.others.map((t) => v.price(t))) : null;
  const names = brandsAll.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const head = '<div class="lhead"><span></span><span></span><span>Tyre</span><span>Tread depth</span><span>Made</span><span class="r">Price</span><span></span></div>';
  return `<section id="list" class="card tp-list" aria-labelledby="h-avail">
    <h2 class="d tp-h2" id="h-avail">Available tyres</h2>
    <div class="tp-sub">Tick the tyres you want, or tap a tyre to see its actual photos. Each tyre has its own tread depth, age and price.</div>
    <div class="ghead"><span class="gh-l">${brandLogo(m.brand, 24)}<span class="gh-n">${esc(m.brand)} ${esc(m.model)}</span></span><span class="gh-r">${esc(m.size)} ${esc(m.rating)} · ${plural(v.mine.length, 'tyre')} available</span></div>
    ${v.mine.length ? head + `<div class="llist">${v.mine.map((t) => lrow(s, v, t, false)).join('')}</div>` : '<p class="tp-none">All of these tyres have sold. Matching tyres from other brands are below.</p>'}
    ${v.others.length ? `<div class="acc">
      ${accOpen ? `<button type="button" class="acc-btn is-open" aria-expanded="true" data-action="acc"><span class="acc-ic">${ICO.minusCirc}</span><span class="acc-txt"><span class="acc-t">Other brands in ${esc(m.size)}</span><span class="acc-s">Same size and tread pattern, closest tread to yours first.</span></span><span class="acc-cta">Hide</span></button>
        <div class="acc-body">
          ${brandsAll.length > 1 ? `<div class="pills" role="group" aria-label="Filter other brands">${[['all', `All brands (${v.others.length})`]].concat(brandsAll.map((b) => [b, `${b} (${v.others.filter((t) => modelOf(s, t).brand === b).length})`])).map(([k, l]) => `<button type="button" class="pill${ob === k ? ' is-on' : ''}" aria-pressed="${ob === k}" data-action="ob" data-arg="${esc(k)}">${esc(l)}</button>`).join('')}</div>` : ''}
          ${head}<div class="llist">${shown.map((t) => lrow(s, v, t, true)).join('')}</div>
          ${!ui.more && ob === 'all' && filtered.length > limit ? `<button type="button" class="btn btn-ghost btn-sm" data-action="more" style="margin-top:12px">Show all ${filtered.length} tyres from other brands</button>` : ''}
        </div>`
        : `<button type="button" class="acc-btn" aria-expanded="false" data-action="acc"><span class="acc-ic">${ICO.plusCirc}</span><span class="acc-txt"><span class="acc-t">Show other brands in ${esc(m.size)}</span><span class="acc-s">${otherSel ? otherSel + ' selected · ' : ''}${plural(v.others.length, 'tyre')} from ${esc(names)} · from ${money(fromP)}</span></span><span class="acc-cta">Show</span></button>`}
    </div>` : ''}
    ${ui.limit ? `<div class="warnbox" style="margin-top:16px">${ICO.warn}<span>${esc(tickLimitMessage(s))}</span></div>` : ''}
    <div class="selbar">
      <span class="d sb-l">${plural(n, 'tyre')} selected</span>
      <div class="sb-r"><span class="nw"><span class="d sb-t">${money(v.total)}</span> <span class="gst">+ GST</span></span>
        ${n ? (v.added ? `<button type="button" class="btn btn-primary sb-btn" data-action="checkout">${ICO.tick}Checkout</button>` : `<button type="button" class="btn btn-primary sb-btn" data-action="add">${ICO.cart}${v.update ? 'Update cart' : n === 1 ? 'Add 1 tyre to cart' : 'Add ' + n + ' tyres to cart'}</button>`) : ''}
      </div>
    </div>
  </section>`;
}

// Phone: a bar fixed at the bottom with the total and the main button (BRIEF.md "Responsive rules").
function renderBar(v) {
  const n = v.chosen.length;
  bar.hidden = !n;
  if (!n) return;
  patch(bar, `<div class="tp-bar-in"><span class="tpb-t"><span class="d">${money(v.total)}</span> <span class="gst">+ GST</span><span class="tpb-n">${plural(n, 'tyre')}</span></span>
    ${v.added ? `<button type="button" class="btn btn-primary" data-action="checkout">${ICO.tick}Checkout</button>`
      : `<button type="button" class="btn btn-primary" data-action="add">${v.update ? 'Update cart' : `Add ${plural(n, 'tyre')} to cart · ${money(v.total)}`}</button>`}</div>`);
}

// ---------- Actions (C1b script) ----------
function change(sel, extra = {}) {
  ui = Object.assign(ui, { sel, limit: false, notice: null }, extra);
  save(); render();
}
const handlers = {
  inc: () => {
    const s = getState();
    const max = s.settings.maxPerOrder;
    if (ui.sel.length >= max) { ui.limit = true; save(); render(); limitToast('inc'); return; }
    const u = nextBest(s, modelId, ui.sel, opts(s));
    if (!u) return;
    change(ui.sel.concat(u.serial), u.modelId !== modelId ? { undo: null, acc: true } : { undo: null });
  },
  dec: () => {
    if (ui.sel.length <= 1) return;
    const w = weakest(getState(), modelId, ui.sel);
    change(ui.sel.filter((x) => x !== w.serial), { undo: w.serial });
  },
  remove: (serial) => change(ui.sel.filter((x) => x !== serial), { undo: serial }),
  undo: () => {
    const s = getState();
    if (!ui.undo) return;
    if (!ui.sel.includes(ui.undo) && ui.sel.length >= s.settings.maxPerOrder) { ui.limit = true; ui.undo = null; save(); render(); limitToast('undo'); return; }
    change(ui.sel.includes(ui.undo) ? ui.sel : ui.sel.concat(ui.undo), { undo: null });
  },
  toggle: (serial) => {
    const s = getState();
    const i = ui.sel.indexOf(serial);
    if (i < 0 && ui.sel.length >= s.settings.maxPerOrder) { ui.limit = true; save(); render(); limitToast('tick'); return; }
    change(i >= 0 ? ui.sel.filter((x) => x !== serial) : ui.sel.concat(serial), { undo: null });
  },
  gal: (arg) => {
    if (arg === 'rep') { ui.gi = 0; } else { const [serial, k] = arg.split('|'); ui.gid = serial; ui.gi = +k; }
    save(); render();
  },
  show: (serial) => { ui.gid = serial; ui.gi = 1; save(); render(); toGallery(); },
  step: (by) => {
    const v = view(getState());
    const n = v.chosen.length;
    if (n < 2) return;
    const i = v.chosen.indexOf(shownTyre(v));
    ui.gid = v.chosen[(i + Number(by) + n) % n].serial;
    ui.gi = ui.gi || 1;
    save(); render();
  },
  expand: (serial) => { ui.open = ui.open === serial ? null : serial; save(); render(); },
  acc: () => { const s = getState(); const v = view(s); const open = ui.acc != null ? ui.acc : v.chosen.some((t) => t.modelId !== modelId); ui.acc = !open; save(); render(); },
  ob: (k) => { ui.ob = k; save(); render(); },
  more: () => { ui.more = true; save(); render(); },
  add: () => addSelection(),
  checkout: () => {
    const s = getState();
    const v = view(s);
    checkBeforeOrder({ facts: [['Size', v.model.size], ['Load and speed', v.model.rating], ['Tread Pattern', v.model.pattern], ['Quantity', String(v.chosen.length)]] });
  }
};
delegate(root, handlers);
delegate(bar, handlers);

// Client review, 23 Dec: a greyed-out + still answers a press, with a notice that says why it cannot add.
// (The delegate above ignores presses on controls marked aria-disabled, so this listener handles them.)
function limitToast(kind) {
  const max = getState().settings.maxPerOrder;
  const then = { inc: 'then add another.', tick: 'then tick this one.', undo: 'then add the one you want.' }[kind] || 'then add this one.';
  noticeToast({ title: `You have ${max} tyres selected`, text: `That is the most for one order. Unselect a tyre with ×, ${then}` });
}
root.addEventListener('click', (e) => {
  const b = e.target.closest('[data-why]');
  if (!b || !root.contains(b)) return;
  if (b.dataset.why === 'limit') { ui.limit = true; save(); render(); limitToast('inc'); }
  else if (b.dataset.why === 'none') {
    const m = getState().catalogue.find((x) => x.id === modelId) || {};
    noticeToast({ tone: 'info', title: 'No more matching tyres', text: `Every tyre in ${esc(m.size || 'this size')} with this tread pattern is already in your list.` });
  }
});
// On phones the gallery is above "Your N tyres": bring the new photos into view.
function toGallery() {
  if (innerWidth >= 900) return;
  const el = document.querySelector('.ghd') || document.querySelector('.tp-hero');
  if (el) el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

/**
 * Add to cart (or Update cart). Prices and availability are checked again when the tyres are held: a tyre
 * sold in the meantime is replaced by the next best match and the customer sees the new tyre and total
 * before anything is added (requirements 11 Dec, back-end rule 4; scenario S7).
 */
function addSelection() {
  const s = getState();
  const key = cartKey();
  const inCart = cartSet(s);
  const sel = ui.sel.slice();
  const res = write((st) => {
    const r = inCart.length ? swapInCart(st, key, inCart, sel, now(), modelId) : addToCart(st, key, sel, now(), modelId);
    return r.ok ? { result: r, audit: { portal: 'site', where: 'Tyre page', what: `${inCart.length ? 'Updated the cart' : 'Added ' + sel.length + ' tyres to the cart'} and held them: ${sel.join(', ')}` } } : { result: r };
  });
  if (res.limit) { limitPopup({ limit: res.limit, count: cartCount(getState(), key) }); return; }
  if (res.gone) {
    const st = getState();
    let next = sel.filter((x) => !res.gone.includes(x));
    const lines = res.gone.map((g) => {
      const t = tyreOf(st, g); const m = t ? modelOf(st, t) : {};
      const r = nextBest(st, modelId, next, opts(st));
      if (r) next = next.concat(r.serial);
      const rm = r ? modelOf(st, r) : null;
      return `The ${m.brand} ${m.model}, ${mm(t && t.tread)} tyre has just sold.` + (r ? ` We picked the next best match, ${rm.brand} ${rm.model}, ${mm(r.tread)}.` : ' There is no other matching tyre to replace it.');
    });
    ui.sel = next;
    const total = next.map((x) => tyreOf(st, x)).reduce((a, t) => a + priceOf(st, t), 0);
    ui.notice = lines.join(' ') + ` Your new total is ${money(total)} + GST. Check your tyres, then add them to your cart.`;
    ui.undo = null;
    save(); render();
    return;
  }
  ui.undo = null; ui.notice = null; save(); render();
}

// Arrow keys move along a row of gallery thumbnails (requirements 16 Dec, row 9).
root.addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const b = e.target.closest('.gstrip .thumb');
  if (!b) return;
  const row = Array.from(b.closest('.gstrip').querySelectorAll('.thumb'));
  const i = row.indexOf(b) + (e.key === 'ArrowRight' ? 1 : -1);
  if (row[i]) { e.preventDefault(); row[i].focus(); }
});

render();
startHoldTimers();
subscribe(render);
// Arrived from Add to cart on a home card (the home page already showed "Product added to cart"): the page
// starts from the cart's tyres; drop the flag so a refresh keeps any later changes.
if (justAdded) {
  params.delete('added');
  history.replaceState(null, '', location.pathname + '?' + params.toString() + location.hash);
}
