// T1 Trade application: a public page with the customer header. Submitting puts the application on A6 (Trade
// accounts) as Pending and emails the applicant; T2 then shows that email and the approval email.
// The form starts with the board's sample details, except the password, so a demo can submit after typing one.
import { boot } from '../boot.js';
import { getState, write, now } from '../store.js';
import { APPLY_ROLES, applicationErrors, submitApplication } from '../logic/trade.js';
import { esc, patch, session, syncFieldError } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';

boot();
const root = document.getElementById('page-root');
const KEY = 't1-form';
const SAMPLE = { business: 'Mt Roskill Tyres Ltd', trading: 'Mt Roskill Tyres', nzbn: '9429 0000 00000', gst: '00-000-000', street: '5 Example Street, Mt Roskill, Auckland 1041', website: '', name: 'Alex Morgan', role: 'Owner', phone: '09 000 0000', email: 'alex@example.co.nz', password: '', roles: ['Buyer', 'Installer'], docs: '', terms: true };
const f = Object.assign({}, SAMPLE, session.get(KEY, {}), { password: '' });
let errs = {};
let tried = false;

const star = '<span class="req" aria-hidden="true">*</span>';
function field(k, label, { req = false, hint = '', type = 'text', auto = '', flex = '1 1 240px', mode = '' } = {}) {
  const e = errs[k];
  const desc = [hint ? `h-${k}` : '', e ? `e-${k}` : ''].filter(Boolean).join(' ');
  return `<div class="fld" style="flex:${flex}"><label for="f-${k}">${esc(label)} ${req ? star : ''}</label>
    <input class="in" id="f-${k}" name="${k}" type="${type}" value="${esc(f[k])}"${auto ? ` autocomplete="${auto}"` : ''}${mode ? ` inputmode="${mode}"` : ''}${req ? ' aria-required="true"' : ''}${e ? ' aria-invalid="true"' : ''}${desc ? ` aria-describedby="${desc}"` : ''}>
    ${hint ? `<span class="hint" id="h-${k}">${esc(hint)}</span>` : ''}${e ? `<span class="err" id="e-${k}">${esc(e)}</span>` : ''}</div>`;
}

function render() {
  const roleBoxes = APPLY_ROLES.map(([k, t, s]) => `<label class="rolebox${f.roles.includes(k) ? ' on' : ''}"><input type="checkbox" name="role" value="${k}"${f.roles.includes(k) ? ' checked' : ''}><span class="t">${esc(t)}<span class="s" style="display:block">${esc(s)}</span></span></label>`).join('');
  const n = Object.keys(errs).length;
  patch(root, `<h1 class="d tr-h1" style="font-size:44px">Apply for a trade account</h1>
    <div class="tr-lead" style="margin-top:6px">For tyre shops, retailers, distributors and businesses with used tyres to sell through Tyrewow.</div>
    <div class="tr-cols" style="margin-top:22px">
      <form class="tr-main" id="t1" novalidate>
        ${tried && n ? `<div class="paymsg error" role="alert" tabindex="-1" id="t1-sum">${icon('warn', 18)}<span>Some details are missing or need fixing (${n}). Check the fields marked below.</span></div>` : ''}
        <section class="card pad tr-card" aria-labelledby="h-biz"><h2 class="d" id="h-biz">Your business</h2>
          <div class="frow">${field('business', 'Business name', { req: true, auto: 'organization', flex: '1 1 280px' })}${field('trading', 'Trading name', { flex: '1 1 240px' })}</div>
          <div class="frow">${field('nzbn', 'NZBN', { req: true, hint: '13 digits', mode: 'numeric', flex: '1 1 200px' })}${field('gst', 'GST number', { req: true, flex: '1 1 200px' })}</div>
          <div class="frow">${field('street', 'Street address', { req: true, auto: 'street-address', flex: '1 1 320px' })}${field('website', 'Website', { type: 'url', auto: 'url', flex: '1 1 200px' })}</div>
        </section>
        <section class="card pad tr-card" aria-labelledby="h-con"><h2 class="d" id="h-con">Main contact</h2>
          <div class="frow">${field('name', 'Full name', { req: true, auto: 'name', flex: '1 1 220px' })}${field('role', 'Role', { auto: 'organization-title', flex: '1 1 160px' })}${field('phone', 'Phone', { req: true, type: 'tel', auto: 'tel', flex: '1 1 180px' })}</div>
          <div class="frow">${field('email', 'Email', { req: true, type: 'email', auto: 'email', flex: '1 1 300px' })}${field('password', 'Password', { req: true, type: 'password', auto: 'new-password', hint: 'For signing in once approved', flex: '1 1 220px' })}</div>
        </section>
        <fieldset class="card pad tr-card" style="gap:12px;margin:0" aria-describedby="${errs.roles ? 'e-roles' : ''}"><legend class="sr-only">How will you work with us?</legend>
          <h2 class="d" aria-hidden="true">How will you work with us?</h2>
          <div class="tr-sub">Tick everything that applies. You can change this later.</div>
          ${roleBoxes}${errs.roles ? `<span class="err" id="e-roles" style="font-size:12.5px;font-weight:600;color:var(--red)">${esc(errs.roles)}</span>` : ''}
        </fieldset>
        <section class="card pad tr-card" style="gap:14px" aria-labelledby="h-docs"><h2 class="d" id="h-docs">Documents and terms</h2>
          <label class="dropz">${icon('upload', 22, 'style="color:var(--blue)"')}<span>${f.docs ? `Added: <strong>${esc(f.docs)}</strong>. Choose another file to replace it.` : 'Add proof of trade, for example an NZBN extract (optional)'}</span><input type="file" id="f-docs" aria-label="Add proof of trade, for example an NZBN extract (optional)"></label>
          <label class="agree"><input type="checkbox" id="f-terms"${f.terms ? ' checked' : ''}${errs.terms ? ' aria-invalid="true" aria-describedby="e-terms"' : ''}><span>I agree to the trade terms and conditions.</span></label>
          ${errs.terms ? `<span class="err" id="e-terms" style="font-size:12.5px;font-weight:600;color:var(--red)">${esc(errs.terms)}</span>` : ''}
          <button type="submit" class="btn btn-primary" style="align-self:flex-start;min-height:52px;font-size:17px">${icon('arrow', 18)}Submit application</button>
        </section>
      </form>
      <aside class="tr-side">
        <div class="card pad benefits"><div class="d">With a trade account</div>
          <ul>${['Wholesale prices on certified used tyres', "Deals: today's offers, clearance and specials", 'Order online, pay by card, no limit on tyres per order', 'Fit for customers as an installer partner', 'Provider portal: your tyres with us, what sold, and monthly payouts'].map((x) => `<li>${icon('check', 18)}${esc(x)}</li>`).join('')}</ul></div>
        <section class="card pad next" aria-labelledby="h-next"><h2 class="d" id="h-next">What happens next</h2>
          <div class="tl" style="margin-top:14px">
            <div class="it now"><span class="dt"></span><div style="font-weight:700;font-size:15px">You apply</div><div class="mini" style="font-size:13px">Takes about five minutes.</div></div>
            <div class="it"><span class="dt"></span><div style="font-weight:700;font-size:15px">We review your application</div><div class="mini" style="font-size:13px">Usually within [1 to 2 working days].</div></div>
            <div class="it" style="padding-bottom:0"><span class="dt"></span><div style="font-weight:700;font-size:15px">You are approved</div><div class="mini" style="font-size:13px">We email you. Sign in to see trade prices.</div></div>
          </div></section>
      </aside>
    </div>`);
}

