// Checkout (C10): one page with 1 Your details, 2 Delivery, 3 Payment and 4 Review and pay, beside the order
// summary (requirements 15 Dec section 6). The rules (validation, shops, payment outcomes) are in
// logic/checkout.js. Typed details are kept in this tab's session, never the card details (deep dive section 5
// row 8). The page reads the cart again whenever the shared state changes: if the hold runs out it holds the same
// tyres again, or shows the next best match for any that sold, before payment (section 1 row 4).
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { cartOf, cartTyres, cartNet, specConfirmed, reHoldReplacing } from '../logic/cart.js';
import { orderList } from '../logic/matching.js';
import { totals } from '../logic/pricing.js';
import { deliveryChoices, fittingShops, validateCheckout, orderDetails, beginPayment, settlePayment, cartReadyFrom } from '../logic/checkout.js';
import { SAMPLE_ADDRESSES, DEFAULT_AREA, addressLine } from '../data/places.js';
import { esc, patch, session } from '../ui/dom.js';
import { url } from '../paths.js';
import { money, dayShort, plural } from '../ui/format.js';
import { icon } from '../ui/icons.js';
import { brandLogo, photo, madeYear } from '../ui/tyre-art.js';
import { holdMarkup, startHoldTimers } from '../ui/hold-timer.js';
import { checkBeforeOrder } from '../ui/shop-modals.js';
import { replacementText } from '../ui/tyre-text.js';

boot();
const root = document.getElementById('co-root');
const bar = document.getElementById('co-bar');
const FORM_KEY = 'tw-checkout';
const MSG_KEY = 'tw-checkout-msg';
const key = () => getState().persons.site || 'guest';
const person = () => { const s = getState(); return s.customers.find((c) => c.id === s.persons.site) || null; };

const ICO = {
  clock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8A4B00" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  note: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7A4A00" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;display:block"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></svg>',
  ok: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="flex:none;display:block;margin-top:1px"><circle cx="12" cy="12" r="11" fill="#1FAE46"/><path d="M7 12.5l3 3 7-7" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  tick: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;display:block"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8A4B00" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:1px"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>',
  err: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8E1B1B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:1px"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.5"/></svg>'
};

// ---------- Form state ----------
const CARD_FIELDS = ['cardNo', 'cardExp', 'cardCvc', 'cardName'];
// The board's sample test card, so a demo can pay without typing a card (the product uses the provider's hosted fields).
const TEST_CARD = { cardNo: '4242 4242 4242 4242', cardExp: '12 / 28', cardCvc: '123' };
function initialForm() {
  const s = getState();
  const p = person();
  const a = (p && p.addresses[0]) || {};
  const saved = session.get(FORM_KEY, null);
  const f = {
    first: p ? p.first : '', last: p ? p.last : '', email: p ? p.email : '', mobile: p ? p.mobile : '',
    find: '', street: a.street || '', unit: a.unit || '', suburb: a.suburb || '', city: a.city || '', postcode: a.postcode || '', instr: '',
    dl: deliveryChoices(s).address ? 'addr' : 'shop', area: a.suburb || DEFAULT_AREA, areaUsed: a.suburb || DEFAULT_AREA, shopId: null,
    pm: 'card', same: true, bstreet: '', bsuburb: '', bcity: '', bpostcode: ''
  };
  if (saved && saved.who === (p ? p.id : 'guest')) Object.assign(f, saved.f);
  Object.assign(f, TEST_CARD, { cardName: [f.first, f.last].filter(Boolean).join(' ') });
  if (!f.find && f.street) f.find = addressLine(f);
  return f;
}
const f = initialForm();
let cardNameTouched = false;
function saveForm() {
  const keep = Object.fromEntries(Object.entries(f).filter(([k]) => !CARD_FIELDS.includes(k)));
  const p = person();
  session.set(FORM_KEY, { who: p ? p.id : 'guest', f: keep });
}

// Page state (not kept across a refresh)
let errors = {};
let agree = false;
let notice = null; // { tone: 'ok' | 'warn', text }
let payMsg = null; // { tone: 'error' | 'info', text }
let sumOpen = false;
let mapOpen = false;
let shopMsg = '';
let specAsked = false;
let leaving = false;
let settleTimer = null;
let sig = '';

