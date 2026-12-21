// A15 Settings and templates: business details, tax, automatic messages, payments, delivery and website
// content. Edits are a draft in this tab until "Save changes"; saving writes each change to the Audit log.
// The templates feed every simulated email and text in the Outbox, so a change shows up in the next message.
import { boot } from '../boot.js';
import { getState, subscribe, write, now, exportState } from '../store.js';
import { currentStaff, can } from '../ui/shell-admin.js';
import * as S from '../logic/settings.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { toast } from '../ui/toast.js';
import { switchBtn } from '../ui/switch.js';
import { downloadText } from '../ui/download.js';
import { plural } from '../ui/format.js';
import { showMessage, sampleMessage } from '../ui/email.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
const qs = new URLSearchParams(location.search);
let section = S.SECTIONS.some(([k]) => k === qs.get('section')) ? qs.get('section') : session.get('a15-section', 'templates');
let tplId = qs.get('template') || session.get('a15-template', 'order-dispatched');
let base = S.settingsDraft(getState()); // the saved values the draft started from
let draft = session.get('a15-draft', null) || S.settingsDraft(getState());
let errs = {};
const editable = () => can(currentStaff().role, 'settings', 'E');
const keep = () => session.set('a15-draft', draft);
const dis = () => (editable() ? '' : ' disabled');
const ro = (on, label) => `<button type="button" class="sw" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" disabled><span class="trk" aria-hidden="true"></span></button>`;
const sw = (on, action, arg, label) => (editable() ? switchBtn(on, action, arg, label) : ro(on, label));
const card = (title, sub, body, id = '') => `<section class="card pad"${id ? ` id="${id}"` : ''} aria-label="${esc(title)}"><h2 class="d" style="font-size:28px">${esc(title)}</h2>${sub ? `<div class="mini2" style="margin-top:4px">${esc(sub)}</div>` : ''}<div style="margin-top:12px">${body}</div></section>`;
const swRow = (on, action, arg, title, sub, badge = '') => `<div class="u-sw">${sw(on, action, arg, title)}<div class="t"><strong>${esc(title)}</strong>${badge}<div class="h">${esc(sub)}</div></div></div>`;
const fixedRow = (title, sub, badge) => `<div class="u-sw"><span class="ico-l" style="color:var(--muted)">${icon('lock', 18)}</span><div class="t"><strong>${esc(title)}</strong><div class="h">${esc(sub)}</div></div>${badge}</div>`;
const tbc = '<span class="badge b-amber tbc" style="margin-left:8px">[TBC]</span>';

function menuHtml() {
  return `<nav class="card st-menu" aria-label="Settings sections">${S.SECTIONS.map(([k, l]) => `<a href="?section=${k}"${k === section ? ' aria-current="page"' : ''} data-action="section" data-arg="${k}">${esc(l)}</a>`).join('')}</nav>`;
}

