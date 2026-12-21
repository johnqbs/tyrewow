// A11 Users: everyone who works in the admin, with one role each. Pick a user to change their role and
// switches; invite a new user (they get an email to set a password). Every change goes to the Audit log.
import { boot } from '../boot.js';
import { getState, subscribe, write } from '../store.js';
import { currentStaff, can } from '../ui/shell-admin.js';
import * as U from '../logic/users.js';
import { esc, patch, delegate, session, syncFieldError } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { toast } from '../ui/toast.js';
import { confirmModal } from '../ui/modal.js';
import { switchBtn } from '../ui/switch.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
let filter = session.get('a11-filter', 'all');
let q = session.get('a11-q', '');
let selId = session.get('a11-user', 'mere');
let draft = null; // the panel's unsaved values for selId
const inv = Object.assign({ name: '', email: '', role: 'Warehouse' }, session.get('a11-invite', {}));
let invErrs = {};
let panelMsg = '';
const me = () => currentStaff();
const canEdit = () => can(me().role, 'users', 'E');
const canInvite = () => can(me().role, 'users', 'C');
const audit = (what, detail = '') => ({ portal: 'admin', where: 'Users and roles', what, detail });

const tile = (ico, label, value, sub) => `<div class="card pad stile"><span class="ti">${icon(ico, 20)}</span><div><div class="lbl">${esc(label)}</div><div class="d tv">${esc(value)}</div><div class="ts">${esc(sub)}</div></div></div>`;
function avatar(u, size = 38) {
  const bg = u.status === 'Invited' ? '#8793AD' : u.status === 'Disabled' ? '#B9C4DE' : u.id === getState().persons.admin ? '#0049E2' : '#12296B';
  return `<span class="av-u${size > 40 ? ' lg' : ''}" style="background:${bg}" aria-hidden="true">${esc(u.initials || U.initialsOf(u.name))}</span>`;
}
const statusBadge = (u) => u.status === 'Active' ? `<span class="badge b-green">${icon('check', 13)}Active</span>`
  : u.status === 'Invited' ? `<span class="badge b-amber">${icon('clock', 13)}Invited</span>` : `<span class="badge b-grey">${icon('lock', 13)}Disabled</span>`;

function selected(s) {
  const u = s.staff.find((x) => x.id === selId) || s.staff[0];
  if (!draft || draft.id !== u.id) draft = Object.assign({ id: u.id, role: u.role }, U.userFlags(s, u));
  return u;
}

function tableHtml(s) {
  const counts = U.userCounts(s);
  const rows = U.userRows(s, { filter, q });
  return `<div class="u-tools"><div class="chiprow" role="group" aria-label="Show">${U.USER_FILTERS.map(([k, l]) => `<button type="button" class="chip${filter === k ? ' on' : ''}" aria-pressed="${filter === k}" data-action="filter" data-arg="${k}">${l} ${counts[k]}</button>`).join('')}</div>
      <div class="srchbox">${icon('search', 18)}<input class="in" id="a11-q" type="search" placeholder="Find a user" aria-label="Find a user" value="${esc(q)}" autocomplete="off"></div></div>
    <div class="hscroll"><table class="t u-table tstack"><thead><tr><th>User</th><th>Role</th><th>Status</th><th>Two-step</th><th class="r"><span class="sr">Edit</span></th></tr></thead><tbody>
    ${rows.map((u) => `<tr${u.id === selId ? ' class="sel"' : ''}><td class="full"><div class="u-who">${avatar(u)}<span><strong>${esc(u.name)}</strong><span class="mini2">${esc(u.email)}</span></span></div></td>
        <td><span class="badge ${U.ROLE_BADGE[u.role] || 'b-blue'}">${esc(u.role)}</span></td>
        <td><div class="u-st">${statusBadge(u)}<span class="when">${esc(u.status === 'Disabled' ? 'Cannot sign in' : u.lastActive)}</span></div></td>
        <td data-l="Two-step"><span class="badge ${u.twoStep ? 'b-green' : 'b-grey'}">${u.twoStep ? 'On' : 'Off'}</span></td>
        <td class="r end"><button type="button" class="btn ${u.id === selId ? 'btn-primary' : 'btn-ghost'} btn-sm" data-action="edit" data-arg="${esc(u.id)}" aria-label="Edit ${esc(u.name)}">Edit</button></td></tr>`).join('')
      || `<tr><td colspan="5" class="muted">No users match.</td></tr>`}
    </tbody></table></div>`;
}

