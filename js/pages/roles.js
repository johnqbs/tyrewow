// A12 Roles and permissions: a role is a set of screens and actions, plus data rules. Changing a role applies
// to everyone who has it: the admin menu and the actions on each screen follow at once (shell-admin.js can()).
// The Owner role is locked so someone can always manage users.
import { boot } from '../boot.js';
import { getState, subscribe, write } from '../store.js';
import { currentStaff, can } from '../ui/shell-admin.js';
import * as U from '../logic/users.js';
import { MODULES } from '../data/seed.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/toast.js';
import { openModal, confirmModal } from '../ui/modal.js';
import { switchBtn } from '../ui/switch.js';
import { plural } from '../ui/format.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
const param = new URLSearchParams(location.search).get('role');
let roleId = param || session.get('a12-role', 'Warehouse');
let draft = session.get('a12-draft', null);
const canEdit = () => can(currentStaff().role, 'users', 'E');
const audit = (what, detail = '') => ({ portal: 'admin', where: 'Users and roles', what, detail });
const keep = () => session.set('a12-draft', draft);

// "Receiving, grading, inventory, packing" reads "Receiving, grading, inventory and packing." in the header.
const sentence = (d) => { const t = /\sand\s/.test(d) ? d : d.replace(/, ([^,]*)$/, ' and $1'); return /[.]$/.test(t) ? t : t + '.'; };

function current(s) {
  let role = U.roleOf(s, roleId);
  if (!role) { role = s.roles.find((r) => r.id === 'Warehouse') || s.roles[0]; roleId = role.id; }
  if (!draft || draft.roleId !== role.id) { draft = Object.assign({ roleId: role.id }, U.roleDraft(role)); keep(); }
  return role;
}
const dirtyLines = (role) => U.roleDiff(role, draft);

function listHtml(s) {
  return s.roles.map((r) => { const n = U.usersWithRole(s, r.id).length;
    return `<button type="button" class="rl-item${r.id === roleId ? ' on' : ''}" aria-pressed="${r.id === roleId}" data-action="pick" data-arg="${esc(r.id)}">
      <span class="rl-top"><strong>${esc(r.id)}</strong><span class="rl-b">${r.locked ? `<span class="badge b-grey">${icon('lock', 13)}Locked</span>` : ''}<span class="badge b-grey">${plural(n, 'user')}</span></span></span>
      <span class="rl-d">${esc(r.desc)}</span></button>`; }).join('');
}

