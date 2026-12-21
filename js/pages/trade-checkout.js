// T4 Trade checkout: the held tyres with trade and retail prices, where to deliver (the account's shop address
// or another address), the buyer's order reference, card payment and the summary. Payment uses the same
// demo outcomes as the customer checkout (Next payment on the demo tools); success goes to T9.
import { boot } from '../boot.js';
import { getState, subscribe, write, now, actor } from '../store.js';
import * as T from '../logic/trade.js';
import { cartOf, removeFromCart, reHold } from '../logic/cart.js';
import { beginPayment, settlePayment } from '../logic/checkout.js';
import { esc, patch, delegate, session, syncFieldError } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { money, plural, dayMed } from '../ui/format.js';
import { brandLogo, stockImage } from '../ui/tyre-art.js';
import { holdMarkup, startHoldTimers } from '../ui/hold-timer.js';
import { toast } from '../ui/toast.js';

boot();
const root = document.getElementById('page-root');
const FORM = 't4-form';
const key = () => T.tradeKey(getState().persons.trade);
const acc = () => T.accountById(getState(), getState().persons.trade);
const audit = (what) => ({ portal: 'trade', who: actor('trade'), where: 'Trade checkout', what });
const f = Object.assign({ deliver: 'account', street: '', suburb: '', city: '', postcode: '', reference: '', cardNo: '4242 4242 4242 4242', expiry: '12 / 28', cvc: '' }, session.get(FORM, {}), { cvc: '' });
let errs = {};
let tried = false;
let payMsg = null;
let settleTimer = null;
let leaving = false;
const save = () => { const x = Object.assign({}, f); delete x.cardNo; delete x.cvc; delete x.expiry; session.set(FORM, x); };

const star = '<span class="req" aria-hidden="true">*</span>';
function field(k, label, { hint = '', auto = '', mode = '', flex = '1 1 200px', req = true, type = 'text', ph = '' } = {}) {
  const e = errs[k];
  const desc = [hint ? `h-${k}` : '', e ? `e-${k}` : ''].filter(Boolean).join(' ');
  return `<div class="fld" style="flex:${flex}"><label for="f-${k}">${esc(label)} ${req ? star : ''}</label>
    <input class="in" id="f-${k}" name="${k}" type="${type}" value="${esc(f[k])}"${auto ? ` autocomplete="${auto}"` : ''}${mode ? ` inputmode="${mode}"` : ''}${ph ? ` placeholder="${esc(ph)}"` : ''}${req ? ' aria-required="true"' : ''}${e ? ' aria-invalid="true"' : ''}${desc ? ` aria-describedby="${desc}"` : ''}>
    ${hint ? `<span class="hint" id="h-${k}">${esc(hint)}</span>` : ''}${e ? `<span class="err" id="e-${k}">${esc(e)}</span>` : ''}</div>`;
}

function tyreRow(s, t, price) {
  const m = T.modelById(s, t.modelId);
  const retail = T.retailPrice(s, t);
  return `<div class="yt"><div class="timg s76">${stockImage(58)}</div>
    <div class="info"><div class="tags">${brandLogo(m.brand, 24)}<span class="used-b">Used tyre</span><span class="qseal">${icon('check', 13)}Quality Certified</span>${t.deal ? `<span class="badge b-amber">${esc(T.dealLabel(t))}</span>` : ''}</div>
      <div class="nm"><span class="d">${esc(T.sizeOf(m))}</span> <span>${esc(m.brand)} ${esc(m.model)}</span></div>
      <div class="facts"><span>${esc(m.pattern || '')}</span><span>Tread depth <strong>${t.tread == null ? 'New' : Number(t.tread).toFixed(1) + ' mm'}</strong></span><span>Made ${esc(t.year)}</span></div></div>
    <div class="pr"><div><span class="d">${money(price)}</span> <span class="gst">+ GST</span></div>${retail > price ? `<div class="was">Retail ${money(retail)}</div>` : ''}
      <button type="button" class="rm" data-action="remove" data-arg="${esc(t.serial)}" aria-label="Remove ${esc(m.brand)} ${esc(m.model)}">Remove</button></div></div>`;
}