// ---------- Pieces ----------
const req = ' <span class="req" aria-hidden="true">*</span>';
function fld(k, label, o = {}) {
  const { required = true, type = 'text', hint = '', auto = '', flex = '1 1 200px', ph = '', mode = '' } = o;
  const err = errors[k];
  const desc = [hint ? 'h-' + k : '', 'e-' + k].filter(Boolean).join(' ');
  return `<div class="fld" style="flex:${flex}">
    <label for="f-${k}">${esc(label)}${required ? req : ' <span class="opt-l">(optional)</span>'}</label>
    <input class="in" id="f-${k}" data-f="${k}" type="${type}" value="${esc(f[k])}"${ph ? ` placeholder="${esc(ph)}"` : ''}${auto ? ` autocomplete="${auto}"` : ''}${mode ? ` inputmode="${mode}"` : ''}${required ? ' aria-required="true"' : ''}${err ? ' aria-invalid="true"' : ''} aria-describedby="${desc}">
    ${hint ? `<span class="hint" id="h-${k}">${esc(hint)}</span>` : ''}
    <span class="err" id="e-${k}"${err ? '' : ' hidden'}>${err ? esc(err) : ''}</span>
  </div>`;
}
const errLine = (k) => `<span class="err" id="e-${k}"${errors[k] ? '' : ' hidden'}>${errors[k] ? esc(errors[k]) : ''}</span>`;
function radioCard(name, value, ic, title, sub, { disabled = false } = {}) {
  const on = f[name] === value;
  return `<label class="opt${on ? ' is-on' : ''}${disabled ? ' is-off' : ''}"><input class="sr" type="radio" name="${name}" value="${value}" data-f="${name}"${on ? ' checked' : ''}${disabled ? ' disabled' : ''}>
    <span class="radio${on ? ' on' : ''}" aria-hidden="true"></span><span class="oic" aria-hidden="true">${ic}</span>
    <span class="otx"><span class="ot">${title}</span><span class="os">${sub}</span></span></label>`;
}
function tickRow(id, on, text) {
  return `<label class="tickrow"><input class="sr" type="checkbox" id="${id}"${on ? ' checked' : ''}><span class="cbx${on ? ' on' : ''}" aria-hidden="true">${ICO.tick}</span><span>${text}</span></label>`;
}

/** Tyres grouped by their specification line ("195/65R15 91H · Tread Pattern Asymmetric · Used tyres"). */
function specGroups(s, c) {
  const sets = new Map();
  cartTyres(s, c.key).forEach((t) => { const from = (c.from || {})[t.serial] || t.modelId; if (!sets.has(from)) sets.set(from, []); sets.get(from).push(t); });
  const groups = new Map();
  [...sets.entries()].forEach(([from, tyres]) => {
    const m = s.catalogue.find((x) => x.id === from) || s.catalogue.find((x) => x.id === tyres[0].modelId);
    const k = `${m.size}|${m.rating}|${m.pattern}|${m.isNew}`;
    if (!groups.has(k)) groups.set(k, { model: m, tyres: [] });
    groups.get(k).tyres.push(...orderList(s, from, tyres));
  });
  return [...groups.values()].map((g) => Object.assign(g, {
    line: `${g.model.size} ${g.model.rating} · Tread Pattern ${g.model.pattern} · ${g.model.isNew ? 'New' : 'Used'} ${g.tyres.length === 1 ? 'tyre' : 'tyres'}`
  }));
}
function backHref(s, c) {
  const sets = [...new Set(c.serials.map((x) => (c.from || {})[x] || s.tyres.find((t) => t.serial === x).modelId))];
  return sets.length === 1 ? url(`site/tyre.html?model=${encodeURIComponent(sets[0])}&qty=${c.serials.length}`) : url('site/cart.html');
}
function checkFacts(s, c) {
  const g = specGroups(s, c);
  return g.length === 1 ? [['Size', g[0].model.size], ['Load and speed', g[0].model.rating], ['Tread Pattern', g[0].model.pattern], ['Quantity', String(c.serials.length)]] : null;
}

function toBlock(s) {
  const isAddr = f.dl === 'addr';
  const sh = s.shops.find((x) => x.id === f.shopId);
  const name = isAddr ? [f.first, f.last].filter(Boolean).join(' ') : (sh ? sh.name : '');
  const addr = isAddr ? (f.street ? addressLine(f) : '') : (sh ? sh.address : '');
  return `<div class="lbl">${isAddr ? 'Delivering to' : 'Fitted at'}</div><strong>${name ? esc(name) : '<span class="muted" style="font-weight:500">Not entered yet</span>'}</strong>${addr ? `<span class="muted">${esc(addr)}</span>` : ''}`;
}