function panelHtml(s) {
  const u = selected(s);
  const ed = canEdit();
  const dis = ed ? '' : ' disabled';
  const sw = (k, title, sub) => `<div class="u-sw">${ed ? switchBtn(draft[k], 'flag', k, title) : `<button type="button" class="sw" role="switch" aria-checked="${draft[k]}" aria-label="${esc(title)}" disabled><span class="trk" aria-hidden="true"></span></button>`}<div class="t"><strong>${esc(title)}</strong><div class="h">${esc(sub)}</div></div></div>`;
  return `<section class="card pad" id="a11-panel" aria-labelledby="h-u" tabindex="-1">
    <div class="u-head">${avatar(u, 52)}<div><h2 class="d" id="h-u" style="font-size:30px">${esc(u.name)}</h2><div class="u-mail">${esc(u.email)}${u.mobile ? ' · ' + esc(u.mobile) : ''}</div></div></div>
    <div style="margin-top:16px"><div class="fld"><label for="a11-role">Role</label>
      <select class="in" id="a11-role"${dis}>${s.roles.map((r) => `<option${r.id === draft.role ? ' selected' : ''}>${esc(r.id)}</option>`).join('')}</select>
      <span class="hint">Decides which screens and actions this person has. See <a href="${url('admin/roles.html?role=' + encodeURIComponent(draft.role))}">Roles and permissions</a>.</span></div></div>
    <div style="margin-top:6px">${sw('twoStep', 'Two-step sign-in', 'A code from a phone app or text message at every sign-in.')}${sw('driverApp', 'Can use the driver app', 'Sourcing, listing tyres at provider sites, and collections, on a phone.')}${sw('dailyEmails', 'Gets daily task emails', 'The same list as the Today screen.')}</div>
    ${panelMsg ? `<div class="note u-msg" role="alert">${icon('warn', 18)}<span>${esc(panelMsg)}</span></div>` : ''}
    ${ed ? `<div class="u-acts"><button type="button" class="btn btn-primary btn-sm" data-action="save">${icon('check', 16)}Save changes</button>
      <button type="button" class="btn btn-ghost btn-sm" data-action="reset"${u.status === 'Disabled' ? ' aria-disabled="true"' : ''}>${icon('lock', 16)}${u.status === 'Invited' ? 'Send the invite again' : 'Reset password'}</button>
      ${u.status === 'Disabled' ? '<button type="button" class="btn btn-ghost btn-sm" data-action="enable">Enable user</button>' : '<button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" data-action="disable">Disable user</button>'}</div>`
      : `<div class="note" style="margin-top:16px">${icon('lock', 18)}<span>Your role (${esc(me().role.id)}) can look at users but not change them.</span></div>`}
  </section>`;
}

function inviteHtml(s) {
  if (!canInvite()) return '';
  const fld = (k, label, type = 'text') => { const e = invErrs[k];
    return `<div class="fld"><label for="f-${k}">${label}</label><input class="in" id="f-${k}" name="${k}" type="${type}" value="${esc(inv[k])}" autocomplete="off"${e ? ` aria-invalid="true" aria-describedby="e-${k}"` : ''}>${e ? `<span class="err" id="e-${k}">${esc(e)}</span>` : ''}</div>`; };
  return `<section class="card pad" id="a11-invite" aria-labelledby="h-inv" style="margin-top:20px">
    <h2 class="d" id="h-inv" style="font-size:26px">Invite a user</h2>
    <p class="u-intro">They get an email to set a password. Staff only. Customers, trade accounts and providers sign in to the website, not here; their accounts are in <a href="${url('admin/trade-accounts.html')}">Trade accounts</a>.</p>
    <div class="u-form">${fld('name', 'Full name')}${fld('email', 'Email', 'email')}
      <div class="fld"><label for="f-role">Role</label><select class="in" id="f-role" name="role">${s.roles.map((r) => `<option${r.id === inv.role ? ' selected' : ''}>${esc(r.id)}</option>`).join('')}</select></div></div>
    <div style="margin-top:16px"><button type="button" class="btn btn-primary btn-block" data-action="invite">${icon('mail', 18)}Send invite</button></div>
  </section>`;
}

function render() {
  if (!allowed) return;
  const s = getState();
  const t = U.userTiles(s);
  patch(root, `<div class="pg-head"><div><h1 class="d page-title">Users</h1>
      <div class="pg-sub">Everyone who works in the admin, with one role each. Starts as one person and grows as the business does.</div></div>
      ${canInvite() ? `<div class="acts"><button type="button" class="btn btn-primary btn-sm" data-action="goinvite">${icon('plus', 16)}Invite a user</button></div>` : ''}</div>
    <div class="stiles">${tile('users', 'Staff users', t.staff, `${t.active} active, ${t.invited} invited`)}${tile('clock', 'Active today', t.today, 'Signed in since midnight')}${tile('shield', 'Two-step sign-in', `${t.twoStepOn} of ${t.twoStepOf}`, 'Active users with it on')}${tile('key', 'Roles in use', t.rolesInUse, `Of ${t.roles} available`)}</div>
    <div class="u-cols"><div class="card u-list" id="a11-list">${tableHtml(s)}</div>
      <div class="u-side">${panelHtml(s)}${inviteHtml(s)}</div></div>`);
}

