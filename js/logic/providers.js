// Provider stock, set-aside, collections, stock checks and statements
// (BRIEF.md "Business logic 7"; requirements 18 Dec; A1, A5, A7, T6, driver app A2).
import { orderById, firstRunDayFrom, setAsideDeadline } from './orders.js';
import { addWorkingDays, addDays, nz, DAY, fromNZ } from './time.js';
import { message } from '../data/templates.js';
import { dayShort } from '../ui/format.js';

const tyre = (state, serial) => state.tyres.find((t) => t.serial === serial);

// Run ids follow the board (RUN-2026-46 is the Thursday 13 Nov run): display year and ISO week; Tuesday runs end in -TUE.
function runId(p) {
  const d = new Date(Date.UTC(p.y, p.m - 1, p.d));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const week = Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  return `RUN-${p.y + 1}-${String(week).padStart(2, '0')}${p.wd === 2 ? '-TUE' : ''}`;
}

/** The collection run on a given day, made if there is none yet. */
export function runOn(state, day) {
  const p = nz(day);
  let run = state.runs.find((r) => { const q = nz(r.day); return q.y === p.y && q.m === p.m && q.d === p.d; });
  if (!run) {
    run = { id: runId(p), day: fromNZ(p.y, p.m, p.d, 8), driver: 'tama', stops: [] };
    state.runs.push(run);
  }
  return run;
}
/** The run a sold provider tyre is planned on: the first Tuesday or Thursday run at least 2 working days after the sale. */
export function runFor(state, soldAt) {
  return runOn(state, firstRunDayFrom(addWorkingDays(soldAt, 2)));
}
/** A sold provider tyre goes on its planned run at once, so the run sheet and driver app show it before it is set aside. */
export function planCollection(state, serial, soldAt) {
  if (state.runs.some((r) => r.stops.includes(serial))) return null;
  const run = runFor(state, soldAt);
  run.stops.push(serial);
  return run;
}
export const runOf = (state, serial) => state.runs.find((r) => r.stops.includes(serial)) || null;

/** All provider tyres in an order set aside, collected... gives the order its status (A5). */
function syncOrderStatus(state, order) {
  if (!order || order.exception) return;
  const prov = order.lines.filter((l) => l.source !== 'base' && !l.refunded).map((l) => tyre(state, l.serial));
  if (!prov.length) return;
  if (prov.every((t) => ['collected', 'packed', 'dispatched', 'delivered', 'fitted'].includes(t.status))) { if (['Awaiting provider', 'Set aside', 'Needs action'].includes(order.status)) order.status = 'Collected'; }
  else if (prov.every((t) => t.status === 'set-aside' || t.status === 'collected')) { if (['Awaiting provider', 'Needs action'].includes(order.status)) order.status = 'Set aside'; }
}

/** T6 "Set aside": the tyre joins the next collection run (A1 run sheet, driver app Collections). */
export function setAside(state, serial, now) {
  const t = tyre(state, serial);
  if (!t || t.status !== 'awaiting-provider') return null;
  t.status = 'set-aside';
  t.setAsideAt = now;
  const run = runOf(state, serial) || runFor(state, t.soldAt || now);
  if (!run.stops.includes(serial)) run.stops.push(serial);
  const o = orderById(state, t.orderId);
  if (o) { o.events.push({ at: now, what: 'Provider set aside ' + serial }); syncOrderStatus(state, o); }
  return run;
}

/** T6 "Cannot find it": Not found, an exception on A1 and A5, and a mark on the provider's reliability record. */
export function cannotFind(state, serial, now) {
  const t = tyre(state, serial);
  if (!t) return null;
  t.status = 'not-found';
  t.notFoundAt = now;
  const p = state.providers.find((x) => x.id === t.providerId);
  if (p) p.reliability.notFound++;
  const o = orderById(state, t.orderId);
  if (o) {
    const replacement = replacementFor(state, t);
    o.exception = { type: 'not-found', serial, providerId: t.providerId, replacement: replacement ? replacement.serial : null, at: now };
    o.status = 'Needs action';
    o.events.push({ at: now, what: `${p ? p.name : 'Provider'} could not find ${serial}` });
  }
  return o;
}

/** Staff alert for "Cannot find it" (A15 "Tyre not found at a provider", added 21 Dec 2026). */
export function notFoundMessage(state, serial) {
  const t = tyre(state, serial);
  const p = t ? state.providers.find((x) => x.id === t.providerId) : null;
  return message(state, 'tyre-not-found', 'Owner, Operations', { provider_name: p ? p.name : '', serial, order_no: t && t.orderId ? t.orderId : '' }, { ref: { order: t && t.orderId, serials: [serial], provider: p && p.id } });
}

