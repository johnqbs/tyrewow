// The shop's pop-ups: the quantity question (Main-v8-1 and Main-v8-2), Added to cart, the 4-tyre limit,
// and "Check before you order" (C3b, also on the tyre page as drawn on C1b). Wording is the boards'.
import { openModal } from './modal.js';
import { esc } from './dom.js';
import { icon } from './icons.js';
import { url, asset } from '../paths.js';
import { money } from './format.js';
import { brandLogo, miniPhoto, madeYear } from './tyre-art.js';
import { getState, write, now } from '../store.js';
import { confirmSpec } from '../logic/cart.js';

/** "How many tyres do you need?" Option B can skip it (show all); option A always asks. */
export function askQuantity({ optionA, current, max = 4, onDone }) {
  let pick = current || 2;
  const sub = optionA
    ? 'Every used tyre is one of a kind. We pick the best-matched tyres for you, and you can mix brands in the same size. Up to 4 tyres per order.'
    : 'Optional. We show tyres with enough in stock and pick the best-matched set for you. You can also change the number on each tyre. Up to 4 tyres per order.';
  const opts = () => Array.from({ length: max }, (_, i) => i + 1)
    .map((n) => `<button type="button" class="qopt${n === pick ? ' is-on' : ''}" aria-pressed="${n === pick}" data-q="${n}">${n}</button>`).join('');
  let done = false;
  const m = openModal({
    title: 'How many tyres do you need?',
    body: `<p class="qsub">${esc(sub.replace('Up to 4', 'Up to ' + max))}</p><div class="qopts" role="group" aria-label="Number of tyres">${opts()}</div>`,
    actions: [
      ...(optionA ? [] : [{ label: 'Skip, show all', cls: 'btn-ghost', onClick: (c) => { done = true; c(); onDone(0); } }]),
      { label: 'Show tyres', cls: 'btn-primary', onClick: (c) => { done = true; c(); onDone(pick); } }
    ],
    onClose: () => { if (!done) onDone(null); }
  });
  const group = m.el.querySelector('.qopts');
  group.addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    pick = +b.dataset.q;
    group.querySelectorAll('[data-q]').forEach((x) => { const on = +x.dataset.q === pick; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
  });
  (group.querySelector('.is-on') || group.querySelector('button')).focus();
}

/**
 * Added to cart (Main-v8-2): the tyres picked for the quantity, each tyre's tread and price, then
 * Continue shopping and Checkout. Option A (Main-v8-1) says "Go to cart".
 */
export function addedToCart({ model, tyres, prices, count, optionA }) {
  const q = tyres.length;
  const total = prices.reduce((a, p) => a + p, 0);
  const breakdown = model.isNew ? `${q} × ${money(prices[0])}` : tyres.map((t, i) => `${t.tread.toFixed(1)} mm ${money(prices[i])}`).join(' + ');
  const body = `
    <div class="msec added-row">
      <img src="${asset('tyre-representative.jpg')}" alt="" width="72" height="72" class="added-img">
      <div class="added-info">
        <div class="row" style="gap:8px">${brandLogo(model.brand, 32)}${model.isNew ? '<span class="new-b">New tyre</span>' : '<span class="used-b">Used tyre</span>'}</div>
        <div class="added-size">${esc(model.size)} ${esc(model.rating)} <span>${esc(model.brand)} ${esc(model.model)}</span></div>
        <div class="mini-spec">Tread Pattern: <strong>${esc(model.pattern)}</strong></div>
        ${model.isNew ? `<div class="mfg">Manufactured <strong>${madeYear(model.year)}</strong></div>` : ''}
      </div>
      <div class="added-total"><span class="mini-spec">${esc(breakdown)}</span><div class="price">${money(total)}<span class="gst">+ GST</span></div></div>
    </div>
    <div class="msec">
      <div class="lbl">Your tyres</div>
      <div class="row" style="gap:10px;margin-top:8px">${tyres.map((t, i) => `<div class="uthumb">${miniPhoto('Actual photo of tyre T' + (i + 1))}<span class="ulab">T${i + 1}</span></div>`).join('')}</div>
      <p class="mini-p">These are the best-matched tyres for your quantity: the closest tread depths, deepest first. Your cart shows each tyre's photos and tread depth before you pay. To choose different tyres, use See all tyres.</p>
    </div>`;
  const m = openModal({
    title: 'Added to cart', tone: 'tint', wide: true, body,
    headIcon: `<img src="${asset('tick-blue.png')}" alt="" width="21" height="22" style="height:22px;width:auto;display:block">`,
    actions: [
      { label: 'Continue shopping', cls: 'btn-ghost' },
      optionA ? { label: `Go to cart (${count})`, cls: 'btn-primary', href: url('site/cart.html') }
        : { label: `Checkout (${count})`, cls: 'btn-primary', onClick: (c) => { c(); checkBeforeOrder({}); } }
    ]
  });
  return m;
}