function holdLine(c, n) {
  if (c.status === 'expired') return `<div class="t4-hold" role="alert" style="background:var(--red-bg);border-color:#E9B4B4">${icon('warn', 20)}<span><strong>Your hold has run out.</strong> These tyres are back on sale. <button type="button" class="linkbtn" style="min-height:0" data-action="rehold">Hold them again</button></span></div>`;
  if (c.status === 'payment-pending') return `<div class="t4-hold" role="status">${icon('clock', 20)}<span><strong>Waiting for the bank…</strong> Your tyres stay held while the payment goes through. Please do not close this page.</span></div>`;
  return `<div class="t4-hold">${icon('clock', 20)}<span>Your ${plural(n, 'tyre')} are held for you for${holdMarkup(c.holdUntil, '')}. Prices are locked while they are held. Trade accounts have no limit on tyres per order.</span></div>`;
}

function render() {
  if (leaving) return;
  const s = getState();
  const a = acc();
  if (!a || !a.roles.includes('Buyer')) {
    patch(root, `<h1 class="d tr-h1">Trade checkout</h1><div class="note mt18">${icon('info', 18)}<span>Choose a trade buyer account in the demo bar, such as Mt Roskill Tyres.</span></div>`);
    return;
  }
  const c = cartOf(s, key());
  const items = T.orderGroups(s, key()).flatMap((g) => g.items);
  if (!c || !items.length) {
    patch(root, `<h1 class="d tr-h1">Trade checkout</h1><div class="card pad mt18" style="max-width:620px"><p style="margin:0 0 14px">Your order is empty. Add tyres in the Trade shop, then come back to place the order.</p>
      <a class="btn btn-primary" href="${url('trade/shop.html')}">${icon('back', 18)}Back to Trade shop</a></div>`);
    return;
  }
  const sum = T.orderSummary(s, key());
  const dates = T.tradeDates(s, key(), now());
  const pending = c.status === 'payment-pending';
  const expired = c.status === 'expired';
  const n = Object.keys(errs).length;
  const shopLine = (a.address || '').replace(/\s+\d{4}$/, '');
  const when = `Ready from ${esc(dayMed(dates.ready))}, delivered ${esc(dayMed(dates.delivered))}. [Delivery fee to be confirmed]`;
  patch(root, `<h1 class="d tr-h1">Trade checkout</h1>
    ${holdLine(c, items.length)}
    <div class="t4"><div class="l">
      <section class="card pad" aria-labelledby="h-yt"><div class="yt-h"><h2 class="d" id="h-yt">Your tyres (${items.length})</h2><span class="badge b-navy">Trade prices applied</span></div>
        ${items.map((it) => tyreRow(s, it.tyre, it.price)).join('')}
        <a class="linkbtn" style="margin-top:12px;display:inline-flex;gap:6px;align-items:center" href="${url('trade/shop.html')}">${icon('plus', 16)}Add more tyres</a></section>
      <section class="card pad tr-card" id="deliver" aria-labelledby="h-dl"><h2 class="d" id="h-dl">Deliver to</h2>
        <div role="radiogroup" aria-labelledby="h-dl" style="display:flex;flex-direction:column;gap:10px">
          <label class="opt${f.deliver === 'account' ? ' on' : ''}"><input type="radio" name="deliver" value="account"${f.deliver === 'account' ? ' checked' : ''}>
            <div><div class="t">${esc(a.name)}${shopLine ? ', ' + esc(shopLine) : ''}</div><div class="s">Delivery to your shop. ${when}</div></div></label>
          <label class="opt${f.deliver === 'other' ? ' on' : ''}"><input type="radio" name="deliver" value="other"${f.deliver === 'other' ? ' checked' : ''}>
            <div style="flex:1"><div class="t">Add another delivery address</div>${f.deliver === 'other' ? `<div class="s">${when}</div>` : ''}</div><span class="plus">${icon('plus', 20)}</span></label>
        </div>
        ${f.deliver === 'other' ? `<div class="frow">${field('street', 'Street address', { auto: 'address-line1', flex: '1 1 100%' })}</div>
          <div class="frow">${field('suburb', 'Suburb', { auto: 'address-level3', flex: '1 1 180px' })}${field('city', 'Town or city', { auto: 'address-level2', flex: '1 1 180px' })}${field('postcode', 'Postcode', { auto: 'postal-code', mode: 'numeric', flex: '0 1 140px' })}</div>` : ''}
        <div class="frow">${field('reference', 'Your order reference (optional)', { hint: 'Shown on your tax invoice', req: false, flex: '0 1 320px' })}</div></section>
      <section class="card pad tr-card" aria-labelledby="h-pay"><h2 class="d" id="h-pay">Payment</h2>
        <div class="opt on" style="cursor:default;align-items:center"><span class="radio on" aria-hidden="true"></span>${icon('card', 20)}<strong>Pay by card</strong></div>
        <div class="frow">${field('cardNo', 'Card number', { auto: 'cc-number', mode: 'numeric', flex: '2 1 240px' })}${field('expiry', 'Expiry', { auto: 'cc-exp', ph: 'MM / YY', flex: '1 1 110px' })}${field('cvc', 'CVC', { auto: 'cc-csc', mode: 'numeric', flex: '1 1 90px' })}</div>
        <div class="note">${icon('info', 18)}<span>Trade orders are paid by card at launch. Payment terms for key accounts are handled outside the website. [Credit accounts planned for a later phase.]</span></div></section>
    </div>
    <aside class="r"><section class="card pad t4sum" aria-labelledby="h-sum"><h2 class="d" id="h-sum">Order summary</h2>
      <div class="r"><span class="muted">${esc(plural(sum.count, 'tyre'))} at trade prices (excl. GST)</span><span>${money(sum.net)}</span></div>
      <div class="r"><span class="muted">GST (${Math.round(s.settings.gstRate * 100)}%)</span><span>${money(sum.gst)}</span></div>
      <div class="r"><span class="muted">${f.deliver === 'other' ? 'Delivery' : 'Delivery to your shop'}</span><span>[TBC]</span></div>
      <div class="tot"><span><strong>Total</strong> <span class="muted" style="font-size:13px">incl. GST</span></span><span class="d">${money(sum.total)}</span></div>
      ${tried && n ? `<div class="paymsg error" role="alert" id="t4-sum" style="margin-top:12px">${icon('warn', 18)}<span>Some details are missing or need fixing (${n}). Check the fields marked.</span></div>` : ''}
      ${payMsg ? `<div class="paymsg ${payMsg.tone}" role="alert" style="margin-top:12px">${icon(payMsg.tone === 'error' ? 'warn' : 'info', 18)}<span>${esc(payMsg.text)}</span></div>` : ''}
      <button type="button" class="btn btn-primary btn-block" style="margin-top:14px" data-action="place"${pending || expired ? ' aria-disabled="true"' : ''}>${pending ? 'Waiting for the bank…' : `${icon('lock', 18)}Place trade order`}</button>
      ${sum.saved > 0 ? `<div class="save" style="margin-top:12px">${icon('tag', 15)}<span>You save ${money(sum.saved)} against retail prices (excl. GST).</span></div>` : ''}
      <div class="terms" style="margin-top:12px">By placing the order you agree to the trade terms. A tax invoice is emailed and kept in Orders and invoices.</div></section></aside></div>`);
}