/** Next best match for a missing tyre: same model first, from the base first. */
export function replacementFor(state, missing) {
  const m = state.catalogue.find((x) => x.id === missing.modelId);
  const same = state.tyres.filter((t) => t.status === 'available' && t.serial !== missing.serial && state.catalogue.some((c) => c.id === t.modelId && c.width === m.width && c.profile === m.profile && c.rim === m.rim && c.pattern === m.pattern));
  return same.sort((a, b) => (a.modelId === missing.modelId ? 0 : 1) - (b.modelId === missing.modelId ? 0 : 1)
    || (a.location === 'base' ? 0 : 1) - (b.location === 'base' ? 0 : 1)
    || Math.abs(a.tread - missing.tread) - Math.abs(b.tread - missing.tread))[0] || null;
}

/** A5 "Offer replacement": the order shows the new tyre at the same price, so the total stays the same. */
export function useReplacement(state, orderId, now) {
  const o = orderById(state, orderId);
  if (!o || !o.exception) return null;
  const rep = tyre(state, o.exception.replacement);
  if (!rep || rep.status !== 'available') return null;
  const line = o.lines.find((l) => l.serial === o.exception.serial);
  line.replaced = line.serial;
  line.serial = rep.serial;
  line.source = rep.location === 'base' ? 'base' : rep.providerId;
  rep.status = rep.location === 'base' ? 'sold' : 'awaiting-provider';
  rep.orderId = o.id; rep.soldAt = now;
  if (rep.status === 'awaiting-provider') { rep.setAsideBy = setAsideDeadline(state, now); planCollection(state, rep.serial, now); }
  o.events.push({ at: now, what: `Replacement ${rep.serial} offered for ${o.exception.serial}` });
  delete o.exception;
  settleStatus(state, o);
  return rep;
}

/** A5 "Refund this tyre": the line is refunded and removed from what is supplied. */
export function refundLine(state, orderId, serial, now) {
  const o = orderById(state, orderId);
  const line = o.lines.find((l) => l.serial === serial);
  line.refunded = true;
  o.events.push({ at: now, what: `Refunded ${serial}` });
  delete o.exception;
  settleStatus(state, o);
  return line;
}

/** After an exception is resolved, the order's status follows its remaining provider tyres. */
function settleStatus(state, o) {
  const live = o.lines.filter((l) => !l.refunded);
  if (!live.length) { o.status = 'Refunded'; return; }
  const prov = live.filter((l) => l.source !== 'base').map((l) => tyre(state, l.serial) || {});
  if (prov.some((t) => t.status === 'awaiting-provider')) o.status = 'Awaiting provider';
  else if (prov.some((t) => t.status === 'set-aside')) o.status = 'Set aside';
  else if (prov.length) o.status = 'Collected';
  else o.status = 'Paid';
}

/** Tyres still not set aside after the provider's 4 working hours (A1 alert). */
export const lateSetAsides = (state, now) => state.tyres.filter((t) => t.status === 'awaiting-provider' && t.setAsideBy && t.setAsideBy <= now);

/** Driver app Collections: scanning a serial in the run marks it Collected and creates a payout line. */
export function collect(state, runId, serial, now) {
  const run = state.runs.find((r) => r.id === runId);
  const t = tyre(state, serial);
  if (!run || !t || !run.stops.includes(serial) || t.status !== 'set-aside') return { ok: false, wrong: true };
  t.status = 'collected';
  t.collectedAt = now;
  state.payoutLines.push({ providerId: t.providerId, serial, amount: t.payout, at: now });
  const o = orderById(state, t.orderId);
  if (o) { o.events.push({ at: now, what: 'Collected ' + serial }); syncOrderStatus(state, o); }
  return { ok: true, tyre: t };
}

/** "Not as listed": rejected at pickup, no payout, and an exception on the order. */
export function notAsListed(state, serial, reason, now) {
  const t = tyre(state, serial);
  t.status = 'withdrawn';
  t.rejectReason = reason;
  t.rejectedAtPickup = now;
  const o = orderById(state, t.orderId);
  if (o) {
    const rep = replacementFor(state, t);
    o.exception = { type: 'not-as-listed', serial, providerId: t.providerId, reason, replacement: rep ? rep.serial : null, at: now };
    o.status = 'Needs action';
  }
  return o;
}