function summary(s, c, tot) {
  const sh = s.shops.find((x) => x.id === f.shopId);
  const isAddr = f.dl === 'addr';
  return `<aside class="card pad co-sum${sumOpen ? ' open' : ''}" id="co-sum" aria-labelledby="h-sum">
    <div class="co-sumh"><h2 class="d" id="h-sum">Your order</h2><a href="${backHref(s, c)}">Edit tyres</a></div>
    ${specGroups(s, c).map((g) => `<div class="co-spec">${esc(g.line)}</div>
      <ul class="co-rows">${g.tyres.map((t) => { const m = s.catalogue.find((x) => x.id === t.modelId); return `<li class="orow">
        <span class="oth">${photo(t, 'side')}</span>
        <span class="ytx">${brandLogo(m.brand, 15)}<span class="om">${esc(m.model)}</span><span class="od">${t.tread == null ? '<strong>New</strong>' : `<strong>${t.tread.toFixed(1)} mm</strong> tread`} · Made ${esc(madeYear(t.year))}</span></span>
        <strong class="op">${money(c.prices[t.serial])}</strong></li>`; }).join('')}</ul>`).join('')}
    <div class="sumrow"><span class="muted">${plural(c.serials.length, 'tyre')} (excl. GST)</span><span>${money(tot.net)}</span></div>
    <div class="sumrow"><span class="muted">${isAddr ? 'Courier to your address' : 'Delivery to ' + esc(sh ? sh.name : 'your fitting shop')}</span><span>[TBC]</span></div>
    <div class="sumrow"><span class="muted">GST (${Math.round(s.settings.gstRate * 100)}%)</span><span>${money(tot.gst)}</span></div>
    <div class="sumtot"><span>Total <span>incl. GST</span></span><span class="d" aria-live="polite">${money(tot.total)}</span></div>
    <div class="co-fees">Delivery and fitting fees will be added here once confirmed.</div>
    <div class="co-to" id="co-to">${toBlock(s)}</div>
  </aside>`;
}

function secDetails(p) {
  return `<section class="card pad co-sec" aria-labelledby="h-det">
    <div class="co-sh"><h2 class="d" id="h-det"><span class="sn" aria-hidden="true">1</span>Your details</h2>
      ${p ? `<span class="co-acc">Signed in as <strong>${esc(p.first + ' ' + p.last)}</strong></span>` : `<span class="co-acc">Have an account? <a href="${url('site/sign-in.html?next=checkout')}">Sign in</a></span>`}</div>
    ${p ? '' : `<div data-demo-only><button type="button" class="demo-chip" data-action="fill">${icon('sliders', 16)}Demo: fill in sample details</button></div>`}
    <div class="frow">${fld('first', 'First name', { auto: 'given-name' })}${fld('last', 'Last name', { auto: 'family-name' })}</div>
    <div class="frow">${fld('email', 'Email', { type: 'email', auto: 'email', hint: 'We send your order confirmation here.', flex: '1 1 260px' })}${fld('mobile', 'Mobile', { type: 'tel', auto: 'tel', hint: 'For delivery updates and fitting bookings.' })}</div>
  </section>`;
}

function mapSvg(list) {
  const pins = [[120, 90], [250, 150], [330, 70], [190, 210]];
  return `<svg width="100%" viewBox="0 0 420 260" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Map of partner tyre shops" style="display:block;border-radius:10px"><rect width="420" height="260" fill="#E8EEF9"/><path d="M0 60h420M0 140h420M0 220h420M70 0v260M190 0v260M310 0v260" stroke="#FFFFFF" stroke-width="8"/><path d="M0 180L420 100" stroke="#FFFFFF" stroke-width="12"/><rect x="200" y="152" width="90" height="46" rx="6" fill="#D4E6D2"/>${list.map((x, i) => `<g><circle cx="${pins[i][0]}" cy="${pins[i][1]}" r="13" fill="${x.shop.id === f.shopId ? '#0049E2' : '#0A1A44'}"/><text x="${pins[i][0]}" y="${pins[i][1] + 5}" text-anchor="middle" font-family="Inter" font-weight="700" font-size="13" fill="#FFFFFF">${i + 1}</text></g>`).join('')}</svg>`;
}