/** The 4-tyre retail limit (Main-v8-2): nothing was added. */
export function limitPopup({ limit, count }) {
  return openModal({
    title: limit.title, tone: 'amber', body: `<div class="msec"><p class="limit-p">${esc(limit.message)}</p></div>`,
    actions: [
      { label: 'OK', cls: 'btn-ghost' },
      ...(count ? [{ label: `Checkout (${count})`, cls: 'btn-primary', onClick: (c) => { c(); checkBeforeOrder({}); } }] : [])
    ]
  });
}

/**
 * Check before you order (C3b). From the tyre page it lists the size, load and speed, tread pattern and
 * quantity (C1b); from the cart it goes back to the cart. It leads straight to checkout (C10). Continuing
 * stores the confirmation with the cart's serials (cart.js confirmSpec). On the checkout page itself,
 * onContinue replaces the move to checkout and backHref sends Back to the cart.
 */
export function checkBeforeOrder({ facts = null, back = 'Back', next = url('site/checkout.html'), onContinue = null, backHref = null }) {
  let ok = false;
  const body = `
    ${facts ? `<div class="chk-facts">${facts.map(([l, v]) => `<div class="fact"><span class="lbl">${esc(l)}</span><span class="fv">${esc(v)}</span></div>`).join('')}</div>` : ''}
    <div class="chk-red"><strong>No refund or cancellation.</strong> We cannot refund or cancel an order if the tyres do not suit your vehicle.</div>
    <label class="chk-line"><input type="checkbox" id="chk-ok"><span>I have checked that these tyres meet my vehicle's specifications.</span></label>`;
  const m = openModal({
    title: 'Check before you order', tone: 'note',
    sub: "Please make sure these tyres meet your vehicle's specifications. If you are unsure about any of the tyre specifications, talk to a tyre expert before you place your order.",
    headIcon: `<span class="head-ico">${icon('warn', 24)}</span>`,
    body: `<div class="chk-body">${body}</div>`, actions: []
  });
  const proceed = (close) => {
    const key = getState().persons.site || 'guest';
    write((s) => {
      const spec = confirmSpec(s, key, now());
      return spec ? { audit: { portal: 'site', where: 'Check before you order', what: `Confirmed the tyres meet the vehicle's specifications (${spec.serials.join(', ')})` } } : {};
    });
    if (onContinue) { close(); onContinue(); } else location.href = next;
  };
  const setActions = () => m.setActions([
    backHref ? { label: back, cls: 'btn-ghost', href: backHref } : { label: back, cls: 'btn-ghost' },
    ok ? { label: 'Continue to checkout', cls: 'btn-primary', onClick: proceed, html: `Continue to checkout<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>` }
      : { label: 'Tick the box to continue', disabled: true }
  ]);
  setActions();
  m.el.querySelector('#chk-ok').addEventListener('change', (e) => { ok = e.target.checked; setActions(); });
  m.el.querySelector('#chk-ok').focus();
  return m;
}
