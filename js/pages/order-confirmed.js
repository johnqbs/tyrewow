// Order confirmed (C6): the order number and where the confirmation went, what happens next with the Ready from
// date, each tyre, and "Create an account" for guests (it joins the order to the new account and signs in).
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { orderById, confirmationSteps } from '../logic/orders.js';
import { accountErrors, createAccount, claimGuestOrder, signIn, customerByEmail } from '../logic/accounts.js';
import { esc, patch, session } from '../ui/dom.js';
import { url, asset } from '../paths.js';
import { money } from '../ui/format.js';
import { icon } from '../ui/icons.js';
import { brandLogo, madeYear } from '../ui/tyre-art.js';
import { TICK, QSEAL } from '../ui/account.js';

boot();
const root = document.getElementById('page-root');
const id = new URLSearchParams(location.search).get('id');
let pwError = '';
// After "Create account" the page reloads (so the header shows the new account) and then says so.
const created = !!id && session.get('tw-account-created') === id;

function tyreRow(s, o, l) {
  const t = s.tyres.find((x) => x.serial === l.serial);
  const m = s.catalogue.find((x) => x.id === t.modelId);
  return `<div class="oc-tyre">
    <div class="oc-img"><img src="${asset('tyre-representative.jpg')}" alt="Representative image of the tyre model" width="56" height="56" loading="lazy"></div>
    <div class="oc-info">
      <div class="row" style="gap:10px">${brandLogo(m.brand, 30)}<span class="row" style="gap:10px">${m.isNew ? '<span class="new-b">New tyre</span>' : '<span class="used-b">Used tyre</span>'}${QSEAL}</span></div>
      <div class="oc-size">${esc(m.size)} <span>${esc(m.brand)} ${esc(m.model)}</span></div>
      <div class="oc-meta"><span>${esc(m.pattern)}</span><span>Tread depth <strong>${t.tread == null ? 'New' : t.tread.toFixed(1) + ' mm'}</strong></span><span>Made ${esc(madeYear(t.year))}</span></div>
    </div>
    <div class="oc-price">${money(l.price)} <span>+ GST</span></div>
  </div>`;
}

function accountCard(s, o) {
  const p = s.customers.find((c) => c.id === s.persons.site);
  if (created) return `<div class="card pad oc-acc"><h2 class="d">Account created</h2><p class="muted" style="margin:0">You are signed in as ${esc(p ? p.first + ' ' + p.last : '')}. This order is in My orders.</p><a class="btn btn-navy" href="${url('site/account/orders.html?id=' + encodeURIComponent(o.id))}">Go to my orders</a></div>`;
  if (o.customerId || p) return '';
  return `<form class="card pad oc-acc" id="acc-form" novalidate>
    <h2 class="d">Create an account</h2>
    <div class="fld"><label for="pw">Choose a password</label>
      <input class="in" id="pw" type="password" autocomplete="new-password" placeholder="At least 10 characters" aria-describedby="e-pw"${pwError ? ' aria-invalid="true"' : ''}>
      <span class="err" id="e-pw"${pwError ? '' : ' hidden'}>${pwError}</span></div>
    <button type="submit" class="btn btn-navy">Create account</button>
    <div class="oc-note">Optional. Track this order and download your tax invoice.</div>
  </form>`;
}

function render() {
  const s = getState();
  const o = id && orderById(s, id);
  if (!o || o.kind !== 'retail') {
    patch(root, `<h1 class="d acc-h1">Order not found</h1><div class="card pad acc-prompt"><p>We could not find ${id ? 'order ' + esc(id) : 'that order'}. Check the link in your confirmation email.</p><a class="btn btn-primary" href="${url('site/index.html#shop')}">Continue shopping</a></div>`);
    return;
  }
  const cust = s.customers.find((c) => c.id === o.customerId);
  const email = (o.contact && o.contact.email) || (cust && cust.email) || '';
  const steps = confirmationSteps(s, o);
  patch(root, `
    <div class="oc-top">
      <span class="oc-ok">${TICK(40, '#0F5A22')}</span>
      <h1 class="d">Order confirmed</h1>
      <p>Order <strong>${esc(o.id)}</strong>. A confirmation has been emailed to ${esc(email)}.</p>
    </div>
    <div class="oc-acts">
      <a class="btn btn-primary" href="${url('site/account/orders.html?id=' + encodeURIComponent(o.id))}">${icon('courier', 18)}Track my order</a>
      <a class="btn btn-ghost" href="${url('site/index.html#shop')}">Continue shopping</a>
    </div>
    <div class="oc-cols">
      <section class="card pad oc-next" aria-labelledby="h-next">
        <h2 class="d" id="h-next">What happens next</h2>
        <div class="tl">${steps.map((x) => `<div class="it${x.done ? ' done' : x.now ? ' now' : ''}"><span class="dt">${x.done ? TICK(13, '#FFFFFF') : ''}</span>
          <div class="it-t">${esc(x.label)}</div><div class="it-s">${esc(x.sub)}</div></div>`).join('')}</div>
      </section>
      <div class="oc-side">
        <section class="card pad oc-tyres" aria-label="Your tyres">${o.lines.map((l) => tyreRow(s, o, l)).join('')}</section>
        ${accountCard(s, o)}
      </div>
    </div>`);
}

root.addEventListener('submit', (e) => {
  if (e.target.id !== 'acc-form') return;
  e.preventDefault();
  const s = getState();
  const o = orderById(s, id);
  const password = document.getElementById('pw').value;
  const c = o.contact || {};
  if (customerByEmail(s, c.email)) { pwError = 'An account with this email already exists. Sign in instead to see this order.'; render(); document.getElementById('pw').focus(); return; }
  const errs = accountErrors(s, { first: c.first, last: c.last, email: c.email, password });
  if (errs.password || errs.email) { pwError = errs.password || errs.email; render(); document.getElementById('pw').focus(); return; }
  write((st) => {
    const acc = createAccount(st, c);
    claimGuestOrder(st, o.id, acc.id);
    signIn(st, acc.id, now());
    return { audit: { portal: 'site', who: `${acc.first} ${acc.last}`, where: 'Order confirmed', what: `Account created; order ${o.id} added to it` } };
  });
  session.set('tw-account-created', o.id);
  location.reload();
});

render();
subscribe(render);
