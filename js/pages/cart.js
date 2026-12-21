// Cart (C3): the held tyres grouped into sets, each tyre's photo, tread and price, the hold timer, the order
// summary with GST, and Checkout through "Check before you order" (C3b). When the hold runs out the tyres go
// back on sale; "Hold them again" re-holds the same tyres or offers the next best match for any that sold.
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { cartOf, cartTyres, cartNet, removeFromCart, reHoldReplacing } from '../logic/cart.js';
import { matchNotes, orderList } from '../logic/matching.js';
import { totals } from '../logic/pricing.js';
import { esc, delegate, patch } from '../ui/dom.js';
import { url, asset } from '../paths.js';
import { money } from '../ui/format.js';
import { brandLogo } from '../ui/tyre-art.js';
import { checkBeforeOrder } from '../ui/shop-modals.js';
import { holdMarkup, startHoldTimers } from '../ui/hold-timer.js';
import { toast } from '../ui/toast.js';
import { replacementText } from '../ui/tyre-text.js';

boot();
const root = document.getElementById('cart-root');
const bar = document.getElementById('cart-bar');
const key = () => getState().persons.site || 'guest';
const plural = (n, w) => n + ' ' + (n === 1 ? w : w + 's');
let notice = null;

const ICO = {
  clock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0049E2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  ok: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="flex:none;display:block;margin-top:1px"><circle cx="12" cy="12" r="11" fill="#1FAE46"/><path d="M7 12.5l3 3 7-7" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  okSm: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="display:block;flex:none"><circle cx="12" cy="12" r="11" fill="#1FAE46"/><path d="M7 12.5l3 3 7-7" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0049E2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:1px"><circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8A4B00" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:1px"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>',
  lock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  shield: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#44506B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:1px"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg>'
};

// Tyres are grouped by the card or tyre page that added them (one set per model page).
function sets(s) {
  const c = cartOf(s, key());
  if (!c) return [];
  const groups = new Map();
  cartTyres(s, key()).forEach((t) => {
    const from = (c.from || {})[t.serial] || t.modelId;
    if (!groups.has(from)) groups.set(from, []);
    groups.get(from).push(t);
  });
  return [...groups.entries()].map(([from, tyres]) => ({ from, model: s.catalogue.find((m) => m.id === from), tyres: orderList(s, from, tyres) }));
}

function goodNote(s, set) {
  const n = set.tyres.length;
  if (n < 2 || set.model.isNew) return '';
  const notes = matchNotes(s, set.from, set.tyres);
  const sp = notes.spread.toFixed(1);
  const pat = set.model.pattern.toLowerCase();
  if (notes.warning) return `<div class="warnbox" style="margin-top:16px">${ICO.warn}<span>These tyres differ by ${sp} mm of tread. Fit tyres with similar tread on the same axle.</span></div>`;
  const depth = notes.spread < 0.05 ? 'the same tread depth' : `tread depths only ${sp} mm apart`;
  const text = notes.mixedBrands
    ? `<strong>Good match.</strong> Same size, same ${pat} tread pattern, and ${depth}. Fit the same brand on each axle.`
    : `<strong>Good match.</strong> Same model and size, same ${pat} tread pattern, and ${depth}.`;
  return `<div class="tip good">${ICO.ok}<span>${text}</span></div>`;
}

function line(s, c, t) {
  const m = s.catalogue.find((x) => x.id === t.modelId);
  return `<div class="cline">
    <div class="cl-img"><img src="${asset('tyre-representative.jpg')}" alt="Representative image of the tyre model" width="72" height="72" loading="lazy"></div>
    <div class="cl-info">
      <div class="row" style="gap:10px">${brandLogo(m.brand, 30)}<span class="row" style="gap:10px">${m.isNew ? '<span class="new-b">New tyre</span>' : '<span class="used-b">Used tyre</span>'}<span class="qseal">${ICO.okSm}Quality Certified</span></span></div>
      <div class="cl-size">${esc(m.size)} <span>${esc(m.brand)} ${esc(m.model)}</span></div>
      <div class="cl-meta"><span>Tyre ${esc(t.serial.replace(/^TW-0*/, ''))}</span><span>Made ${esc(t.year)}</span><span>Tread depth <strong>${t.tread == null ? 'New' : t.tread.toFixed(1) + ' mm'}</strong></span></div>
    </div>
    <div class="cl-price">
      <div class="price">${money(c.prices[t.serial])}<span class="gst">+ GST</span></div>
      <button type="button" class="linkbtn" data-action="remove" data-arg="${t.serial}" aria-label="Remove tyre ${esc(t.serial)} from your cart">Remove</button>
    </div>
  </div>`;
}

