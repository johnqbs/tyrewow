// Staff users (A11) and roles and permissions (A12). Each user has one role; a role is a set of screens and
// actions (V view, C create, E edit, A approve, X export) plus data rules. The Owner role is locked so someone
// can always manage users, and the last active Owner cannot lose the role or be disabled.
import { MODULES } from '../data/seed.js';
import { canUseDriverApp } from './driver.js';

export const LETTERS = ['V', 'C', 'E', 'A', 'X'];
export const LETTER_NAMES = { V: 'View', C: 'Create', E: 'Edit', A: 'Approve', X: 'Export' };
// A12 rows, in board order (one per module).
export const MODULE_LABELS = {
  today: 'Today', orders: 'Orders', collections: 'Collections from providers', returns: 'Returns', inventory: 'Inventory',
  receiving: 'Receiving and grading', catalogue: 'Catalogue', trade: 'Trade accounts', partners: 'Partners and payouts',
  statements: 'Provider statements', rules: 'Pricing, Deals and rules', reports: 'Reports', users: 'Users and roles',
  master: 'Master data', settings: 'Settings and templates', audit: 'Audit log'
};
// A12 "Data rules for this role", word for word. help(role) gives the second line for the role on screen.
export const DATA_RULES = [
  { key: 'source', label: 'Can see serial, source point and sourcing date', help: () => 'Back end tyre passport. Needed to receive and grade.' },
  { key: 'money', label: 'Can see prices, margins and payouts', help: (r, on) => (on ? `On for ${r}.` : `Off for ${r}.`) },
  { key: 'contacts', label: 'Can see customer contact details', help: (r, on) => (on ? `On for ${r}.` : `Off for ${r}. Packing slips show the delivery shop only.`) },
  { key: 'locations', label: 'Can see where tyres are kept', help: () => 'Base racks, provider sites and bays. Needed to pick, pack and collect. Never shown to customers.' },
  { key: 'payouts', label: 'Can see provider payouts and statements', help: (r, on) => (on ? `On for ${r}. On for Owner and Finance.` : `Off for ${r}. On for Owner and Finance.`) },
  { key: 'driverApp', label: 'Can use the driver app on a phone', help: () => 'Sourcing, listing at provider sites and collections. Only the Driver role has it on by default.' }
];
// A11 badge colours, from the board.
export const ROLE_BADGE = { Owner: 'b-navy', Operations: 'b-blue', Warehouse: 'b-blue', Driver: 'b-grey', Support: 'b-blue', Finance: 'b-green', 'Read-only': 'b-grey' };
export const USER_FILTERS = [['all', 'All'], ['Active', 'Active'], ['Invited', 'Invited'], ['Disabled', 'Disabled']];

const str = (v) => String(v == null ? '' : v).trim();
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(str(v));
export const initialsOf = (name) => str(name).split(/\s+/).filter(Boolean).map((w) => w.replace(/[^A-Za-z]/g, '').charAt(0)).filter(Boolean).slice(0, 2).join('').toUpperCase() || '?';
export const roleOf = (state, id) => state.roles.find((r) => r.id === id) || null;
export const usersWithRole = (state, roleId) => state.staff.filter((u) => u.role === roleId && u.status !== 'Disabled');
const activeOwners = (state) => state.staff.filter((u) => u.role === 'Owner' && u.status === 'Active');

/** The A11 switches for one user. Driver app and daily emails default from the role until set on A11. */
export function userFlags(state, u) {
  return {
    twoStep: !!u.twoStep,
    driverApp: canUseDriverApp(state, Object.assign({}, u, { status: 'Active' })),
    dailyEmails: typeof u.dailyEmails === 'boolean' ? u.dailyEmails : u.role !== 'Driver' && u.role !== 'Read-only'
  };
}

