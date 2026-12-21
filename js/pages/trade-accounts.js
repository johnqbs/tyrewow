// A6 Trade accounts and applications: review an application (price tier, roles, provider or installer
// set-up), approve and email, ask for more information or decline; then the active accounts with role filters.
// Approving needs Approve on Trade accounts (Owner, Operations); editing an account needs Edit.
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import * as P from '../logic/partners.js';
import { currentStaff, can } from '../ui/shell-admin.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { dateShort } from '../ui/format.js';
import { openModal } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { switchRow } from '../ui/switch.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
const q = new URLSearchParams(location.search);
const audit = (what) => ({ portal: 'admin', where: 'Trade accounts', what });
const role = () => currentStaff().role;
const ROLE_BADGE = { Buyer: 'b-navy', Installer: 'b-blue', Provider: 'b-amber' };
const DOC_BADGE = { 'Agreement signed': 'b-green', 'Docs added': 'b-green', 'No docs': 'b-amber' };
const PAYOUT_RULES = ['Standard table', 'Agreed per tyre [TBC]'];
const SETTLEMENTS = ['Monthly', 'Fortnightly [TBC]'];
const roleBadges = (roles) => `<span class="roles">${roles.map((r) => `<span class="badge ${ROLE_BADGE[r]}">${esc(r)}</span>`).join('')}</span>`;
let selApp = q.get('application');
let focusAccount = q.get('id') || q.get('account');
let errs = {};

/** The reviewer's choices for one application, kept while they move between applications. */
function draftOf(app) {
  return session.get('a6-d-' + app.id, null) || { tier: P.TIERS[0], roles: app.wants.slice(), site: app.site || '', area: app.area || '', payoutRule: PAYOUT_RULES[0], settlement: SETTLEMENTS[0] };
}
const saveDraft = (app, d) => session.set('a6-d-' + app.id, d);
const fieldErr = (k) => (errs[k] ? `<span class="err" id="e-${k}">${esc(errs[k])}</span>` : '');
const inv = (k) => (errs[k] ? ` aria-invalid="true" aria-describedby="e-${k}"` : '');