function secDelivery(s, ch, list) {
  const isAddr = f.dl === 'addr';
  const opts = `<div class="opts" role="radiogroup" aria-labelledby="h-del">
    ${radioCard('dl', 'addr', icon('courier', 20, 'style="color:#56627C"'), 'To your address', ch.address ? 'Delivered to your door by courier.' : '<span class="badge b-grey">Coming soon</span>', { disabled: !ch.address })}
    ${radioCard('dl', 'shop', icon('wrench', 20, 'style="color:#0049E2"'), 'Fitted at a partner tyre shop', 'We deliver to the shop. They fit your tyres.')}
  </div>${errLine('dl')}`;
  const addr = `<div class="sub">
    <div class="frow"><div class="fld" style="flex:1 1 100%"><label for="f-find">Find your address${req}</label>
      <div class="combo"><input class="in" id="f-find" data-f="find" type="text" value="${esc(f.find)}" placeholder="Start typing your address" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="find-list" autocomplete="off" aria-describedby="h-find">
        <ul class="combo-list" id="find-list" role="listbox" aria-label="Matching addresses" hidden></ul></div>
      <span class="hint" id="h-find">Start typing and pick your address from the list. You can edit the details below.</span></div></div>
    <div class="frow">${fld('street', 'Street address', { flex: '2 1 260px', auto: 'address-line1' })}${fld('unit', 'Apartment, unit or floor', { required: false, flex: '1 1 160px', auto: 'address-line2' })}</div>
    <div class="frow">${fld('suburb', 'Suburb', { flex: '1 1 160px', auto: 'address-level3' })}${fld('city', 'City', { flex: '1 1 160px', auto: 'address-level2' })}${fld('postcode', 'Postcode', { flex: '0 1 110px', auto: 'postal-code', mode: 'numeric' })}</div>
    <div class="frow">${fld('instr', 'Delivery instructions', { required: false, flex: '1 1 100%', ph: 'For example: leave at the garage' })}</div>
    <div class="note">${ICO.note}<span><strong>Courier delivery:</strong> [delivery time and fee to be confirmed]. Someone needs to be home, or tell us where to leave the tyres.</span></div>
  </div>`;
  const shop = `<div class="sub">
    <div class="frow co-find"><div class="fld" style="flex:1 1 260px"><label for="f-area">Your suburb or postcode</label>
      <input class="in" id="f-area" data-f="area" type="text" value="${esc(f.area)}" autocomplete="address-level3" aria-describedby="e-area"${shopMsg ? ' aria-invalid="true"' : ''}>
      <span class="err" id="e-area"${shopMsg ? '' : ' hidden'}>${esc(shopMsg)}</span></div>
      <button type="button" class="btn btn-ghost" data-action="findShops">Find shops</button></div>
    <div class="co-shops">
      <div class="co-shoplist" role="radiogroup" aria-label="Partner tyre shops">
        ${list.map((x, i) => { const on = x.shop.id === f.shopId; return `<label class="shop${on ? ' is-on' : ''}"><input class="sr" type="radio" name="shopId" value="${x.shop.id}" data-f="shopId"${on ? ' checked' : ''}>
          <span class="radio${on ? ' on' : ''}" aria-hidden="true"></span><span class="sn2" aria-hidden="true">${i + 1}</span>
          <span class="otx"><span class="ot" style="font-size:16px">${esc(x.shop.name)}</span><span class="os">${esc(x.shop.address)}</span><span class="os" style="margin-top:4px"><strong style="color:#0A1A44">${x.km.toFixed(1)} km</strong> · Next free fitting ${esc(dayShort(x.next))}</span></span></label>`; }).join('')}
        ${errLine('shopId')}
      </div>
      <button type="button" class="linkbtn co-maptoggle" data-action="map" aria-expanded="${mapOpen}" aria-controls="co-map">${mapOpen ? 'Hide map' : 'Show map'}</button>
      <div class="co-map${mapOpen ? ' open' : ''}" id="co-map">${mapSvg(list)}</div>
    </div>
    <div class="note">${ICO.note}<span><strong>Fitting fee:</strong> [fitting fee and who collects it to be confirmed]. The shop will contact you to book a fitting time.</span></div>
  </div>`;
  return `<section class="card pad co-sec" aria-labelledby="h-del">
    <div class="co-sh"><h2 class="d" id="h-del"><span class="sn" aria-hidden="true">2</span>Delivery</h2></div>
    ${opts}${isAddr ? addr : shop}
  </section>`;
}

function secPayment(ch) {
  const isAddr = f.dl === 'addr';
  const showBilling = f.pm === 'card' && (!isAddr || !f.same);
  const card = `<div class="sub">
    <div class="frow">${fld('cardNo', 'Card number', { flex: '2 1 260px', auto: 'cc-number', mode: 'numeric' })}${fld('cardExp', 'Expiry', { flex: '1 1 100px', auto: 'cc-exp', ph: 'MM / YY' })}${fld('cardCvc', 'CVC', { flex: '1 1 80px', type: 'password', auto: 'cc-csc', mode: 'numeric' })}</div>
    <div class="frow">${fld('cardName', 'Name on card', { flex: '1 1 260px', auto: 'cc-name' })}</div>
    ${isAddr ? tickRow('f-same', f.same, 'Billing address is the same as my delivery address') : ''}
    ${showBilling ? `<div class="co-bill"><div class="co-billh">Billing address</div>
      <div class="frow">${fld('bstreet', 'Street address', { flex: '2 1 240px', ph: 'Start typing your billing address', auto: 'billing address-line1' })}${fld('bsuburb', 'Suburb', { flex: '1 1 140px', auto: 'billing address-level3' })}</div>
      <div class="frow">${fld('bcity', 'City', { flex: '1 1 160px', auto: 'billing address-level2' })}${fld('bpostcode', 'Postcode', { flex: '0 1 110px', auto: 'billing postal-code', mode: 'numeric' })}</div></div>` : ''}
  </div>`;
  const ap = `<div class="sub"><div class="tip" style="padding:12px 14px">You will go to Afterpay to finish paying, then come back here to see your order. [Afterpay to be confirmed for launch.]</div></div>`;
  return `<section class="card pad co-sec" aria-labelledby="h-pay">
    <div class="co-sh"><h2 class="d" id="h-pay"><span class="sn" aria-hidden="true">3</span>Payment</h2></div>
    <div class="opts" role="radiogroup" aria-labelledby="h-pay">
      ${radioCard('pm', 'card', icon('card', 22, 'style="color:#0049E2"'), 'Card', 'Visa, Mastercard and other cards')}
      ${ch.afterpay ? radioCard('pm', 'ap', icon('instalments', 22, 'style="color:#0A1A44"'), 'Afterpay', 'Pay in 4 instalments') : ''}
    </div>${errLine('pm')}
    ${f.pm === 'ap' ? ap : card}
    <div class="co-secure">${icon('lock', 16)} Card details are handled securely by our payment provider. We never see or store your card number.</div>
  </section>`;
}

