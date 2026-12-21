// Demo tools (BRIEF.md "Demo tools"): they stand in for time passing, other customers, banks and providers, so
// every branch can be shown on demand. Each one writes an audit entry marked "demo" and returns the toast text.
// The state changes themselves are in js/demo/actions.js (tested in tests.html).
import { write, now, advanceClock, resetDemo, exportState, importState } from '../store.js';
import { expireNow, cartOf } from '../logic/cart.js';
import { PAYMENT_OUTCOMES } from '../logic/checkout.js';
import { dayTime } from '../ui/format.js';
import * as A from './actions.js';
import { notFoundMessage } from '../logic/providers.js';
import { claimMessages } from '../logic/claims.js';

const demo = (what, detail = '') => ({ audit: { portal: 'demo', who: 'Demo', where: 'Demo tools', what, detail }, demo: true });
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** Clock: moves the demo clock and says what happened on the way. */
export function moveClock(step) {
  const [, label] = A.CLOCK_STEPS.find(([k]) => k === step) || [step, step];
  const t = now();
  const out = advanceClock(A.clockTarget(t, step) - t, label.replace(/^\+/, ''));
  const said = [`Clock moved to ${dayTime(now())}.`];
  if (out.expired.length) said.push(`${plural(out.expired.length, 'hold')} ran out.`);
  if (out.late.length) said.push(`${plural(out.late.length, 'tyre')} not set aside in time.`);
  if (out.hidden.length) said.push(`${plural(out.hidden.length, 'tyre')} hidden: stock check overdue.`);
  if (out.statements.length) said.push(`${plural(out.statements.length, 'draft statement')} made.`);
  return said.join(' ');
}

/** Stock: a tyre is sold to another customer. */
export function sellToSomeoneElse(serial, myKey) {
  const t = write((s) => { const r = A.sellTyre(s, serial, now(), myKey); return r ? Object.assign({ result: r }, demo(`Sold ${serial} to someone else`)) : { result: null }; });
  return t ? `${serial} is sold to someone else.` : `${serial} cannot be sold now.`;
}

/** Stock: ends the current cart's hold at once. */
export function expireMyHold(key) {
  const ok = write((s) => {
    const c = cartOf(s, key);
    if (!c || c.status !== 'held') return { result: false };
    expireNow(s, key, now());
    return Object.assign({ result: true }, demo(`Hold ended for the ${key === 'guest' ? 'guest' : key} cart`));
  });
  return ok ? 'Your hold has run out. The tyres are back on sale.' : 'There is no held cart to expire.';
}

/** Stock: the hold ends and one held tyre sells to someone else, so the next best match is offered (S8). */
export function expireAndSellTool(key) {
  const serial = write((s) => { const r = A.expireAndSell(s, key, now()); return r ? Object.assign({ result: r }, demo(`Hold ended for the ${key === 'guest' ? 'guest' : key} cart and ${r} sold to someone else`)) : { result: null }; });
  return serial ? `Your hold has run out and ${serial} was sold to someone else.` : 'There is no held cart to expire.';
}

/** Payment: the outcome of the next Pay press, then back to success. */
export function setNextPayment(value) {
  const label = (PAYMENT_OUTCOMES.find(([v]) => v === value) || [value, value])[1];
  write((s) => { s.nextPayment = value; return demo(`Next payment set to ${label}`); });
  return `The next payment will be: ${label}.`;
}

/** Providers: a sold tyre at a provider site becomes Not found. */
export function cannotFindTool(serial) {
  const o = write((s) => { const r = A.providerCannotFind(s, serial, now()); const m = r && notFoundMessage(s, serial); return r ? Object.assign({ result: r, messages: m ? [m] : [] }, demo(`Provider could not find ${serial}`)) : { result: null }; });
  return o ? `${serial} is not found. Today and Orders show the exception.` : `${serial} cannot be marked not found.`;
}

/** Providers: the provider's stock check is overdue, so its unsold tyres are hidden. */
export function overdueTool(providerId) {
  const hidden = write((s) => {
    const p = s.providers.find((x) => x.id === providerId);
    const r = A.makeCheckOverdue(s, providerId, now());
    return r ? Object.assign({ result: r }, demo(`Stock check made overdue for ${p.name}`, plural(r.length, 'tyre') + ' hidden')) : { result: null };
  });
  return hidden ? `The stock check is overdue. ${plural(hidden.length, 'tyre')} hidden from the shop.` : 'No provider was chosen.';
}

/** Customers: a claim on a delivered order, as if sent from C8. */
export function faultyTool(pick) {
  const [orderId, serial] = String(pick).split('|');
  const c = write((s) => { const r = A.reportFaulty(s, orderId, serial, now()); return r ? Object.assign({ result: r, messages: claimMessages(s, r) }, demo(`Faulty tyre reported on ${orderId}`, `Claim ${r.id} · ${serial}`)) : { result: null }; });
  return c ? `Claim ${c.id} is open on Returns and claims.` : 'No delivered order to report on.';
}

/** Trade: every pending application approved with the roles it asked for, and the applicants emailed. */
export function approveAllTool() {
  const done = write((s) => {
    const r = A.approveAll(s, now());
    return Object.assign({ result: r, messages: r.flatMap((x) => x.messages) }, r.length ? demo('Approved all trade applications', r.map((x) => x.app.business).join(', ')) : {});
  });
  return done.length ? `${plural(done.length, 'application')} approved: ${done.map((x) => x.account.name).join(', ')}.` : 'There are no applications waiting.';
}

/** Data: the state as a JSON file, and loading one back. */
export const stateJson = () => exportState();
export function loadStateFile(text) { importState(text); return 'The demo state is loaded.'; }
export function resetAll() { resetDemo(); return 'Demo data reset to the sample data.'; }