function templatesHtml(s) {
  const tpls = s.templates || [];
  const t = tpls.find((x) => x.id === tplId) || tpls[0];
  tplId = t.id;
  const d = draft.templates[t.id];
  const e = errs[t.id] || {};
  const table = `<section class="card st-tpl" aria-labelledby="h-tpl"><div class="cardh" style="display:block"><h2 class="d" id="h-tpl" style="font-size:28px">Email and text templates</h2><div class="s">Automatic messages. Each can be switched off or reworded. <a href="${url('reference/emails.html')}">See how each one looks and when it is sent</a>.</div></div>
    <div class="hscroll"><table class="t tstack st-table"><thead><tr><th>Message</th><th>Sent when</th><th>On</th><th class="r"><span class="sr">Edit</span></th></tr></thead><tbody>
    ${tpls.map((x) => { const dx = draft.templates[x.id]; const bad = errs[x.id] && Object.keys(errs[x.id]).length;
      return `<tr${x.id === t.id ? ' class="sel"' : ''}><td class="full"><strong>${esc(x.name)}</strong>${dx.subject !== x.subject || dx.text !== x.text ? ' <span class="badge b-amber" style="height:20px">Edited</span>' : ''}${bad ? ' <span class="badge b-red" style="height:20px">Check</span>' : ''}<div class="mini2">To ${esc(x.to)} · ${esc(x.channel)}</div></td>
        <td class="st-when">${esc(x.when)}</td><td>${x.locked ? ro(true, `${x.name} is always on`) : sw(dx.on, 'tplon', x.id, `${x.name} on`)}</td>
        <td class="r end"><button type="button" class="btn ${x.id === t.id ? 'btn-primary' : 'btn-ghost'} btn-sm" data-action="tpl" data-arg="${x.id}" aria-label="Edit ${esc(x.name)}">Edit</button></td></tr>`; }).join('')}
    </tbody></table></div></section>`;
  const details = S.TEMPLATE_DETAILS[t.id] || [];
  const editor = `<section class="card pad st-edit" id="st-edit" aria-labelledby="h-te" tabindex="-1"><h2 class="d" id="h-te" style="font-size:28px">${esc(t.name)}</h2>
    ${d.on ? '' : '<div class="note" style="margin-top:10px">This message is switched off, so it is not sent.</div>'}
    <div class="fld" style="margin-top:12px"><label for="f-subject">Subject</label><input class="in" id="f-subject" type="text" value="${esc(d.subject)}"${e.subject ? ' aria-invalid="true" aria-describedby="e-subject"' : ''}${dis()}>${e.subject ? `<span class="err" id="e-subject">${esc(e.subject)}</span>` : ''}</div>
    <div class="fld" style="margin-top:12px"><label for="f-text">Message</label><textarea class="in st-ta" id="f-text" rows="4"${e.text ? ' aria-invalid="true" aria-describedby="e-text"' : ''}${dis()}>${esc(d.text)}</textarea>${e.text ? `<span class="err" id="e-text">${esc(e.text)}</span>` : ''}</div>
    <div class="lbl" style="margin-top:14px">Insert a detail</div>
    <div class="st-chips">${details.map((k) => `<button type="button" class="st-chip" data-action="insert" data-arg="${k}"${dis()}>{${esc(k)}}</button>`).join('')}</div>
    <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn btn-ghost btn-sm" data-action="preview">${icon('eye', 16)}Preview</button><button type="button" class="btn btn-ghost btn-sm" data-action="test">${icon('mail', 16)}Send me a test</button>
      ${d.subject !== t.subject || d.text !== t.text ? `<button type="button" class="linkbtn" style="min-height:0;font-size:13.5px" data-action="undo">Undo changes to this message</button>` : ''}</div>
  </section>`;
  return `<div class="st-two">${table}<div class="st-r">${editor}</div></div>`;
}