function payButton(c, tot, { bar: inBar = false } = {}) {
  const paying = c.status === 'payment-pending';
  const ap = f.pm === 'ap';
  if (paying) {
    const text = c.payment && c.payment.method === 'afterpay' ? 'Taking you to Afterpay…' : 'Confirming your payment…';
    return `<button type="button" class="btn btn-primary btn-pay${inBar ? '' : ' btn-block'}" disabled aria-disabled="true"><span class="spin" aria-hidden="true"></span>${text}</button>`;
  }
  const ok = specConfirmed(getState(), c.key);
  if (agree && ok) return `<button type="button" class="btn btn-primary btn-pay${inBar ? '' : ' btn-block'}" data-action="pay">${icon('lock', 16)}${ap ? 'Continue to Afterpay' : 'Pay ' + money(tot.total)}</button>`;
  return `<span class="btn btn-dis btn-pay${inBar ? '' : ' btn-block'}" aria-disabled="true">${agree ? 'Check the tyres above to ' + (ap ? 'continue' : 'pay') : 'Tick the box to ' + (ap ? 'continue' : 'pay')}</span>`;
}

function secReview(s, c, tot) {
  const ok = specConfirmed(s, c.key);
  const paying = c.status === 'payment-pending';
  return `<section class="card pad co-sec" aria-labelledby="h-rev">
    <div class="co-sh"><h2 class="d" id="h-rev"><span class="sn" aria-hidden="true">4</span>Review and pay</h2></div>
    ${ok ? `<div class="okline">${ICO.ok}<span>You confirmed these tyres meet your vehicle's specifications. <a href="${backHref(s, c)}" style="font-weight:600">Change tyres</a></span></div>`
      : `<div class="warnbox co-check">${ICO.warn}<span><strong>Check before you order.</strong> Confirm these tyres meet your vehicle's specifications before you pay.</span><button type="button" class="btn btn-primary btn-sm" data-action="spec">Check the tyres</button></div>`}
    ${tickRow('f-agree', agree, `I agree to the <a href="${url('site/info/terms.html')}">terms and conditions</a> and understand that <strong>fault-free used tyres cannot be returned</strong>.`)}
    ${payMsg ? `<div class="co-msg ${payMsg.tone}" role="alert">${payMsg.tone === 'error' ? ICO.err : ICO.note}<span>${esc(payMsg.text)}</span></div>` : ''}
    ${payButton(c, tot)}
    ${paying && c.payment && c.payment.outcome === '3ds' ? `<div class="tip" role="status">${ICO.note}<span>Your bank is checking this payment (3-D Secure). This can take a few seconds. Keep this page open.</span></div>` : ''}
    <div class="co-foot">Your tyres stay held until the timer runs out. You are charged only when you place the order.</div>
  </section>`;
}

// ---------- Render ----------
function sigOf(s) {
  const c = cartOf(s, key());
  return [s.persons.site, s.settings.privateDelivery, s.settings.afterpay, s.settings.gstRate,
    c ? [c.serials.join(), c.status, c.holdUntil, c.failures || 0, c.spec ? c.spec.serials.join() : ''].join('|') : 'none'].join('#');
}

function renderEmpty() {
  const msg = session.get(MSG_KEY, null);
  bar.hidden = true;
  document.body.classList.remove('has-cobar');
  patch(root, `<h1 class="d co-h1">Checkout</h1>
    ${msg ? `<div class="warnbox" role="alert" style="margin-top:14px">${ICO.warn}<span>${esc(msg)}</span></div>` : ''}
    <div class="card empty" style="margin-top:20px"><p>Your cart is empty. Search by tyre size or brand to find tyres.</p><a class="btn btn-primary" href="${url('site/index.html#shop')}">Shop tyres</a></div>`);
}

function render() {
  if (leaving) return;
  const s = getState();
  sig = sigOf(s);
  const c = cartOf(s, key());
  if (c && c.status === 'expired') { rehold(); return; }
  if (!c || !c.serials.length) { renderEmpty(); return; }
  session.set(MSG_KEY, null);
  const ch = deliveryChoices(s);
  if (payMsg && payMsg.fields && !Object.keys(errors).length) payMsg = null;
  if (!ch.address && f.dl === 'addr') f.dl = 'shop';
  if (!ch.afterpay && f.pm === 'ap') f.pm = 'card';
  const list = fittingShops(s, { area: f.areaUsed, ready: cartReadyFrom(s, key(), now()) }) || fittingShops(s, { ready: cartReadyFrom(s, key(), now()) });
  if (!list.some((x) => x.shop.id === f.shopId)) f.shopId = list.length ? list[0].shop.id : null;
  const tot = totals(cartNet(s, key()), s.settings.gstRate);
  const n = c.serials.length;
  const p = person();
  const held = c.status === 'held';
  patch(root, `
    <a class="back-link" href="${backHref(s, c)}">${icon('back', 16)}Back to your tyres</a>
    <div class="co-head"><h1 class="d co-h1">Checkout</h1>
      <div class="hold" role="timer">${ICO.clock}${held ? holdMarkup(c.holdUntil, `Your ${plural(n, 'tyre')} ${n === 1 ? 'is' : 'are'} held for you for`) : '<span>Confirming your payment…</span>'}</div></div>
    ${notice ? `<div class="${notice.tone === 'ok' ? 'tip' : 'warnbox'} co-notice" role="${notice.tone === 'ok' ? 'status' : 'alert'}">${notice.tone === 'ok' ? ICO.note : ICO.warn}<span>${esc(notice.text)}</span></div>` : ''}
    <button type="button" class="co-sumbar" data-action="sum" aria-expanded="${sumOpen}" aria-controls="co-sum"><span>${sumOpen ? 'Hide' : 'Show'} order summary</span><span>·</span><strong>${money(tot.total)}</strong>${icon(sumOpen ? 'back' : 'next', 16, 'style="transform:rotate(90deg)"')}</button>
    <div class="co-cols">
      <form class="co-main" novalidate aria-label="Checkout">
        ${secDetails(p)}
        ${secDelivery(s, ch, list)}
        ${secPayment(ch)}
        ${secReview(s, c, tot)}
      </form>
      ${summary(s, c, tot)}
    </div>`);
  const showBar = agree && held && specConfirmed(s, key());
  bar.hidden = !showBar;
  document.body.classList.toggle('has-cobar', showBar);
  if (showBar) patch(bar, `<div class="co-bar-in"><span class="tpb-t"><span class="d">${money(tot.total)}</span><span class="tpb-n">Total incl. GST · ${plural(n, 'tyre')}</span></span>${payButton(c, tot, { bar: true })}</div>`);
  if (held && !specConfirmed(s, key()) && !specAsked) { specAsked = true; askSpec(); }
}

// ---------- Actions ----------
function askSpec() {
  const s = getState();
  const c = cartOf(s, key());
  if (!c) return;
  checkBeforeOrder({ facts: checkFacts(s, c), back: 'Back to cart', backHref: url('site/cart.html'), onContinue: () => render() });
}

function rehold() {
  const rep = write((s) => {
    const r = reHoldReplacing(s, key(), now());
    return { result: r, audit: { portal: 'site', where: 'Checkout', what: 'Hold ran out at checkout; held the same tyres again' + (r.length ? `; replaced ${r.map((x) => x.gone.serial).join(', ')}` : '') } };
  });
  const s = getState();
  const c = cartOf(s, key());
  if (!rep.length) notice = { tone: 'ok', text: `Your hold ran out, so we held the same tyres for you again for ${s.settings.holdMinutes} minutes.` };
  else {
    const text = rep.map((r) => replacementText(s, r, 'while your hold had run out')).join(' ');
    notice = { tone: 'warn', text: c ? `${text} Your new total is ${money(totals(cartNet(s, key()), s.settings.gstRate).total)} incl. GST. Check the tyres before you pay.` : text };
    if (!c) session.set(MSG_KEY, text);
  }
  render();
}

function focusFirstError() {
  const k = Object.keys(errors)[0];
  if (!k) return;
  const el = document.getElementById('f-' + k) || root.querySelector(`[data-f="${k}"]:not([disabled])`) || root.querySelector('[data-f="shopId"]');
  if (el) { el.focus(); el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
}

function updateFieldError(k) {
  const e = validateCheckout(getState(), f, now())[k];
  if (e) errors[k] = e; else delete errors[k];
  const span = document.getElementById('e-' + k);
  const inp = document.getElementById('f-' + k);
  if (span) { span.textContent = e || ''; span.hidden = !e; }
  if (inp) { if (e) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid'); }
  if (payMsg && payMsg.fields && !Object.keys(errors).length) { payMsg = null; const m = root.querySelector('.co-msg'); if (m) m.remove(); }
}

function pay() {
  const s = getState();
  errors = validateCheckout(s, f, now());
  const count = Object.keys(errors).length;
  if (count) {
    payMsg = { tone: 'error', fields: true, text: `Some details are missing or need fixing (${count}). Check the fields marked above.` };
    render();
    focusFirstError();
    return;
  }
  if (!specConfirmed(s, key())) { askSpec(); return; }
  const p = person();
  const details = orderDetails(s, f, p ? p.id : null);
  payMsg = null;
  const started = write((st) => {
    const r = beginPayment(st, key(), details, now());
    return r ? { result: r, audit: { portal: 'site', where: 'Checkout', what: `Pay pressed: ${plural(cartOf(st, key()).serials.length, 'tyre')} moved to Payment pending (${details.payment.method === 'card' ? 'card' : 'Afterpay'})` } } : { result: null };
  });
  saveForm();
  if (!started) { payMsg = { tone: 'error', text: 'Your hold has run out. Check your tyres, then press Pay again.' }; render(); return; }
  render();
  scheduleSettle();
}

function scheduleSettle() {
  clearTimeout(settleTimer);
  const c = cartOf(getState(), key());
  if (!c || c.status !== 'payment-pending' || !c.payment) return;
  settleTimer = setTimeout(settle, Math.max(0, c.payment.readyAt - now()) + 30);
}

function settle() {
  const r = write((s) => {
    const out = settlePayment(s, key(), now());
    if (!out) return { result: null };
    const max = s.settings.failedPaymentsBeforeRelease;
    if (out.status === 'paid') return { result: out, messages: out.messages, audit: { portal: 'site', where: 'Checkout', what: `Order ${out.order.id} placed and paid (${out.order.payment.method === 'card' ? 'card ending ' + out.order.payment.last4 : 'Afterpay'}); confirmation emailed` } };
    if (out.status === 'declined') return { result: out, audit: { portal: 'site', where: 'Checkout', what: out.released ? `Payment declined ${out.failures} times; tyres released` : `Payment declined (${out.failures} of ${max}); tyres held again` } };
    return { result: out, audit: { portal: 'site', where: 'Checkout', what: 'Payment cancelled at Afterpay; tyres held again' } };
  });
  if (!r) { scheduleSettle(); return; }
  if (r.status === 'paid') { leaving = true; location.href = url('site/order-confirmed.html?id=' + encodeURIComponent(r.order.id)); return; }
  const who = r.method === 'afterpay' ? 'Afterpay declined this payment.' : 'Your card was declined.';
  if (r.status === 'declined' && r.released) {
    session.set(MSG_KEY, `Your payment was declined ${r.failures} times, so we released your tyres and they are back on sale. Search again to choose tyres.`);
  } else if (r.status === 'declined') {
    payMsg = { tone: 'error', text: `${who} Check the details or use another card. Your tyres are still held. You can try ${r.left === 1 ? 'once more' : r.left + ' more times'}.` };
  } else {
    payMsg = { tone: 'info', text: r.method === 'afterpay' ? 'You cancelled the payment at Afterpay. Your tyres are still held, so you can try again or pay by card.' : 'The payment was cancelled. Your tyres are still held, so you can try again.' };
  }
  render();
}

function findShops() {
  const s = getState();
  const list = fittingShops(s, { area: f.area });
  if (!list) shopMsg = `We could not find "${f.area}". Try a suburb name or a 4-digit postcode.`;
  else { shopMsg = ''; f.areaUsed = f.area; if (!list.some((x) => x.shop.id === f.shopId)) f.shopId = list.length ? list[0].shop.id : null; }
  saveForm();
  render();
}

function fillSample() {
  const sam = getState().customers.find((c) => c.id === 'sam');
  const a = sam.addresses[0];
  Object.assign(f, { first: sam.first, last: sam.last, email: sam.email, mobile: sam.mobile, street: a.street, unit: a.unit, suburb: a.suburb, city: a.city, postcode: a.postcode, find: addressLine(a), bstreet: a.street, bsuburb: a.suburb, bcity: a.city, bpostcode: a.postcode });
  if (!cardNameTouched) f.cardName = sam.first + ' ' + sam.last;
  errors = {};
  payMsg = null;
  saveForm();
  render();
}

// Address finder: a simulated list of sample addresses (there is no address service in the prototype).
let combo = { items: [], idx: -1 };
function comboUpdate() {
  const list = document.getElementById('find-list');
  const inp = document.getElementById('f-find');
  if (!list || !inp) return;
  const t = f.find.trim().toLowerCase().replace(/,/g, '');
  combo = { items: t.length < 2 ? [] : SAMPLE_ADDRESSES.filter((a) => addressLine(a).toLowerCase().replace(/,/g, '').includes(t)).slice(0, 5), idx: -1 };
  list.innerHTML = combo.items.length ? combo.items.map((a, i) => `<li role="option" id="find-${i}" data-pick="${i}" aria-selected="false">${esc(addressLine(a))}</li>`).join('')
    : `<li class="combo-none" role="option" aria-disabled="true" aria-selected="false">No match. Type your address in the fields below.</li>`;
  const open = t.length >= 2;
  list.hidden = !open;
  inp.setAttribute('aria-expanded', String(open));
  inp.removeAttribute('aria-activedescendant');
}
function comboClose() {
  const list = document.getElementById('find-list');
  const inp = document.getElementById('f-find');
  if (list) list.hidden = true;
  if (inp) { inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); }
}
function comboPick(i) {
  const a = combo.items[i];
  if (!a) return;
  Object.assign(f, { street: a.street, suburb: a.suburb, city: a.city, postcode: a.postcode, find: addressLine(a) });
  ['street', 'suburb', 'city', 'postcode'].forEach((k) => delete errors[k]);
  saveForm();
  render();
}

// ---------- Events ----------
const TEXT_TYPES = ['text', 'email', 'tel', 'password'];
root.addEventListener('input', (e) => {
  const el = e.target;
  const k = el.dataset.f;
  if (!k || !TEXT_TYPES.includes(el.type)) return;
  f[k] = el.value;
  if (k === 'cardName') cardNameTouched = true;
  if ((k === 'first' || k === 'last') && !cardNameTouched) { f.cardName = [f.first, f.last].filter(Boolean).join(' '); const cn = document.getElementById('f-cardName'); if (cn) cn.value = f.cardName; }
  if (k === 'find') comboUpdate();
  if (errors[k]) updateFieldError(k);
  const to = document.getElementById('co-to');
  if (to) to.innerHTML = toBlock(getState());
  saveForm();
});
root.addEventListener('focusout', (e) => {
  const el = e.target;
  const k = el.dataset.f;
  if (k === 'find') comboClose();
  if (!k || !TEXT_TYPES.includes(el.type) || k === 'find' || k === 'area') return;
  if (String(f[k]).trim() || errors[k]) updateFieldError(k);
});
root.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'f-agree') { agree = el.checked; payMsg = payMsg && payMsg.tone === 'info' ? null : payMsg; render(); return; }
  const recheck = () => { if (Object.keys(errors).length) errors = validateCheckout(getState(), f, now()); };
  if (el.id === 'f-same') { f.same = el.checked; recheck(); saveForm(); render(); return; }
  const k = el.dataset.f;
  if (el.type === 'radio' && k) { f[k] = el.value; recheck(); saveForm(); render(); }
});
root.addEventListener('keydown', (e) => {
  const el = e.target;
  if (el.id === 'f-area' && e.key === 'Enter') { e.preventDefault(); findShops(); return; }
  if (el.id !== 'f-find') return;
  const list = document.getElementById('find-list');
  if (e.key === 'Escape') { comboClose(); return; }
  if (!combo.items.length || !list || list.hidden) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    combo.idx = (combo.idx + (e.key === 'ArrowDown' ? 1 : -1) + combo.items.length) % combo.items.length;
    list.querySelectorAll('[data-pick]').forEach((li, i) => { li.classList.toggle('act', i === combo.idx); li.setAttribute('aria-selected', String(i === combo.idx)); });
    el.setAttribute('aria-activedescendant', 'find-' + combo.idx);
  } else if (e.key === 'Enter' && combo.idx >= 0) { e.preventDefault(); comboPick(combo.idx); }
});
root.addEventListener('mousedown', (e) => { const li = e.target.closest('[data-pick]'); if (li) { e.preventDefault(); comboPick(+li.dataset.pick); } });
root.addEventListener('submit', (e) => e.preventDefault());
const actions = {
  pay, findShops,
  fill: fillSample,
  spec: askSpec,
  sum: () => { sumOpen = !sumOpen; render(); },
  map: () => { mapOpen = !mapOpen; render(); }
};
const onClick = (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.getAttribute('aria-disabled') === 'true' || el.disabled) return;
  const fn = actions[el.dataset.action];
  if (fn) fn();
};
root.addEventListener('click', onClick);
bar.addEventListener('click', onClick);

render();
scheduleSettle();
startHoldTimers();
subscribe(() => { if (sigOf(getState()) !== sig) render(); });