// ---------- Stock checks (every 14 days, A9) ----------
export const stockCheckDue = (state, p) => p.lastCheck + state.settings.stockCheckDays * DAY;
export const isCheckOverdue = (state, p, now) => stockCheckDue(state, p) <= now;

/** Past the deadline, the provider's unsold tyres become Hidden and leave the shop until confirmed. */
export function applyStockChecks(state, now) {
  const changed = [];
  state.providers.forEach((p) => {
    if (!isCheckOverdue(state, p, now)) return;
    state.tyres.forEach((t) => { if (t.providerId === p.id && t.status === 'available') { t.status = 'hidden'; t.hiddenFor = 'stock-check'; changed.push(t.serial); } });
  });
  return changed;
}
/** T6 "Confirm all still here": hidden tyres return to the shop and the A1 alert clears. */
export function confirmStock(state, providerId, now) {
  const p = state.providers.find((x) => x.id === providerId);
  p.lastCheck = now;
  let n = 0;
  state.tyres.forEach((t) => { if (t.providerId === providerId && t.status === 'hidden') { t.status = 'available'; t.hiddenFor = null; t.confirmedAt = now; n++; } else if (t.providerId === providerId && t.status === 'available') t.confirmedAt = now; });
  return n;
}
export const hiddenSince = (state, p) => stockCheckDue(state, p);

// ---------- Statements (A7, T6) ----------
export const monthKey = (ms) => { const p = nz(ms); return `${p.y + 1}-${String(p.m).padStart(2, '0')}`; }; // display year (see seed.js)
export function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1] + ' ' + y;
}

/** On the 1st of the month, one Draft statement per provider from its payout lines. */
export function makeStatements(state, key) {
  const made = [];
  state.providers.forEach((p) => {
    const id = `ST-${key}-${p.id}`;
    if (state.statements.some((s) => s.id === id)) return;
    const lines = state.payoutLines.filter((l) => l.providerId === p.id && monthKey(l.at) === key);
    const pending = (state.pendingAdjustments || []).filter((a) => a.providerId === p.id);
    if (!lines.length && !pending.length) return;
    const adjustments = pending.map((a) => ({ serial: a.serial, reason: a.reason, amount: a.amount, claim: a.claim }));
    state.pendingAdjustments = (state.pendingAdjustments || []).filter((a) => a.providerId !== p.id);
    const st = { id, providerId: p.id, month: key, status: 'Draft', lines: lines.map((l) => ({ serial: l.serial, payout: l.amount })), adjustments, reference: null };
    state.statements.unshift(st);
    made.push(st);
  });
  return made;
}
export const statementCount = (st) => st.lines.length || st.lineCount || 0;
export function addAdjustment(state, id, adj) { const st = state.statements.find((s) => s.id === id); st.adjustments.push(adj); return st; }
export function approveStatement(state, id, now) {
  const st = state.statements.find((s) => s.id === id);
  st.status = 'Approved'; st.approvedAt = now;
  const p = state.providers.find((x) => x.id === st.providerId);
  return message(state, 'statement', p.name, { provider_name: p.name, month: monthLabel(st.month), status: 'approved', reference_line: '' }, { ref: { statement: st.id, provider: p.id } });
}
export function markPaid(state, id, reference, now) {
  const st = state.statements.find((s) => s.id === id);
  st.status = 'Paid'; st.reference = reference; st.paidAt = now;
  const p = state.providers.find((x) => x.id === st.providerId);
  return message(state, 'statement', p.name, { provider_name: p.name, month: monthLabel(st.month), status: 'paid', reference_line: 'Reference ' + reference + '.' }, { ref: { statement: st.id, provider: p.id } });
}
/** The bank payment file (CSV) for approved statements. Payout amounts stay [payout] until the client sets them. */
export function bankFileCsv(state, ids) {
  const rows = [['Provider', 'Account', 'Month', 'Tyres', 'Amount', 'Reference']];
  ids.forEach((id) => {
    const st = state.statements.find((s) => s.id === id);
    const p = state.providers.find((x) => x.id === st.providerId);
    rows.push([p.name, p.bank ? '••• ' + p.bank : '[bank account]', monthLabel(st.month), statementCount(st), '[amount]', `SET-${st.month}`]);
  });
  return rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
}

/** Days and times for the provider portal (T6). */
export const collectionDayText = (state, soldAt) => dayShort(firstRunDayFrom(addWorkingDays(soldAt, 2)));
export { addDays };