function render() {
  const s = getState();
  const c = cartOf(s, key());
  const tyres = c ? cartTyres(s, key()) : [];
  if (!tyres.length) {
    bar.hidden = true;
    patch(root, `<h1 class="d page-title">Your cart</h1>
      ${notice ? `<div class="warnbox" role="alert" style="margin-top:14px">${ICO.warn}<span>${esc(notice)}</span></div>` : ''}
      <div class="card empty" style="margin-top:20px"><p>Your cart is empty. Search by tyre size or brand to find tyres.</p><a class="btn btn-primary" href="${url('site/index.html#shop')}">Shop tyres</a></div>`);
    return;
  }
  const n = tyres.length;
  const tot = totals(cartNet(s, key()), s.settings.gstRate);
  const held = c.status === 'held';
  const expired = c.status === 'expired';
  const groups = sets(s);
  patch(root, `
    <h1 class="d page-title">Your cart</h1>
    <div class="cart-sub">
      <div class="cart-n">${plural(n, 'tyre')}</div>
      ${held ? `<div class="tip holdtip">${ICO.clock}${holdMarkup(c.holdUntil)}</div>` : ''}
      ${c.status === 'payment-pending' ? `<div class="tip holdtip">${ICO.clock}<span>Payment is in progress for these tyres.</span></div>` : ''}
    </div>
    ${expired ? `<div class="warnbox expired" role="alert">${ICO.warn}<span><strong>Your hold has run out.</strong> These tyres are back on sale. Hold them again to keep them for another ${s.settings.holdMinutes} minutes.</span><button type="button" class="btn btn-primary btn-sm" data-action="rehold">Hold them again</button></div>` : ''}
    ${notice ? `<div class="warnbox" role="status" style="margin-top:14px">${ICO.warn}<span>${esc(notice)}</span></div>` : ''}
    <div class="cart-cols">
      <div class="cart-main">
        ${groups.map((g) => `<section class="card pad cset" aria-label="${esc(g.tyres.length === 1 ? '1 tyre' : 'Set of ' + g.tyres.length + ' tyres')}">
          <div class="cset-head">
            <div class="row" style="gap:10px"><h2 class="d">${g.tyres.length === 1 ? '1 tyre' : 'Set of ' + g.tyres.length + ' tyres'}</h2><span class="muted" style="font-size:14px">${esc(g.model.size)} · ${esc(g.model.pattern)}</span></div>
            <a href="${url(`site/tyre.html?model=${encodeURIComponent(g.from)}&qty=${g.tyres.length}`)}" class="cset-link">Change tyres in this set</a>
          </div>
          ${g.tyres.map((t) => line(s, c, t)).join('')}
          ${goodNote(s, g)}
        </section>`).join('')}
        <div class="tip" style="margin-top:18px">${ICO.info}<span><strong>Need a different number of tyres?</strong> "Change tyres in this set" opens the tyre page, where the best-matched tyres are picked for the number you choose. Up to ${s.settings.maxPerOrder} tyres per order.</span></div>
      </div>
      <aside class="card pad csum" aria-labelledby="h-sum">
        <h2 class="d" id="h-sum">Order summary</h2>
        <div class="sumrow"><span class="muted">${plural(n, 'tyre')} (excl. GST)</span><span>${money(tot.net)}</span></div>
        <div class="sumrow"><span class="muted">GST (${Math.round(s.settings.gstRate * 100)}%)</span><span>${money(tot.gst)}</span></div>
        <div class="sumrow"><span class="muted">Delivery or fitting</span><span>Chosen next</span></div>
        <div class="sumtot"><span>Total <span>incl. GST</span></span><span class="d" aria-live="polite">${money(tot.total)}</span></div>
        <button type="button" class="btn btn-primary btn-block tp-main" data-action="checkout"${held ? '' : ' aria-disabled="true"'}>${ICO.lock}Checkout</button>
        <div class="sumnote">${ICO.shield}<span>Tyres in your cart are held for [15 minutes]. Each is a single used tyre, so once sold it is gone. Checkout asks you to confirm the tyres suit your vehicle, then opens the one-page checkout.</span></div>
      </aside>
    </div>`);
  bar.hidden = false;
  patch(bar, `<div class="tp-bar-in"><span class="tpb-t"><span class="d">${money(tot.total)}</span><span class="tpb-n">Total incl. GST · ${plural(n, 'tyre')}</span></span>
    <button type="button" class="btn btn-primary" data-action="checkout"${held ? '' : ' aria-disabled="true"'}>${ICO.lock}Checkout</button></div>`);
}

const handlers = {
  remove: (serial) => {
    notice = null;
    write((s) => { removeFromCart(s, key(), [serial]); return { audit: { portal: 'site', where: 'Cart', what: `Removed ${serial} from the cart; tyre back on sale` } }; });
    toast('Tyre removed from your cart.');
  },
  checkout: () => checkBeforeOrder({ back: 'Back to cart' }),
  rehold: () => {
    const res = write((s) => {
      const rep = reHoldReplacing(s, key(), now());
      return { result: rep.map((r) => replacementText(s, r, 'while your hold had run out')), audit: { portal: 'site', where: 'Cart', what: 'Held the cart tyres again after the hold ran out' + (rep.length ? `; replaced ${rep.map((r) => r.gone.serial).join(', ')}` : '') } };
    });
    notice = res.length ? res.join(' ') + ' Check your cart before you pay.' : null;
    if (!res.length) toast('Your tyres are held again.');
    render();
  }
};
delegate(root, handlers);
delegate(bar, handlers);

render();
startHoldTimers();
subscribe(render);