function sel(id, label, opts, val) {
  return `<div class="fld"><label for="${id}">${esc(label)}</label><select class="in" id="${id}" data-d="${id}">${opts.map((o) => `<option${o === val ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
}

function panel(s, app, r) {
  const d = draftOf(app);
  const prov = d.roles.includes('Provider');
  const inst = d.roles.includes('Installer');
  const c = app.contact || {};
  const canDecide = can(r, 'trade', 'A');
  const info = P.ROLE_INFO.map(([key, title, sub]) => switchRow(d.roles.includes(key), 'role', key, title, sub)).join('');
  return `<section class="card pad ad" aria-labelledby="h-app">
    <h2 class="d" id="h-app">${esc(app.business)}</h2>
    <div class="who">${[c.name, c.email, c.phone].filter(Boolean).map(esc).join(' · ')}</div>
    ${d.roles.includes('Buyer') ? sel('a6t', 'Price tier', P.TIERS, d.tier) : ''}
    <div class="swlist" role="group" aria-label="Roles">${info}</div>${fieldErr('roles')}
    ${prov ? `<div class="setup"><div class="lbl">Provider set-up</div>
      <div class="fld"><label for="a6s">Site where tyres are kept</label><input class="in" id="a6s" data-d="a6s" type="text" value="${esc(d.site)}"${inv('site')}><span class="hint">Opening hours: Mon to Fri, 8 am to 5 pm. Used to plan collections.</span>${fieldErr('site')}</div>
      <div class="row2"><div class="fld" style="flex:1 1 150px"><label for="a6p">Payout rule</label><select class="in" id="a6p" data-d="a6p">${PAYOUT_RULES.map((o) => `<option${o === d.payoutRule ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div>
        <div class="fld" style="flex:1 1 120px"><label for="a6m">Settlement</label><select class="in" id="a6m" data-d="a6m">${SETTLEMENTS.map((o) => `<option${o === d.settlement ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div></div>
      ${app.agreementSignedAt ? `<div class="ln">${icon('check', 16, 'style="color:var(--green)"')}<span><strong>Provider agreement signed</strong> ${esc(dateShort(app.agreementSignedAt))} (PDF). Required before any tyre is listed at their site.</span></div>`
        : `<div class="ln">${icon('warn', 16, 'style="color:var(--amber)"')}<span><strong>Provider agreement not signed yet.</strong> Required before any tyre is listed at their site.</span></div>`}
      <div class="ln">${icon('bank', 16)}<span>Bank account and GST number: entered by the provider in their portal and checked by Finance before the first payout.</span></div></div>` : ''}
    ${inst ? `<div class="setup inst"><div class="lbl">Installer set-up</div>
      ${prov ? '' : `<div class="fld"><label for="a6s">Shop address</label><input class="in" id="a6s" data-d="a6s" type="text" value="${esc(d.site)}"${inv('site')}><span class="hint">Shown in the shop list at checkout.</span>${fieldErr('site')}</div>`}
      <div class="fld"><label for="a6a">Service area</label><input class="in" id="a6a" data-d="a6a" type="text" value="${esc(d.area)}"${inv('area')}>${prov ? '<span class="hint">Fitting is done at the site above.</span>' : ''}${fieldErr('area')}</div>
      <div class="ln">${icon('info', 16)}<span>Fitting fee [TBC]. Fitting jobs show in their portal when an order chooses their shop.</span></div></div>` : ''}
    ${!prov && !inst ? `<div class="ln docs">${icon(app.docs === 'No docs' ? 'warn' : 'check', 16)}<span>Documents: ${esc(app.docs)}.</span></div>` : ''}
    ${app.status === 'Info requested' ? `<div class="tip" style="margin-top:12px;font-size:13px">${icon('mail', 16)}<span>More information asked for on ${esc(dateShort(app.infoAskedAt))}. Waiting for the applicant.</span></div>` : ''}
    <div class="ad-acts">${canDecide ? `<button type="button" class="btn btn-primary" data-action="approve" data-arg="${esc(app.id)}">${icon('check', 18)}Approve and email</button>
      <button type="button" class="btn btn-ghost" data-action="ask" data-arg="${esc(app.id)}">Ask for more information</button>
      <button type="button" class="btn btn-ghost btn-decline" data-action="decline" data-arg="${esc(app.id)}">Decline</button>`
      : '<span class="mini">The Owner or Operations approve trade applications.</span>'}</div>
  </section>`;
}

function render() {
  const s = getState();
  const r = role();
  const t = now();
  const apps = P.pendingApplications(s);
  if (!apps.some((a) => a.id === selApp)) selApp = apps[0] ? apps[0].id : null;
  const app = apps.find((a) => a.id === selApp);
  const filter = session.get('a6-filter', 'all');
  const counts = P.accountCounts(s);
  const rows = P.accountRows(s, t).filter((x) => filter === 'all' || x.account.roles.includes(filter));
  const canEdit = can(r, 'trade', 'E');
  patch(root, `<div class="pt-head" style="margin-bottom:20px"><div><h1 class="d page-title">Trade accounts and applications</h1>
      <div class="pg-sub">Approve in one click. Roles decide what each account sees: trade prices and Deals (Buyer), fitting jobs (Installer), and stock, set-aside requests and payouts (Provider).</div></div></div>
    <div class="a6-top">
      <section class="card al" aria-labelledby="h-apps">
        <div class="cardh"><div><h2 class="d" id="h-apps">Applications</h2><div class="s">Usually answered within [1 to 2 working days]. The applicant can browse at retail prices meanwhile.</div></div></div>
        <div class="hscroll"><table class="t tc"><thead><tr><th>Business</th><th>Wants to</th><th>Applied</th><th>Documents</th><th class="r"><span class="sr-only">Review</span></th></tr></thead><tbody>
          ${apps.map((a) => `<tr><td><strong class="nw">${esc(a.business)}</strong><div class="mini nw">NZBN ${esc(a.nzbn)}</div></td><td>${roleBadges(a.wants)}</td><td><span class="nw">${esc(dateShort(a.applied))}</span></td>
            <td><span class="badge ${DOC_BADGE[a.docs] || 'b-grey'}">${esc(a.docs)}</span>${a.status === 'Info requested' ? '<div class="mini nw">Info requested</div>' : ''}</td>
            <td class="r"><button type="button" class="btn ${a.id === selApp ? 'btn-primary' : 'btn-ghost'} btn-sm" data-action="review" data-arg="${esc(a.id)}"${a.id === selApp ? ' aria-current="true"' : ''}>Review</button></td></tr>`).join('')
            || '<tr><td colspan="5" class="muted">No applications waiting. New applications from the trade sign-up page show here.</td></tr>'}
        </tbody></table></div>
      </section>
      ${app ? panel(s, app, r) : ''}
    </div>
    <section class="card mt18" style="overflow:hidden;margin-top:20px" aria-labelledby="h-acc">
      <div class="cardh"><div><h2 class="d" id="h-acc">Active accounts</h2></div>
        <div class="acts" role="group" aria-label="Show">${P.ACCOUNT_FILTERS.map(([k, l]) => `<button type="button" class="chip${filter === k ? ' on' : ''}" aria-pressed="${filter === k}" data-action="filter" data-arg="${k}">${esc(l)}<span style="opacity:.75">${counts[k]}</span></button>`).join('')}</div></div>
      <div class="hscroll"><table class="t"><thead><tr><th>Account</th><th>Tier</th><th>Roles</th><th class="r">Orders (30 days)</th><th class="r">Last order</th><th>Provider stock</th></tr></thead><tbody>
        ${rows.map((x) => { const a = x.account; const bad = /hidden|overdue/.test(x.stock) && !/at site/.test(x.stock);
          return `<tr id="acc-${esc(a.id)}" class="${a.id === focusAccount ? 'sel' : ''}"><td>${canEdit ? `<button type="button" class="linkbtn nw" data-action="edit" data-arg="${esc(a.id)}">${esc(a.name)}</button>` : `<strong class="nw">${esc(a.name)}</strong>`}${a.status !== 'Active' ? ` <span class="badge b-grey">${esc(a.status)}</span>` : ''}</td>
            <td><span class="nw">${esc(a.tier || '–')}</span></td><td>${roleBadges(a.roles)}</td><td class="r">${x.orders30}</td><td class="r">${x.last ? `<span class="nw">${esc(dateShort(x.last))}</span>` : '–'}</td>
            <td><span class="nw${bad ? ' bad' : ''}">${esc(x.stock)}</span></td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="cardf">One business can hold several roles with one login. Provider payouts and statements are on <a href="${url('admin/partners.html')}">Partners and payouts (A7)</a>.</div>
    </section>`);
  if (focusAccount) {
    const el = document.getElementById('acc-' + focusAccount);
    if (el) el.scrollIntoView({ block: 'center' });
    focusAccount = focusAccount && el ? focusAccount : null;
  }
}

// ---------- Actions ----------
const appById = (id) => getState().applications.find((a) => a.id === id);
function messageModal({ title, sub, label, text, ok, danger, onOk }) {
  const m = openModal({
    title, sub,
    body: `<div class="fld"><label for="mm-t">${esc(label)}</label><textarea class="in" id="mm-t" rows="5">${esc(text)}</textarea><span class="hint">Sent by email. A copy goes to the Outbox.</span></div>`,
    actions: [{ label: 'Cancel' }, { label: ok, cls: danger ? 'btn-danger' : 'btn-primary', onClick: (close) => {
      const v = m.el.querySelector('#mm-t').value.trim();
      if (!v) { m.el.querySelector('#mm-t').setAttribute('aria-invalid', 'true'); return; }
      close(); onOk(v);
    } }]
  });
}
delegate(root, {
  review: (id) => { selApp = id; errs = {}; const u = new URL(location.href); u.searchParams.set('application', id); history.replaceState(null, '', u); render(); const el = root.querySelector('.ad'); if (el && window.innerWidth < 1000) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  role: (key) => {
    const app = appById(selApp); const d = draftOf(app);
    d.roles = d.roles.includes(key) ? d.roles.filter((x) => x !== key) : P.ROLE_INFO.map(([k]) => k).filter((k) => k === key || d.roles.includes(k));
    saveDraft(app, d); errs = {}; render();
    const b = root.querySelector(`[data-action="role"][data-arg="${key}"]`); if (b) b.focus();
  },
  approve: (id) => {
    const app = appById(id); const d = draftOf(app);
    errs = P.approvalErrors(d);
    if (Object.keys(errs).length) { render(); const f = root.querySelector('[aria-invalid="true"]') || root.querySelector('.ad .err'); if (f) f.focus && f.focus(); toast('Check the highlighted details first.'); return; }
    const name = app.business.replace(/\s+(Ltd|Limited)$/i, '');
    const roles = d.roles.map((x) => (x === 'Installer' ? 'Installer partner' : x)).join(', ');
    const res = write((st) => { const out = P.approveApplication(st, id, d, now()); return out ? { result: out, audit: audit(`Approved ${app.business} as ${roles}`), messages: out.messages } : {}; });
    if (!res) { toast('This application could not be approved.'); return; }
    session.set('a6-d-' + id, null); selApp = null; focusAccount = res.account.id; render();
    toast(`${name} approved as ${roles}. ${app.contact ? app.contact.name.split(' ')[0] + ' is' : 'They are'} emailed.`);
  },
  ask: (id) => {
    const app = appById(id); const first = app.contact ? app.contact.name.split(' ')[0] : '';
    messageModal({ title: 'Ask for more information', sub: app.business, label: 'Message', ok: 'Send',
      text: `Hi ${first}, thanks for applying for a Tyrewow trade account. Before we approve it, please send [what we need, for example a copy of your NZBN certificate].`,
      onOk: (text) => { write((st) => { const msg = P.askForInfo(st, id, text, now()); return { audit: audit(`Asked ${app.business} for more information`), messages: msg ? [msg] : [] }; }); toast(`Sent to ${app.contact ? app.contact.email : app.business}.`); } });
  },
  decline: (id) => {
    const app = appById(id);
    messageModal({ title: 'Decline application', sub: app.business, label: 'Reason, shown to the applicant', ok: 'Decline', danger: true,
      text: 'Trade accounts are for registered motor trade businesses.',
      onOk: (reason) => { write((st) => { const msg = P.declineApplication(st, id, reason, now()); return { audit: audit(`Declined ${app.business}: ${reason}`), messages: msg ? [msg] : [] }; }); selApp = null; render(); toast(`${app.business} declined and emailed.`); } });
  },
  filter: (k) => { session.set('a6-filter', k); render(); },
  edit: (id) => editAccount(id)
});

function editAccount(id) {
  const s = getState(); const a = P.accountOf(s, id);
  const draft = { roles: a.roles.slice(), tier: a.tier || P.TIERS[0], status: a.status };
  const m = openModal({
    title: a.name, sub: [a.legal, a.nzbn ? 'NZBN ' + a.nzbn : ''].filter(Boolean).join(' · '),
    body: `<div class="ck-list" role="group" aria-label="Roles">${P.ROLE_INFO.map(([k, title]) => `<label class="ck-row"><input type="checkbox" value="${k}"${draft.roles.includes(k) ? ' checked' : ''}><span><strong>${esc(title)}</strong></span></label>`).join('')}</div>
      <span class="err" id="ea-err" hidden>Choose at least one role.</span>
      <div class="row2" style="display:flex;gap:12px;flex-wrap:wrap;margin-top:14px">${sel('ea-t', 'Price tier', P.TIERS, draft.tier).replace('class="fld"', 'class="fld" style="flex:1 1 180px"')}
        ${sel('ea-s', 'Status', ['Active', 'Suspended'], draft.status).replace('class="fld"', 'class="fld" style="flex:1 1 140px"')}</div>
      ${a.providerId ? '<p class="mini" style="margin-top:12px">Turning off Provider or suspending the account hides their unsold tyres from the shop at once.</p>' : ''}`,
    actions: [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: (close) => {
      const roles = Array.from(m.el.querySelectorAll('.ck-row input:checked')).map((i) => i.value);
      if (!roles.length) { m.el.querySelector('#ea-err').hidden = false; return; }
      const tier = m.el.querySelector('#ea-t').value; const status = m.el.querySelector('#ea-s').value;
      write((st) => { P.updateAccount(st, id, { roles, tier, status }, now()); return { audit: audit(`Updated ${a.name}: ${roles.join(', ')}${roles.includes('Buyer') ? ', ' + tier : ''}, ${status}`) }; });
      close(); toast(`${a.name} updated.`);
    } }]
  });
}

// Keep typed set-up details while the reviewer works, without re-rendering under their cursor.
const KEYS = { a6t: 'tier', a6s: 'site', a6a: 'area', a6p: 'payoutRule', a6m: 'settlement' };
const keep = (e) => {
  const k = e.target.dataset && KEYS[e.target.dataset.d];
  if (!k || !selApp) return;
  const app = appById(selApp); const d = draftOf(app); d[k] = e.target.value; saveDraft(app, d);
};
root.addEventListener('input', keep);
root.addEventListener('change', keep);

if (allowed) { render(); subscribe(render); }