function place() {
  const s = getState();
  errs = T.tradeCheckoutErrors(f, now());
  tried = true;
  payMsg = null;
  if (Object.keys(errs).length) {
    render();
    const el = root.querySelector('[aria-invalid="true"]');
    if (el) el.focus();
    return;
  }
  const details = T.tradeOrderDetails(s, acc(), f);
  const started = write((st) => {
    const r = beginPayment(st, key(), details, now());
    return r ? { result: r, audit: audit(`Place trade order pressed: ${plural(cartOf(st, key()).serials.length, 'tyre')} moved to Payment pending (card)`) } : { result: null };
  });
  save();
  if (!started) { payMsg = { tone: 'error', text: 'Your hold has run out. Hold the tyres again, then place the order.' }; render(); return; }
  render();
  schedule();
}

function schedule() {
  clearTimeout(settleTimer);
  const c = cartOf(getState(), key());
  if (!c || c.status !== 'payment-pending' || !c.payment) return;
  settleTimer = setTimeout(settle, Math.max(0, c.payment.readyAt - now()) + 30);
}

function settle() {
  const r = write((s) => {
    const out = settlePayment(s, key(), now());
    if (!out) return { result: null };
    if (out.status === 'paid') return { result: out, messages: out.messages, audit: audit(`Trade order ${out.order.id} placed and paid (card ending ${out.order.payment.last4}); tax invoice emailed`) };
    return { result: out, audit: audit(out.status === 'declined' ? (out.released ? `Payment declined ${out.failures} times; tyres released` : `Payment declined (${out.failures}); tyres held again`) : 'Payment cancelled; tyres held again') };
  });
  if (!r) { schedule(); return; }
  if (r.status === 'paid') {
    leaving = true;
    session.set(FORM, {});
    location.href = url('trade/order-placed.html?id=' + encodeURIComponent(r.order.id));
    return;
  }
  if (r.status === 'declined' && r.released) payMsg = { tone: 'error', text: `Your card was declined ${r.failures} times, so we released your tyres and they are back on sale. Add tyres again in the Trade shop.` };
  else if (r.status === 'declined') payMsg = { tone: 'error', text: `Your card was declined. Check the details or use another card. Your tyres are still held. You can try ${r.left === 1 ? 'once more' : r.left + ' more times'}.` };
  else payMsg = { tone: 'info', text: 'The payment was cancelled. Your tyres are still held, so you can try again.' };
  render();
}