function businessHtml() {
  const b = draft.business;
  const e = errs.business || {};
  return card('Business details', 'Printed on tax invoices and used in emails. The values in brackets are placeholders until you confirm them.',
    `<div class="st-grid">${S.BUSINESS_FIELDS.map(([k, l]) => `<div class="fld"><label for="f-b-${k}">${esc(l)}</label><input class="in" id="f-b-${k}" data-biz="${k}" type="text" value="${esc(b[k])}"${e[k] ? ' aria-invalid="true"' : ''}${dis()}>${e[k] ? `<span class="err">${esc(e[k])}</span>` : ''}</div>`).join('')}</div>`);
}
function taxHtml(s) {
  return card('Tax', 'GST 15%, shown as price + GST.', fixedRow('GST 15%', `Every price on the website and trade portal is shown as price + GST. GST is ${Math.round(s.settings.gstRate * 100)}% and is shown on its own line at checkout and on the tax invoice.`, '<span class="badge b-grey">Set by law</span>')
    + fixedRow('Prices shown as price + GST', 'Retail and trade prices are entered without GST on Pricing, Deals and rules.', ''));
}
function paymentsHtml() {
  return card('Payments', 'How customers and trade accounts pay. Card only at launch for trade.',
    fixedRow('Card', 'Visa and Mastercard, at checkout and in the trade portal.', '<span class="badge b-green">On</span>')
    + swRow(draft.afterpay, 'flag', 'afterpay', 'Afterpay', 'Pay in 4 for retail customers. The same switch as on Pricing, Deals and rules.', tbc)
    + fixedRow('Trade credit', 'Payment terms for key accounts are handled manually. Credit accounts in a later phase.', '<span class="badge b-grey">Later</span>'));
}
function deliveryHtml(s) {
  return card('Delivery and couriers', 'How retail orders reach the customer. Trade orders are delivered to the account address.',
    fixedRow('To a partner tyre shop', `Fitted there. ${s.shops.filter((x) => x.active !== false).length} shops are in the checkout list.`, '<span class="badge b-green">On</span>')
    + swRow(draft.privateDelivery, 'flag', 'privateDelivery', 'To a private address', 'Courier delivery. If switched off, customers see Coming soon.', tbc)
    + `<div class="st-links"><a href="${url('admin/master-list.html?list=couriers')}">Couriers (Master data)</a><a href="${url('admin/master-list.html?list=installer-shops')}">Installer shops (Master data)</a><a href="${url('admin/rules.html')}">Collection and set-aside times (Pricing, Deals and rules)</a></div>`);
}
function contentHtml() {
  const rows = [['Home page heading', 'Certified used tyres, ready to fit.', ''], ['Specification check (C3b)', "These tyres meet my vehicle's specifications", 'To confirm'], ['Returns policy', 'Fault-free tyres cannot be returned. Faulty tyres are reviewed with the tyre passport.', 'To confirm'], ['Fitting fee note', 'The shop sets the fitting fee and you pay them directly. [TBC]', 'To confirm']];
  return card('Website content', 'Wording that appears on the website. Changes here are reviewed before they go live.',
    rows.map(([t, v, b]) => `<div class="u-sw"><span class="ico-l" style="color:var(--muted)">${icon('pen', 18)}</span><div class="t"><strong>${esc(t)}</strong>${b ? ' <span class="badge b-amber tbc">To confirm</span>' : ''}<div class="h">${esc(v)}</div></div></div>`).join('')
    + '<p class="mini2" style="margin:12px 0 0" data-demo-only>In the prototype this wording is part of the screens; editing it here comes with the build.</p>');
}
function connectionsHtml() {
  const rows = [['Card payments', 'Payment provider [TBC]'], ['Afterpay', 'Afterpay merchant account [TBC]'], ['Courier tracking', 'Courier account [TBC]'], ['Accounting', 'Accounting software for invoices and payouts [TBC]'], ['Email and text sending', 'Sending service for the automatic messages [TBC]']];
  return card('Connections', 'Outside services the build connects to. None is connected in the prototype.',
    rows.map(([t, v]) => `<div class="u-sw"><span class="ico-l" style="color:var(--muted)">${icon('external', 18)}</span><div class="t"><strong>${esc(t)}</strong><div class="h">${esc(v)}</div></div><span class="badge b-grey">Not connected</span></div>`).join(''));
}
function backupHtml(s) {
  return card('Backup and export', 'Download a copy of the data. Exports are made in the browser.',
    `<div class="u-sw"><span class="ico-l" style="color:var(--muted)">${icon('download', 18)}</span><div class="t"><strong>All data</strong><div class="h">Orders, tyres, accounts, settings and the Audit log as one file (${plural(s.orders.length, 'order')}, ${plural(s.tyres.length, 'tyre')}).</div></div><button type="button" class="btn btn-ghost btn-sm" data-action="backup">Download</button></div>
     <div class="u-sw"><span class="ico-l" style="color:var(--muted)">${icon('download', 18)}</span><div class="t"><strong>Lists and logs</strong><div class="h">Master lists, the Audit log and the inventory each have their own Export CSV.</div></div></div>
     <div class="st-links"><a href="${url('admin/master-data.html')}">Master data</a><a href="${url('admin/audit-log.html')}">Audit log</a><a href="${url('admin/inventory.html')}">Inventory</a></div>`);
}