/** A11 tiles: staff users, active today, two-step among active users, roles in use. */
export function userTiles(state) {
  const live = state.staff.filter((u) => u.status !== 'Disabled');
  const active = state.staff.filter((u) => u.status === 'Active');
  const invited = state.staff.filter((u) => u.status === 'Invited');
  return {
    staff: live.length, active: active.length, invited: invited.length,
    today: active.filter((u) => /^Today/.test(u.lastActive || '')).length,
    twoStepOn: active.filter((u) => u.twoStep).length, twoStepOf: active.length,
    rolesInUse: new Set(live.map((u) => u.role)).size, roles: state.roles.length
  };
}
export const userCounts = (state) => Object.fromEntries(USER_FILTERS.map(([k]) => [k, k === 'all' ? state.staff.length : state.staff.filter((u) => u.status === k).length]));
export function userRows(state, { filter = 'all', q = '' } = {}) {
  const w = str(q).toLowerCase();
  return state.staff.filter((u) => (filter === 'all' || u.status === filter) && (!w || `${u.name} ${u.email} ${u.role}`.toLowerCase().includes(w)));
}

/** "Send invite" checks. */
export function inviteErrors(state, { name, email, role }) {
  const e = {};
  if (!str(name)) e.name = 'Enter their full name.';
  if (!str(email)) e.email = 'Enter their email address.';
  else if (!isEmail(email)) e.email = 'Enter an email address like name@tyrewow.example.';
  else if (state.staff.some((u) => u.email.toLowerCase() === str(email).toLowerCase())) e.email = 'Someone with this email is already a user.';
  if (!roleOf(state, role)) e.role = 'Choose a role.';
  return e;
}
/** Adds an Invited user and the invitation email. Returns { user, message } or { errors }. */
export function inviteUser(state, { name, email, role }) {
  const errors = inviteErrors(state, { name, email, role });
  if (Object.keys(errors).length) return { errors };
  const base = str(name).toLowerCase().split(/\s+/)[0].replace(/[^a-z0-9]/g, '') || 'user';
  let id = base;
  for (let n = 2; state.staff.some((u) => u.id === id); n++) id = base + '-' + n;
  const user = { id, name: str(name), initials: initialsOf(name), email: str(email), role, status: 'Invited', lastActive: 'Not yet signed in', twoStep: false };
  state.staff.push(user);
  const message = { to: user.email, channel: 'Email', subject: 'You are invited to the Tyrewow admin',
    text: `Hi ${user.name.split(/\s+/)[0]}, you have been invited to the Tyrewow admin with the ${role} role. Follow the link to set a password: [link]` };
  return { user, message };
}

/** Errors that stop a change to a user. */
export function userChangeErrors(state, id, next) {
  const u = state.staff.find((x) => x.id === id);
  if (!u) return 'This user no longer exists.';
  if (!roleOf(state, next.role)) return 'Choose a role.';
  if (u.role === 'Owner' && next.role !== 'Owner' && u.status === 'Active' && activeOwners(state).length === 1) return 'Someone must keep the Owner role, so users can always be managed. Make another user Owner first.';
  return '';
}
/** "Save changes" on the A11 panel. Returns the list of changes (empty if none) or { error }. */
export function updateUser(state, id, next) {
  const error = userChangeErrors(state, id, next);
  if (error) return { error };
  const u = state.staff.find((x) => x.id === id);
  const before = userFlags(state, u);
  const changes = [];
  if (next.role !== u.role) { changes.push(`Role: ${u.role} → ${next.role}`); u.role = next.role; }
  const said = (b) => (b ? 'on' : 'off');
  if (!!next.twoStep !== before.twoStep) { changes.push(`Two-step sign-in ${said(next.twoStep)}`); u.twoStep = !!next.twoStep; }
  if (!!next.driverApp !== before.driverApp) { changes.push(`Driver app ${said(next.driverApp)}`); u.driverApp = !!next.driverApp; }
  if (!!next.dailyEmails !== before.dailyEmails) { changes.push(`Daily task emails ${said(next.dailyEmails)}`); u.dailyEmails = !!next.dailyEmails; }
  return { changes };
}
/** "Disable user" (or enable again). You cannot disable yourself or the last active Owner. */
export function setDisabled(state, id, disabled, meId) {
  const u = state.staff.find((x) => x.id === id);
  if (!u) return { error: 'This user no longer exists.' };
  if (disabled && id === meId) return { error: 'You cannot disable yourself.' };
  if (disabled && u.role === 'Owner' && u.status === 'Active' && activeOwners(state).length === 1) return { error: 'This is the only Owner. Make another user Owner first.' };
  if (disabled) { u.prevStatus = u.status; u.status = 'Disabled'; } else { u.status = u.prevStatus === 'Invited' ? 'Invited' : 'Active'; delete u.prevStatus; }
  return { user: u };
}
export const resetPasswordMessage = (u) => ({ to: u.email, channel: 'Email', subject: 'Reset your Tyrewow admin password', text: `Hi ${u.name.split(/\s+/)[0]}, follow the link to choose a new password: [link]. If you did not ask for this, tell the Owner.` });

