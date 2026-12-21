// The one shared demo state, kept in localStorage under "tyrewow-demo-v1".
// Every page reads it on load and listens for the storage event, so two open tabs stay in sync.
// All writes go through the functions here; each write records an audit entry and any simulated message.
import { buildSeed, SEED_VERSION } from './data/seed.js';
import { tick } from './logic/tick.js';

export const KEY = 'tyrewow-demo-v1';
let state = null;
const listeners = new Set();

// localStorage can be missing or refuse writes (private windows, sandboxed previews):
// the demo then runs from memory for this page only.
let memory = null;
function storageGet() { try { return localStorage.getItem(KEY); } catch (e) { return memory; } }
function storageSet(v) { try { localStorage.setItem(KEY, v); } catch (e) { memory = v; } }

function read() {
  try {
    const s = JSON.parse(storageGet() || 'null');
    if (s && s.version === SEED_VERSION) return s;
  } catch (e) { /* unreadable state: fall back to the seed */ }
  return null;
}
function fresh() {
  const s = buildSeed();
  s.anchor = Date.now(); // real time at which the demo clock read s.now
  return s;
}
function save() { storageSet(JSON.stringify(state)); }

export function getState() {
  if (!state) {
    state = read();
    if (!state) { state = fresh(); save(); }
  }
  return state;
}

// Demo clock: starts at the seed time and runs in real seconds; demo tools can move it forward.
export function now() {
  const s = getState();
  return s.now + (Date.now() - s.anchor);
}

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function notify() { listeners.forEach((fn) => fn(state)); }

window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  state = read() || fresh();
  notify();
});

// Who is acting, for audit entries.
export function actor(portal) {
  const s = getState();
  const id = s.persons[portal];
  if (portal === 'admin') { const u = s.staff.find((x) => x.id === id); return u ? u.name : 'Staff'; }
  if (portal === 'driver') { const u = s.staff.find((x) => x.id === id); return u ? u.name : 'Driver'; }
  if (portal === 'trade') { const a = s.tradeAccounts.find((x) => x.id === id); return a ? a.name : 'Trade account'; }
  if (portal === 'site') { const c = s.customers.find((x) => x.id === id); return c ? c.first + ' ' + c.last : 'Guest'; }
  return 'Demo';
}

/**
 * The single write path. `fn(state)` changes the state in place and may return
 * { audit: {portal, what, where, detail?, ref?, short?}, messages: [{to, channel, subject, text}], demo: bool }.
 */
export function write(fn) {
  const s = getState();
  const out = fn(s) || {};
  const t = now();
  if (out.audit) {
    const a = out.audit;
    s.audit.unshift(Object.assign({ id: 'AU-' + (s.seq.audit++), at: t, who: a.who || actor(a.portal), portal: a.portal, where: a.where || '', what: a.what, detail: a.detail || '', demo: !!out.demo },
      a.ref ? { ref: a.ref } : {}, a.short ? { short: a.short } : {}));
  }
  (out.messages || []).forEach((m) => s.messages.unshift(Object.assign({ id: 'MSG-' + (s.seq.msg++), at: t }, m)));
  save();
  notify();
  return out.result;
}

// ---------- Demo-level actions used by the control page and the demo bar ----------
// Pages keep their own choices for this tab (a tyre page's selection, a form draft) in sessionStorage. A reset or
// a scenario start clears them, so no page reopens with tyres or drafts from before. The guide's fold stays.
function clearPageState() {
  try { Object.keys(sessionStorage).forEach((k) => { if (k !== 'db-guide-min') sessionStorage.removeItem(k); }); } catch (e) { /* no sessionStorage */ }
}
export function resetDemo() {
  clearPageState();
  const keep = state && state.options ? { presentation: state.options.presentation } : {};
  state = fresh();
  Object.assign(state.options, keep);
  state.audit.unshift({ id: 'AU-' + (state.seq.audit++), at: state.now, who: 'Demo', portal: 'demo', where: 'Control page', what: 'Demo data reset to the seed', demo: true });
  save();
  notify();
}

/** Starts again from the seed and applies fn(state, now): a scenario's starting state (js/demo/scenarios.js). */
export function resetWith(fn, what) {
  clearPageState();
  const keep = state && state.options ? { presentation: state.options.presentation } : {};
  state = fresh();
  Object.assign(state.options, keep);
  fn(state, state.now);
  state.audit.unshift({ id: 'AU-' + (state.seq.audit++), at: state.now, who: 'Demo', portal: 'demo', where: 'Control page', what, demo: true });
  save();
  notify();
}

export function setPerson(portal, id) {
  write((s) => {
    s.persons[portal] = id;
    return { audit: { portal: 'demo', who: 'Demo', where: 'Demo bar', what: `Signed in to the ${portal} portal as ${actor(portal)}` }, demo: true };
  });
}

export function setOption(key, value) {
  write((s) => {
    s.options[key] = value;
    return { audit: { portal: 'demo', who: 'Demo', where: 'Control page', what: `Option "${key}" set to ${value}` }, demo: true };
  });
}

/** A business setting (the same switches as A9), changed from the control page. */
export function setSetting(key, value, label) {
  write((s) => {
    s.settings[key] = value;
    return { audit: { portal: 'demo', who: 'Demo', where: 'Control page', what: `Setting "${label || key}" set to ${value ? 'on' : 'off'}` }, demo: true };
  });
}

export function advanceClock(ms, label) {
  write((s) => {
    s.now += ms;
    return { audit: { portal: 'demo', who: 'Demo', where: 'Demo tools', what: `Clock moved forward ${label}` }, demo: true };
  });
  return refresh();
}

/**
 * Applies every rule that depends on time (holds, stock checks, set-aside deadlines, month end).
 * Pages call it on load and every few seconds; it saves only when something changed.
 */
export function refresh() {
  const s = getState();
  const before = s.lastTick;
  const out = tick(s, now());
  const changed = out.expired.length || out.hidden.length || out.late.length || out.statements.length || out.listed.length || out.messages.length;
  if (!changed) { if (before == null) save(); return out; }
  const t = now();
  const log = (what) => s.audit.unshift({ id: 'AU-' + (s.seq.audit++), at: t, who: 'System', portal: 'system', where: 'Clock', what, demo: false });
  if (out.expired.length) log(`Hold ran out for ${out.expired.length === 1 ? '1 cart' : out.expired.length + ' carts'}; tyres back on sale`);
  if (out.hidden.length) log(`${out.hidden.length} tyres hidden: provider stock check overdue`);
  out.late.forEach((serial) => log(`Not set aside in time: ${serial}`));
  out.statements.forEach((st) => log(`Draft statement made: ${st.id}`));
  if (out.listed.length) log(`Photos processed; on sale now: ${out.listed.join(', ')}`);
  out.messages.forEach((m) => s.messages.unshift(Object.assign({ id: 'MSG-' + (s.seq.msg++), at: t }, m)));
  save();
  notify();
  return out;
}

export function exportState() { return JSON.stringify(getState(), null, 2); }
export function importState(text) {
  const s = JSON.parse(text);
  if (!s || s.version !== SEED_VERSION || !Array.isArray(s.tyres)) throw new Error('This file is not a Tyrewow demo state for this version.');
  s.anchor = Date.now();
  state = s;
  save();
  notify();
}