function save(fn) { const r = write(fn); return r; }

delegate(root, {
  filter(k) { filter = k; session.set('a11-filter', k); render(); },
  edit(id) {
    selId = id; session.set('a11-user', id); draft = null; panelMsg = ''; render();
    const p = document.getElementById('a11-panel');
    if (p && window.innerWidth < 1100) p.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (p) p.focus({ preventScroll: true });
  },
  flag(k) { draft[k] = !draft[k]; render(); },
  save() {
    const s = getState(); const u = selected(s);
    const r = save((st) => {
      const res = U.updateUser(st, u.id, draft);
      if (res.error || !res.changes.length) return { result: res };
      return { result: res, audit: audit(`Changed ${u.name}`, res.changes.join(', ')) };
    });
    if (r.error) { panelMsg = r.error; render(); return; }
    panelMsg = ''; draft = null; render();
    toast(r.changes.length ? `Saved. ${u.name}: ${r.changes.join(', ')}.` : 'Nothing to save.');
  },
  reset() {
    const u = selected(getState());
    write(() => ({ audit: audit(u.status === 'Invited' ? `Sent the invite to ${u.name} again` : `Sent a password reset to ${u.name}`, u.email),
      messages: [u.status === 'Invited' ? { to: u.email, channel: 'Email', subject: 'You are invited to the Tyrewow admin', text: `Hi ${u.name.split(/\s+/)[0]}, you have been invited to the Tyrewow admin with the ${u.role} role. Follow the link to set a password: [link]` } : U.resetPasswordMessage(u)] }));
    toast(`Email sent to ${u.email}. See the Outbox.`);
  },
  async disable() {
    const u = selected(getState());
    const ok = await confirmModal({ title: `Disable ${u.name}?`, text: `${u.name} can no longer sign in to the admin or the driver app. Their name stays on past orders and in the Audit log. You can enable them again later.`, ok: 'Disable user', danger: true });
    if (!ok) return;
    const r = write((st) => { const res = U.setDisabled(st, u.id, true, st.persons.admin); return res.error ? { result: res } : { result: res, audit: audit(`Disabled ${u.name}`, `Role: ${u.role}`) }; });
    panelMsg = r.error || ''; render();
    if (!r.error) toast(`${u.name} is disabled.`);
  },
  enable() {
    const u = selected(getState());
    write((st) => ({ result: U.setDisabled(st, u.id, false), audit: audit(`Enabled ${u.name}`, `Role: ${u.role}`) }));
    panelMsg = ''; render(); toast(`${u.name} can sign in again.`);
  },
  goinvite() { const f = document.getElementById('f-name'); if (f) { document.getElementById('a11-invite').scrollIntoView({ behavior: 'smooth', block: 'center' }); f.focus({ preventScroll: true }); } },
  invite() {
    invErrs = U.inviteErrors(getState(), inv);
    if (Object.keys(invErrs).length) { render(); const k = Object.keys(invErrs)[0]; const el = document.getElementById('f-' + k); if (el) el.focus(); return; }
    const r = write((st) => { const res = U.inviteUser(st, inv); return { result: res, audit: audit(`Invited ${res.user.name}`, `Role: ${res.user.role}`), messages: [res.message] }; });
    Object.assign(inv, { name: '', email: '', role: 'Warehouse' }); session.set('a11-invite', inv);
    selId = r.user.id; session.set('a11-user', selId); draft = null; filter = 'all'; render();
    toast(`Invite sent to ${r.user.email}. See the Outbox.`);
  }
});
root.addEventListener('input', (e) => {
  if (e.target.id === 'a11-q') { q = e.target.value; session.set('a11-q', q); const l = document.getElementById('a11-list'); if (l) patch(l, tableHtml(getState())); return; }
  if (e.target.closest('#a11-invite') && e.target.name) { inv[e.target.name] = e.target.value; session.set('a11-invite', inv); }
});
root.addEventListener('change', (e) => {
  if (e.target.id === 'a11-role') { draft.role = e.target.value; panelMsg = ''; render(); }
  if (e.target.id === 'f-role') { inv.role = e.target.value; session.set('a11-invite', inv); }
});
root.addEventListener('focusout', (e) => {
  const k = e.target.name;
  if (!e.target.closest('#a11-invite') || !k || !(k in invErrs)) return;
  const all = U.inviteErrors(getState(), inv);
  if (all[k]) invErrs[k] = all[k]; else delete invErrs[k];
  syncFieldError(k, invErrs[k]);
});
subscribe(render);
render();
