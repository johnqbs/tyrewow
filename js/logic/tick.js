// What happens as the demo clock passes each point (BRIEF.md "Demo tools: Clock"):
// holds expire, stock checks go late, set-aside deadlines pass and month-end statements are made.
import { expireHolds } from './cart.js';
import { applyStockChecks, lateSetAsides, makeStatements, monthKey, stockCheckDue } from './providers.js';
import { message } from '../data/templates.js';
import { time, dayShort, plural } from '../ui/format.js';
import { DAY } from './time.js';

/** Runs every rule that depends on time. Returns what changed, for toasts and the audit log. */
export function tick(state, now) {
  const out = { expired: expireHolds(state, now), hidden: applyStockChecks(state, now), late: [], statements: [], messages: [], listed: [] };
  // Driver app "List at this site": on sale once the photos are processed (a few seconds).
  state.tyres.forEach((t) => { if (t.status === 'processing' && t.processingUntil <= now) { t.status = 'available'; delete t.processingUntil; out.listed.push(t.serial); } });
  // Not set aside in time: one staff alert per tyre (A1, A15 "Not set aside in time")
  lateSetAsides(state, now).forEach((t) => {
    if (t.lateAlerted) return;
    t.lateAlerted = true;
    const p = state.providers.find((x) => x.id === t.providerId);
    out.late.push(t.serial);
    const m = message(state, 'not-set-aside', 'Owner, Operations', { order_no: t.orderId, provider_name: p ? p.name : '', serial: t.serial, deadline: time(t.setAsideBy) + ', ' + dayShort(t.setAsideBy) });
    if (m) out.messages.push(m);
  });
  stockCheckMessages(state, now).forEach((m) => out.messages.push(m));
  reinspectionMessages(state, now).forEach((m) => out.messages.push(m));
  // Month end: statements for the month that just ended
  const last = state.lastTick || now;
  if (monthKey(last) !== monthKey(now)) out.statements = makeStatements(state, monthKey(last));
  state.lastTick = now;
  return out;
}

/**
 * Stock checks (added 21 Dec 2026): "Stock check due" to the provider 2 days before the check is due and again
 * when it is late, and "Stock check overdue" to staff when it is late. Once per check period.
 */
export function stockCheckMessages(state, now) {
  const out = [];
  state.providers.forEach((p) => {
    if (p.active === false) return;
    const due = stockCheckDue(state, p);
    const wants = !(p.prefs && p.prefs.remindCheck === false);
    const to = p.name;
    if (now >= due - 2 * DAY && p.checkReminded !== due) {
      p.checkReminded = due;
      const m = wants && message(state, 'stock-check', to, { due: dayShort(due), provider_name: p.name }, { ref: { provider: p.id }, mobile: p.contact && p.contact.mobile });
      if (m && now < due) out.push(m);
    }
    if (now >= due && p.overdueAlerted !== due) {
      p.overdueAlerted = due;
      const hidden = state.tyres.filter((t) => t.providerId === p.id && t.status === 'hidden').length;
      const again = wants && message(state, 'stock-check', to, { due: 'today', provider_name: p.name }, { ref: { provider: p.id }, mobile: p.contact && p.contact.mobile });
      const staff = message(state, 'stock-check-overdue', 'Owner, Operations', { provider_name: p.name, due: dayShort(p.lastCheck), count: plural(hidden, 'tyre') }, { ref: { provider: p.id } });
      [again, staff].forEach((m) => { if (m) out.push(m); });
    }
  });
  return out;
}

/** Re-inspection (added 21 Dec 2026): one staff email per provider when tyres listed there pass the age in A9. */
export function reinspectionMessages(state, now) {
  const limit = state.settings.reinspectDays * DAY;
  const by = {};
  state.tyres.filter((t) => t.location === 'site' && t.status === 'available' && t.listedAt && now - t.listedAt > limit && !t.reinspectAlerted)
    .forEach((t) => { t.reinspectAlerted = true; (by[t.providerId] = by[t.providerId] || []).push(t.serial); });
  return Object.entries(by).map(([pid, serials]) => {
    const p = state.providers.find((x) => x.id === pid);
    return message(state, 'reinspection-due', 'Owner, Operations', { provider_name: p ? p.name : '', count: plural(serials.length, 'tyre'), days: String(state.settings.reinspectDays) }, { ref: { provider: pid, serials } });
  }).filter(Boolean);
}