function dirtyHtml(s) {
  const n = S.settingsDiff(s, draft).length;
  if (!n || !editable()) return '';
  return `<div class="a9-dirty" role="status">${icon('info', 18)}<span>${n === 1 ? '1 unsaved change' : n + ' unsaved changes'}</span><span class="sp"></span>
    <button type="button" class="btn btn-ghost btn-sm" data-action="discard">Discard</button><button type="button" class="btn btn-primary btn-sm" data-action="save">${icon('check', 16)}Save changes</button></div>`;
}
const updateDirty = () => { const el = document.getElementById('a15-dirty'); if (el) patch(el, dirtyHtml(getState())); };

function sectionHtml(s) {
  return section === 'templates' ? templatesHtml(s) : section === 'business' ? businessHtml() : section === 'tax' ? taxHtml(s) : section === 'payments' ? paymentsHtml()
    : section === 'delivery' ? deliveryHtml(s) : section === 'content' ? contentHtml() : section === 'connections' ? connectionsHtml() : backupHtml(s);
}

function render() {
  if (!allowed) return;
  const s = getState();
  patch(root, `<div class="pg-head" style="display:block"><h1 class="d page-title">Settings and templates</h1>
      <div class="pg-sub">Business details, tax, automatic messages, payments, delivery and website content. Everything the Owner role can change without a developer.</div>
      ${editable() ? `<div style="margin-top:16px"><button type="button" class="btn btn-primary btn-sm" data-action="save">${icon('check', 16)}Save changes</button></div>` : `<div class="note ro-note" style="margin-top:14px">${icon('lock', 18)}<span>Your role (${esc(currentStaff().role.id)}) can look at settings but not change them.</span></div>`}</div>
    <div id="a15-dirty">${dirtyHtml(s)}</div>
    <div class="st-cols">${menuHtml()}<div class="st-main" id="st-main">${sectionHtml(s)}</div></div>`);
}