delegate(root, {
  remove: (serial) => { write((st) => { removeFromCart(st, key(), [serial]); return { audit: audit(`Removed ${serial} from the order`) }; }); },
  rehold: () => {
    const r = write((st) => { const x = reHold(st, key(), now()); if (x.gone.length) removeFromCart(st, key(), x.gone); return { result: x, audit: audit(`Held the order again${x.gone.length ? `; ${x.gone.length} sold meanwhile` : ''}`) }; });
    toast(r.gone.length ? `${plural(r.gone.length, 'tyre')} sold while your hold had run out, so ${r.gone.length === 1 ? 'it was' : 'they were'} removed.` : 'Your tyres are held again.');
  },
  place: () => place()
});
root.addEventListener('input', (e) => {
  const k = e.target.name;
  if (!k || k === 'deliver' || !(k in f)) return;
  f[k] = e.target.value;
  save();
});
root.addEventListener('change', (e) => {
  if (e.target.name === 'deliver') { f.deliver = e.target.value; save(); render(); }
});
root.addEventListener('focusout', (e) => {
  if (!tried || !e.target.name || !(e.target.name in f)) return;
  errs = T.tradeCheckoutErrors(f, now());
  syncFieldError(e.target.name, errs[e.target.name]);
  const sum = document.getElementById('t4-sum');
  const n = Object.keys(errs).length;
  if (sum) { if (n) sum.querySelector('span').textContent = `Some details are missing or need fixing (${n}). Check the fields marked.`; else sum.remove(); }
});

render();
subscribe(render);
startHoldTimers();
schedule();
if (location.hash === '#deliver') setTimeout(() => { const el = document.getElementById('deliver'); if (el) el.scrollIntoView({ block: 'start' }); }, 50);
