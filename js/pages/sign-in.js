// Sign in or create an account (C0). The prototype has no real passwords: Sign in finds the sample customer by
// email and accepts any password, and the demo row signs in as any sample customer in one click. Signing in
// brings the guest's cart along (logic/accounts.js). ?next=checkout returns to checkout; otherwise My orders.
import { boot } from '../boot.js';
import { getState, write, now } from '../store.js';
import { customerByEmail, accountErrors, createAccount, signIn, signOut, MIN_PASSWORD } from '../logic/accounts.js';
import { esc, patch } from '../ui/dom.js';
import { url } from '../paths.js';
import { icon } from '../ui/icons.js';

boot();
const root = document.getElementById('page-root');
const NEXT = { checkout: 'site/checkout.html', orders: 'site/account/orders.html', cart: 'site/cart.html' };
const nextParam = new URLSearchParams(location.search).get('next');
const next = url(NEXT[nextParam] || NEXT.orders);
let inErr = {};
let upErr = {};
let forgot = false;
const vals = { email: 'sam.taylor@example.co.nz', password: 'demo-password', first: '', last: '', email2: '', password2: '' };

function fld(id, key, label, errs, o = {}) {
  const e = errs[key];
  return `<div class="fld"${o.flex ? ` style="flex:${o.flex}"` : ''}><label for="${id}">${esc(label)} <span class="req" aria-hidden="true">*</span></label>
    <input class="in" id="${id}" type="${o.type || 'text'}" value="${esc(vals[id.slice(2)] || '')}"${o.auto ? ` autocomplete="${o.auto}"` : ''} aria-required="true" aria-describedby="${o.hint ? 'h-' + id + ' ' : ''}e-${id}"${e ? ' aria-invalid="true"' : ''}>
    ${o.hint ? `<span class="hint" id="h-${id}">${esc(o.hint)}</span>` : ''}
    <span class="err" id="e-${id}"${e ? '' : ' hidden'}>${e ? esc(e) : ''}</span></div>`;
}

function render() {
  const s = getState();
  const me = s.customers.find((c) => c.id === s.persons.site);
  patch(root, `<div class="si-wrap">
    <h1 class="d acc-h1">Your account</h1>
    <p class="acc-sub">Sign in to track your orders, or create an account. Guests can check out without one.</p>
    ${me ? `<div class="tip si-me" role="status">${icon('account', 18)}<span>You are signed in as <strong>${esc(me.first + ' ' + me.last)}</strong>.</span>
      <a class="btn btn-primary btn-sm" href="${url('site/account/orders.html')}">My orders</a><button type="button" class="btn btn-ghost btn-sm" data-action="signout">Sign out</button></div>` : ''}
    <div class="si-cols">
      <form class="card pad si-card" id="f-in" novalidate aria-labelledby="h-in">
        <h2 class="d" id="h-in">Sign in</h2>
        ${fld('i-email', 'email', 'Email', inErr, { type: 'email', auto: 'email' })}
        ${fld('i-password', 'password', 'Password', inErr, { type: 'password', auto: 'current-password' })}
        <button type="button" class="linkbtn si-forgot" data-action="forgot" aria-expanded="${forgot}">Forgot your password?</button>
        ${forgot ? '<div class="tip" role="status">This prototype does not check passwords: sign in with any password.</div>' : ''}
        <button type="submit" class="btn btn-primary btn-block">Sign in</button>
        <div class="si-demo" data-demo-only><div class="lbl">Demo: sign in as</div>
          <div class="si-people">${s.customers.slice(0, 5).map((c) => `<button type="button" class="demo-chip" data-action="as" data-arg="${esc(c.id)}">${esc(c.first + ' ' + c.last)}</button>`).join('')}</div></div>
      </form>
      <form class="card pad si-card" id="f-up" novalidate aria-labelledby="h-up">
        <h2 class="d" id="h-up">Create an account</h2>
        <div class="frow">${fld('i-first', 'first', 'First name', upErr, { flex: '1 1 160px', auto: 'given-name' })}${fld('i-last', 'last', 'Last name', upErr, { flex: '1 1 160px', auto: 'family-name' })}</div>
        ${fld('i-email2', 'email', 'Email', upErr, { type: 'email', auto: 'email' })}
        ${fld('i-password2', 'password', 'Password', upErr, { type: 'password', auto: 'new-password', hint: `At least ${MIN_PASSWORD} characters` })}
        <div class="si-note">With an account you can track orders and download tax invoices. You can also check out as a guest.</div>
        <button type="submit" class="btn btn-navy btn-block">Create account</button>
      </form>
    </div>
    <div class="card pad si-trade"><span class="si-tico">${icon('wrench', 22, 'style="color:#0049E2"')}</span>
      <div class="si-tt"><div class="d">Tyre shop or distributor?</div><div>Apply for a trade account for wholesale pricing and Deals.</div></div>
      <a class="btn btn-light" href="${url('trade/apply.html')}">Apply for a trade account</a></div>
  </div>`);
}

function done(id, where) {
  write((s) => {
    const r = signIn(s, id, now());
    const c = s.customers.find((x) => x.id === id);
    return { audit: { portal: 'site', who: `${c.first} ${c.last}`, where, what: 'Signed in' + (r.moved ? `; guest cart (${r.moved} ${r.moved === 1 ? 'tyre' : 'tyres'}) kept` : '') } };
  });
  location.href = next;
}

root.addEventListener('input', (e) => { if (e.target.id && e.target.id.startsWith('i-')) vals[e.target.id.slice(2)] = e.target.value; });
root.addEventListener('submit', (e) => {
  e.preventDefault();
  const s = getState();
  if (e.target.id === 'f-in') {
    inErr = {};
    if (!vals.email.trim()) inErr.email = 'Enter your email address.';
    else if (!customerByEmail(s, vals.email)) inErr.email = 'We could not find an account with this email. Check it, or create an account.';
    if (!vals.password) inErr.password = 'Enter your password.';
    if (Object.keys(inErr).length) { render(); document.getElementById(inErr.email ? 'i-email' : 'i-password').focus(); return; }
    done(customerByEmail(s, vals.email).id, 'Sign in');
  }
  if (e.target.id === 'f-up') {
    upErr = accountErrors(s, { first: vals.first, last: vals.last, email: vals.email2, password: vals.password2 });
    if (Object.keys(upErr).length) { render(); const k = ['first', 'last', 'email', 'password'].find((x) => upErr[x]); document.getElementById({ first: 'i-first', last: 'i-last', email: 'i-email2', password: 'i-password2' }[k]).focus(); return; }
    let id = null;
    write((st) => { const c = createAccount(st, { first: vals.first, last: vals.last, email: vals.email2 }); id = c.id; return { audit: { portal: 'site', who: `${c.first} ${c.last}`, where: 'Create an account', what: 'Account created' } }; });
    done(id, 'Create an account');
  }
});
root.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  if (b.dataset.action === 'forgot') { forgot = !forgot; render(); }
  if (b.dataset.action === 'as') done(b.dataset.arg, 'Sign in (demo)');
  if (b.dataset.action === 'signout') { write((s) => { const c = s.customers.find((x) => x.id === s.persons.site); signOut(s); return { audit: { portal: 'site', who: c ? `${c.first} ${c.last}` : 'Guest', where: 'Your account', what: 'Signed out' } }; }); location.reload(); }
});

render();
