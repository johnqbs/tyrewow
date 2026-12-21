// Returns and claims (requirements row 11; C8 "Report a problem"; A10). Fault-free tyres cannot be returned;
// faulty tyres are reviewed with the tyre passport.
import { ordersFor } from './accounts.js';
import { message } from '../data/templates.js';

// The choices on C8, word for word.
export const PROBLEMS = [
  'The tyre is faulty or damaged',
  'It was damaged during delivery',
  'It is not as described in the listing',
  'Problem with the fitting',
  'Something else'
];

/** The C8 choices as set on Master data (A14 "Return reasons"): the active ones, in list order. */
export function problemChoices(state) {
  const l = state.masterLists && state.masterLists['return-reasons'];
  return l && l.length ? l.filter((r) => r.active !== false).map((r) => r.name) : PROBLEMS;
}

/** Orders a customer can report a problem on: their orders (C7), unless cancelled or refunded. */
export const reportableOrders = (state, customerId) => ordersFor(state, customerId).filter((o) => !['Cancelled', 'Refunded'].includes(o.status));

/** A claim from C8 (or the demo tool "Report a faulty tyre"): status New, shown on A10. Returns the claim. */
export function createClaim(state, { orderId, serial, customerId, problem, text = '', photos = 0 }, now) {
  const base = 'CL-' + orderId.replace(/^TW-/, '');
  let id = base;
  for (let n = 2; state.claims.some((c) => c.id === id); n++) id = base + '-' + n;
  const claim = { id, orderId, serial, customerId, reason: problem, text, photos, status: 'New', openedAt: now };
  state.claims.unshift(claim);
  return claim;
}
/**
 * The messages a new claim sends (added 21 Dec 2026): "Problem reported" to the customer and "New claim" to staff.
 * The customer's email names the tyre by model and size, never by where it came from.
 */
export function claimMessages(state, claim) {
  const o = state.orders.find((x) => x.id === claim.orderId) || {};
  const cust = state.customers.find((c) => c.id === (claim.customerId || o.customerId)) || o.contact || {};
  const t = tyreOf(state, claim.serial);
  const m = modelOf(state, t);
  const tyre = m ? `${m.brand} ${m.model} ${m.size} (${claim.serial})` : claim.serial;
  const ref = { claim: claim.id, order: claim.orderId };
  return [
    message(state, 'claim-received', cust.email || cust.first || 'Customer', { customer_name: cust.first || '', order_no: claim.orderId, claim_no: claim.id, tyre }, { ref }),
    message(state, 'claim-new', 'Owner, Support', { customer_name: [cust.first, cust.last].filter(Boolean).join(' '), order_no: claim.orderId, claim_no: claim.id, serial: claim.serial, problem: claim.reason }, { ref })
  ].filter(Boolean);
}

// ---------- A10 review ----------
const tyreOf = (state, serial) => state.tyres.find((t) => t.serial === serial);
const modelOf = (state, t) => (t ? state.catalogue.find((m) => m.id === t.modelId) : null);

/** The claim's customer, tyre and order, as A10 shows them. */
export function claimInfo(state, c) {
  const o = state.orders.find((x) => x.id === c.orderId) || null;
  const cust = state.customers.find((x) => x.id === c.customerId) || (o && o.contact) || {};
  const t = c.serial ? tyreOf(state, c.serial) : null;
  const m = modelOf(state, t);
  const n = o ? o.lines.length : 0;
  const k = o && c.serial ? o.lines.findIndex((l) => l.serial === c.serial) + 1 : 0;
  return { order: o, customer: cust, tyre: t, model: m, modelName: m ? `${m.brand} ${m.model}` : c.model || 'Tyre', n, k };
}

/** The tyre passport (admin only): grade, tread and owner at listing, where it came from and who fitted it. */
export function passport(state, c, fmt) {
  const { order, tyre: t, model: m } = claimInfo(state, c);
  if (!t) return [['Serial', '[from the order record]'], ['Tyre', c.model || '[from the order record]'], ['Order', c.orderId + ' (before this demo data starts)']];
  const p = state.providers.find((x) => x.id === t.providerId);
  const shop = order && order.delivery && order.delivery.shopId ? state.shops.find((s) => s.id === order.delivery.shopId) : null;
  return [
    ['Serial', t.serial],
    ['Tyre', `${m.brand} ${m.model}, ${m.width}/${m.profile}R${m.rim} · Made ${t.year}`],
    ['Grade at listing', `${t.grade} (staff only)`],
    ['Tread depth at listing', `${Number(t.tread).toFixed(1)} mm`],
    ['Owner', t.owner === 'consignment' ? `Consignment: ${p ? p.name : 'provider'}` : 'Tyrewow (bought)'],
    ['Supplied from', t.owner === 'consignment' && p ? `${p.name}, ${t.bay}${t.collectedAt ? ' · collected ' + fmt(t.collectedAt) : ''}` : `Base, ${t.bay}`],
    ['Sourced', fmt(t.sourcedAt, true)],
    ['Photos at listing', `4 on file${t.collectedAt ? ', plus the collection scan' : ''}`],
    ['Fitted by', shop ? shop.name : order && order.delivery.type === 'address' ? 'Delivered to the customer' : '–']
  ];
}

export const CLAIM_BADGE = { 'New': 'b-amber', 'Awaiting photos': 'b-grey', 'Awaiting return': 'b-blue', 'Approved': 'b-green', 'Closed': 'b-green' };

/** The deduction for a faulty consignment tyre goes on the provider's next statement, if the agreement says so (A9). */
function chargeProvider(state, t, now, fmt) {
  if (!t || t.owner !== 'consignment' || !state.settings.chargeFaultyToProvider) return null;
  const adj = { serial: t.serial, reason: `Faulty tyre returned by a customer on ${fmt(now)}. Charged back as the agreement says.`, amount: null, claim: true };
  const st = state.statements.filter((s) => s.providerId === t.providerId && s.status === 'Draft').sort((a, b) => (a.month < b.month ? 1 : -1))[0];
  if (st) { st.adjustments.push(adj); return st; }
  state.pendingAdjustments = state.pendingAdjustments || [];
  state.pendingAdjustments.push(Object.assign({ providerId: t.providerId, at: now }, adj));
  return { id: null, pending: true };
}

/**
 * Staff decide a claim. decision: 'replace' | 'refund' | 'send-back' | 'decline'.
 * Returns { claim, statement, status } so the page can say what happened.
 */
export function decideClaim(state, id, decision, now, fmt) {
  const c = state.claims.find((x) => x.id === id);
  if (!c) return null;
  const t = c.serial ? tyreOf(state, c.serial) : null;
  let statement = null;
  if (decision === 'replace' || decision === 'refund') {
    c.status = 'Approved';
    c.outcome = decision === 'replace' ? 'Approved. A replacement tyre is sent.' : 'Approved. The tyre is refunded.';
    if (t) t.status = 'returned';
    statement = chargeProvider(state, t, now, fmt);
  } else if (decision === 'send-back') {
    c.status = 'Awaiting return';
    c.outcome = 'The customer is asked to send the tyre back for checking.';
  } else if (decision === 'decline') {
    c.status = 'Closed';
    c.outcome = 'Declined. Fault-free tyre.';
  }
  c.decidedAt = now;
  return { claim: c, statement };
}