function read() {
  const form = document.getElementById('t1');
  ['business', 'trading', 'nzbn', 'gst', 'street', 'website', 'name', 'role', 'phone', 'email', 'password'].forEach((k) => { f[k] = form.elements[k].value; });
  f.roles = Array.from(form.querySelectorAll('input[name=role]:checked')).map((i) => i.value);
  f.terms = document.getElementById('f-terms').checked;
  session.set(KEY, Object.assign({}, f, { password: '' }));
}
root.addEventListener('change', (e) => {
  if (e.target.id === 'f-docs') { const file = e.target.files && e.target.files[0]; f.docs = file ? file.name : ''; read(); render(); return; }
  if (e.target.name === 'role' || e.target.id === 'f-terms') { read(); if (tried) errs = applicationErrors(getState(), f); render(); const el = e.target.name === 'role' ? root.querySelector(`input[name=role][value="${e.target.value}"]`) : document.getElementById('f-terms'); if (el) el.focus(); }
});
root.addEventListener('focusout', (e) => {
  if (!tried || !e.target.name || e.target.name === 'role') return;
  read(); errs = applicationErrors(getState(), f);
  syncFieldError(e.target.name, errs[e.target.name]);
  const sum = document.getElementById('t1-sum');
  const n = Object.keys(errs).length;
  if (sum) { if (n) sum.querySelector('span').textContent = `Some details are missing or need fixing (${n}). Check the fields marked below.`; else sum.remove(); }
});
root.addEventListener('submit', (e) => {
  e.preventDefault();
  read();
  tried = true;
  errs = applicationErrors(getState(), f);
  if (Object.keys(errs).length) { render(); const first = root.querySelector('[aria-invalid="true"]') || document.getElementById('t1-sum'); if (first) first.focus(); return; }
  const res = write((st) => { const out = submitApplication(st, f, now()); return out ? { result: out, audit: { portal: 'site', who: f.name, where: 'Trade application', what: `Applied for a trade account: ${f.business} (${f.roles.join(', ')})` }, messages: out.messages } : {}; });
  if (!res) return;
  session.set(KEY, null);
  location.href = url('trade/application-received.html?id=' + encodeURIComponent(res.application.id));
});

render();