function insertAtCursor(el, text) {
  const a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? el.value.length;
  el.value = el.value.slice(0, a) + text + el.value.slice(b);
  el.selectionStart = el.selectionEnd = a + text.length;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
let lastField = 'f-text';

delegate(root, {
  section(k, el, e) { e.preventDefault(); section = k; session.set('a15-section', k); history.replaceState(null, '', '?section=' + k); render(); },
  tpl(id) {
    tplId = id; session.set('a15-template', id); render();
    const ed = document.getElementById('st-edit');
    if (ed && window.innerWidth < 1100) ed.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (ed) ed.focus({ preventScroll: true });
  },
  tplon(id) { const t = getState().templates.find((x) => x.id === id); if (t && t.locked) return; draft.templates[id].on = !draft.templates[id].on; keep(); render(); },
  preview() {
    const s = getState(); const t = s.templates.find((x) => x.id === tplId); const d = draft.templates[tplId];
    showMessage(s, sampleMessage(s, Object.assign({}, t, { subject: d.subject, text: d.text })), {});
  },
  flag(k) { draft[k] = !draft[k]; keep(); render(); },
  insert(k) { const el = document.getElementById(lastField) || document.getElementById('f-text'); el.focus(); insertAtCursor(el, `{${k}}`); },
  undo() { const t = getState().templates.find((x) => x.id === tplId); Object.assign(draft.templates[tplId], { subject: t.subject, text: t.text }); delete errs[tplId]; keep(); render(); },
  test() {
    const s = getState(); const t = s.templates.find((x) => x.id === tplId);
    const e = S.templateErrors(tplId, draft.templates[tplId]);
    if (Object.keys(e).length) { errs[tplId] = e; render(); toast('Fix the message first.'); return; }
    const me = currentStaff().user;
    write(() => ({ messages: [S.testMessage(t, draft.templates[tplId], me.email)], audit: { portal: 'admin', where: 'Settings', what: `Sent a test of ${t.name}`, detail: `To ${me.email}` } }));
    toast(`Test sent to ${me.email}. See the Outbox.`);
  },
  discard() { draft = S.settingsDraft(getState()); base = S.settingsDraft(getState()); errs = {}; keep(); render(); },
  save() {
    const s = getState();
    errs = S.settingsErrors(draft);
    if (Object.keys(errs).length) {
      const id = Object.keys(errs).find((k) => k !== 'business');
      if (id) { section = 'templates'; tplId = id; } else section = 'business';
      render(); const bad = document.querySelector('#page-root [aria-invalid="true"]'); if (bad) bad.focus(); toast('Some changes need fixing before they can be saved.'); return;
    }
    const changes = S.settingsDiff(s, draft);
    if (!changes.length) { toast('No changes to save.'); return; }
    const who = currentStaff().user.name;
    write((st) => {
      const c = S.saveSettings(st, draft);
      c.slice(1).forEach((x) => st.audit.unshift({ id: 'AU-' + (st.seq.audit++), at: now(), who, portal: 'admin', where: 'Settings', what: x.what, detail: x.detail, demo: false }));
      return { result: c, audit: { portal: 'admin', where: 'Settings', what: c[0].what, detail: c[0].detail } };
    });
    draft = S.settingsDraft(getState()); base = S.settingsDraft(getState()); keep(); render();
    toast(`Saved ${plural(changes.length, 'change')}. ${changes.some((c) => c.key.startsWith('tpl.')) ? 'The next messages use the new wording.' : 'It applies at once.'}`);
  },
  backup() { downloadText('tyrewow-data.json', exportState(), 'application/json'); toast('Downloaded tyrewow-data.json.'); }
});
root.addEventListener('focusin', (e) => { if (e.target.id === 'f-subject' || e.target.id === 'f-text') lastField = e.target.id; });
root.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'f-subject' || t.id === 'f-text') {
    draft.templates[tplId][t.id === 'f-subject' ? 'subject' : 'text'] = t.value; keep();
    if (errs[tplId]) { const k = t.id === 'f-subject' ? 'subject' : 'text'; const all = S.templateErrors(tplId, draft.templates[tplId]); if (!all[k] && errs[tplId][k]) { delete errs[tplId][k]; const sp = document.getElementById('e-' + k); if (sp) sp.remove(); t.removeAttribute('aria-invalid'); } }
    updateDirty(); return;
  }
  if (t.dataset.biz) { draft.business[t.dataset.biz] = t.value; keep(); updateDirty(); }
});
root.addEventListener('focusout', (e) => {
  const t = e.target;
  if (t.id !== 'f-subject' && t.id !== 'f-text') return;
  const k = t.id === 'f-subject' ? 'subject' : 'text';
  const all = S.templateErrors(tplId, draft.templates[tplId]);
  if (!all[k]) return;
  errs[tplId] = Object.assign(errs[tplId] || {}, { [k]: all[k] });
  let sp = document.getElementById('e-' + k);
  if (!sp) { sp = document.createElement('span'); sp.className = 'err'; sp.id = 'e-' + k; t.parentElement.appendChild(sp); }
  sp.textContent = all[k]; t.setAttribute('aria-invalid', 'true'); t.setAttribute('aria-describedby', 'e-' + k);
});
// Saved settings changed elsewhere (another tab, the control page): start the draft again if nothing is unsaved.
subscribe((s) => { const same = JSON.stringify(draft) === JSON.stringify(base); base = S.settingsDraft(s); if (same) { draft = S.settingsDraft(s); keep(); } render(); });
render();