function matrixHtml(role, ed) {
  const locked = !!role.locked;
  const cell = (m, l) => {
    const on = draft.perms[m].includes(l);
    const label = `${U.MODULE_LABELS[m]}: ${U.LETTER_NAMES[l]}`;
    const mark = on ? `<span class="pm-on">${icon('check', 18)}</span>` : '<span class="pm-off">–</span>';
    return ed && !locked
      ? `<td class="c"><button type="button" class="pm" aria-pressed="${on}" aria-label="${esc(label)}" data-action="perm" data-arg="${m}:${l}">${mark}</button></td>`
      : `<td class="c"><span class="pm" role="img" aria-label="${esc(label)}: ${on ? 'yes' : 'no'}">${mark}</span></td>`;
  };
  return `<div class="hscroll"><table class="t pm-table"><thead><tr><th>Module</th>${U.LETTERS.map((l) => `<th class="c">${U.LETTER_NAMES[l]}</th>`).join('')}</tr></thead>
    <tbody>${MODULES.map((m) => `<tr><td><strong>${esc(U.MODULE_LABELS[m])}</strong></td>${U.LETTERS.map((l) => cell(m, l)).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function dataHtml(role, ed) {
  const locked = !!role.locked;
  return `<section class="card pad" aria-labelledby="h-dr" style="margin-top:20px"><h2 class="d" id="h-dr" style="font-size:26px">Data rules for this role</h2>
    <div style="margin-top:6px">${U.DATA_RULES.map((d) => { const on = !!draft.data[d.key];
      const sw = ed && !locked ? switchBtn(on, 'data', d.key, d.label) : `<button type="button" class="sw" role="switch" aria-checked="${on}" aria-label="${esc(d.label)}" disabled><span class="trk" aria-hidden="true"></span></button>`;
      return `<div class="u-sw">${sw}<div class="t"><strong>${esc(d.label)}</strong><div class="h">${esc(d.help(role.id, on))}</div></div></div>`; }).join('')}</div></section>`;
}

function render() {
  if (!allowed) return;
  const s = getState();
  const role = current(s);
  const ed = canEdit();
  const n = U.usersWithRole(s, role.id).length;
  const lines = dirtyLines(role);
  patch(root, `<div class="pg-head"><div><h1 class="d page-title">Roles and permissions</h1>
      <div class="pg-sub">A role is a set of screens and actions. Each user has one role. Change a role here and it applies to everyone who has it.</div></div></div>
    <div class="tipbox">${icon('info', 18)}<span><strong>Start simple.</strong> One person can hold the Owner role and do everything. Add the other roles when the first helper joins. The Owner role is locked so someone can always manage users.</span></div>
    <div class="rl-cols"><section class="card pad rl-list" aria-labelledby="h-roles">
        <div class="rl-head"><h2 class="d" id="h-roles" style="font-size:26px">Roles</h2>${ed ? `<button type="button" class="btn btn-ghost btn-sm" data-action="newrole">${icon('plus', 16)}New role</button>` : ''}</div>
        <div class="rl-items" role="group" aria-label="Roles">${listHtml(s)}</div></section>
      <div class="rl-main"><section class="card" aria-labelledby="h-role">
        <div class="rl-rh"><div><h2 class="d" id="h-role" style="font-size:30px">${esc(role.id)}</h2><div class="mini2" style="margin-top:4px">${esc(sentence(role.desc))} ${esc(plural(n, 'user'))}.</div></div>
          ${ed && !role.locked ? `<div class="acts">${lines.length ? `<span class="rl-dirty" role="status">${plural(lines.length, 'unsaved change')}</span>` : ''}<button type="button" class="btn btn-ghost btn-sm" data-action="copy">Copy from another role</button>
            <button type="button" class="btn btn-primary btn-sm" data-action="save">${icon('check', 16)}Save role</button></div>` : role.locked ? `<span class="badge b-grey" style="align-self:center">${icon('lock', 13)}Locked: everything, always</span>` : ''}</div>
        ${matrixHtml(role, ed)}</section>
        ${dataHtml(role, ed)}</div></div>`);
}

async function leaveDraft() {
  const role = U.roleOf(getState(), draft && draft.roleId);
  if (!role || !dirtyLines(role).length) return true;
  return confirmModal({ title: 'Discard unsaved changes?', text: `${role.id} has ${plural(dirtyLines(role).length, 'unsaved change')}. They are lost if you open another role.`, ok: 'Discard changes', danger: true });
}

delegate(root, {
  async pick(id) {
    if (id === roleId) return;
    if (!(await leaveDraft())) return;
    roleId = id; session.set('a12-role', id); draft = null; history.replaceState(null, '', location.pathname); render();
  },
  perm(arg) { const [m, l] = arg.split(':'); U.togglePerm(draft, m, l); keep(); render(); },
  data(k) { draft.data[k] = !draft.data[k]; keep(); render(); },
  copy() {
    const s = getState();
    const others = s.roles.filter((r) => r.id !== roleId);
    const m = openModal({ title: 'Copy from another role', sub: `${roleId} gets the same screens, actions and data rules. Nothing is saved until you press Save role.`,
      body: `<div class="fld"><label for="cp-from">Copy from</label><select class="in" id="cp-from">${others.map((r) => `<option>${esc(r.id)}</option>`).join('')}</select></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Copy', cls: 'btn-primary', onClick: (close) => {
        const from = U.roleOf(getState(), m.el.querySelector('#cp-from').value);
        draft = Object.assign({ roleId }, U.roleDraft(from)); keep(); close(); render();
        toast(`Copied from ${from.id}. Press Save role to keep it.`);
      } }] });
  },
  save() {
    const role = current(getState());
    const lines = dirtyLines(role);
    if (!lines.length) { toast('No changes to save.'); return; }
    const r = write((st) => { const res = U.saveRole(st, roleId, draft); return res.error ? { result: res } : { result: res, audit: audit(`Changed the ${roleId} role`, res.changes.join('; ')) }; });
    if (r.error) { toast(r.error); return; }
    draft = null; render();
    toast(`${roleId} saved. It applies to ${plural(U.usersWithRole(getState(), roleId).length, 'user')} at once.`);
  },
  newrole() {
    const s = getState();
    const m = openModal({ title: 'New role', sub: 'Give it a name, then choose its screens and actions.',
      body: `<div class="u-form"><div class="fld"><label for="f-rname">Name</label><input class="in" id="f-rname" type="text" autocomplete="off"><span class="err" id="e-rname" hidden></span></div>
        <div class="fld"><label for="f-rdesc">What it is for</label><input class="in" id="f-rdesc" type="text" autocomplete="off"></div>
        <div class="fld"><label for="f-rfrom">Start from</label><select class="in" id="f-rfrom"><option value="">Nothing (no screens)</option>${s.roles.filter((r) => !r.locked).map((r) => `<option>${esc(r.id)}</option>`).join('')}</select></div></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Add role', cls: 'btn-primary', onClick: (close) => {
        const v = { name: m.el.querySelector('#f-rname').value, desc: m.el.querySelector('#f-rdesc').value, copyFrom: m.el.querySelector('#f-rfrom').value };
        const errs = U.newRoleErrors(getState(), v);
        const e = m.el.querySelector('#e-rname');
        if (errs.name) { e.hidden = false; e.textContent = errs.name; m.el.querySelector('#f-rname').setAttribute('aria-invalid', 'true'); m.el.querySelector('#f-rname').focus(); return; }
        const r = write((st) => { const res = U.createRole(st, v); return { result: res, audit: audit(`Added the ${res.role.id} role`, v.copyFrom ? `Copied from ${v.copyFrom}` : 'No screens yet') }; });
        close(); roleId = r.role.id; session.set('a12-role', roleId); draft = null; render();
        toast(`${r.role.id} added. Choose its screens, then assign it on Users.`);
      } }] });
    m.el.querySelector('#f-rname').setAttribute('aria-describedby', 'e-rname');
  }
});
subscribe(render);
render();