// ---------- Roles (A12) ----------
export const roleDraft = (role) => ({ perms: Object.fromEntries(MODULES.map((m) => [m, role.perms[m] || ''])), data: Object.assign({}, role.data) });
export function togglePerm(draft, module, letter) {
  const has = draft.perms[module].includes(letter);
  let set = new Set(draft.perms[module].split(''));
  if (has) {
    set.delete(letter);
    if (letter === 'V') set = new Set(); // no View means nothing else on that screen
  } else {
    set.add(letter);
    set.add('V'); // any action needs the screen
  }
  draft.perms[module] = LETTERS.filter((l) => set.has(l)).join('');
  return draft;
}
/** Plain-language differences between a role and a draft, for the audit log. */
export function roleDiff(role, draft) {
  const out = [];
  MODULES.forEach((m) => {
    const a = role.perms[m] || '', b = draft.perms[m] || '';
    LETTERS.forEach((l) => { if (a.includes(l) !== b.includes(l)) out.push(`${MODULE_LABELS[m]}: ${LETTER_NAMES[l]} ${b.includes(l) ? 'on' : 'off'}`); });
  });
  DATA_RULES.forEach((d) => { if (!!role.data[d.key] !== !!draft.data[d.key]) out.push(`${d.label}: ${draft.data[d.key] ? 'on' : 'off'}`); });
  return out;
}
/** "Save role". The Owner role is locked. Returns the change lines or { error }. */
export function saveRole(state, roleId, draft) {
  const role = roleOf(state, roleId);
  if (!role) return { error: 'This role no longer exists.' };
  if (role.locked) return { error: 'The Owner role is locked so someone can always manage users.' };
  const changes = roleDiff(role, draft);
  role.perms = Object.assign({}, draft.perms);
  role.data = Object.assign({}, draft.data);
  return { changes };
}
export function newRoleErrors(state, { name }) {
  const n = str(name);
  if (!n) return { name: 'Enter a name for the role.' };
  if (state.roles.some((r) => r.id.toLowerCase() === n.toLowerCase())) return { name: 'A role with this name already exists.' };
  return {};
}
/** "New role": starts as a copy of another role (or with nothing), so it can be adjusted. */
export function createRole(state, { name, desc = '', copyFrom = '' }) {
  const errors = newRoleErrors(state, { name });
  if (Object.keys(errors).length) return { errors };
  const from = roleOf(state, copyFrom);
  const role = { id: str(name), desc: str(desc) || (from ? `Starts as a copy of ${from.id}` : 'No screens yet'),
    perms: from ? Object.assign({}, from.perms) : Object.fromEntries(MODULES.map((m) => [m, ''])),
    data: from ? Object.assign({}, from.data) : { source: false, money: false, contacts: false, locations: false, payouts: false, driverApp: false } };
  state.roles.push(role);
  return { role };
}
