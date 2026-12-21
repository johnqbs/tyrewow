// Partners (milestone 6): the provider portal (T6), the installer's fitting jobs (T7), statements and
// payouts (A7) and trade accounts with applications (A6). BRIEF.md "Business logic 7" and A6, A7, T6, T7.
import { stockCheckDue, isCheckOverdue, runOf, monthKey, monthLabel, statementCount } from './providers.js';
import { orderById, advanceOrder, orderReadyFrom, shopArrival } from './orders.js';
import { startOfDay, nz, fromNZ, DAY } from './time.js';
import { message } from '../data/templates.js';
import { CLOCK_START } from '../data/seed.js';

const tyreOf = (state, serial) => state.tyres.find((t) => t.serial === serial);
const modelOf = (state, t) => (t ? state.catalogue.find((m) => m.id === t.modelId) : null);
export const sizeOf = (m) => (m ? `${m.width}/${m.profile}R${m.rim}` : '');
export const accountOf = (state, id = state.persons.trade) => state.tradeAccounts.find((a) => a.id === id) || null;
export const providerById = (state, id) => state.providers.find((p) => p.id === id) || null;
export const shopById = (state, id) => state.shops.find((s) => s.id === id) || null;
const firstOfMonth = (ms) => { const p = nz(ms); return fromNZ(p.y, p.m, 1); };
/** The month before the one this time is in, as a statement key (the display year, like monthKey). */
export const lastMonthKey = (now) => monthKey(firstOfMonth(now) - DAY);
export const monthName = (key) => monthLabel(key).split(' ')[0];

// ---------- T6 provider portal ----------
export const DEFAULT_PREFS = { textSold: true, emailStatement: true, remindCheck: true };
export const prefsOf = (p) => Object.assign({}, DEFAULT_PREFS, p.prefs || {});

/** "To set aside": the provider's sold tyres, waiting ones first, then set aside; reported-not-found ones from today. */
export function toSetAside(state, providerId, now) {
  const today = startOfDay(now);
  const rank = { 'awaiting-provider': 0, 'not-found': 1, 'set-aside': 2 };
  return state.tyres.filter((t) => t.providerId === providerId && t.orderId && (
    t.status === 'awaiting-provider' || t.status === 'set-aside' || (t.status === 'not-found' && t.notFoundAt && startOfDay(t.notFoundAt) === today)))
    .sort((a, b) => rank[a.status] - rank[b.status] || (b.soldAt || 0) - (a.soldAt || 0));
}
/** The runs that collect these tyres, earliest first. */
export function collectionDays(state, tyres) {
  const days = new Set();
  tyres.filter((t) => t.status !== 'not-found').forEach((t) => { const r = runOf(state, t.serial); if (r) days.add(startOfDay(r.day)); });
  return Array.from(days).sort((a, b) => a - b);
}
/** "My tyres with Tyrewow": unsold tyres at the provider's site, newest listing first. */
export function siteStock(state, providerId) {
  return state.tyres.filter((t) => t.providerId === providerId && t.location === 'site' && ['available', 'hidden', 'processing'].includes(t.status))
    .sort((a, b) => (b.listedAt || 0) - (a.listedAt || 0) || (a.serial < b.serial ? 1 : -1));
}
export const STOCK_BADGE = { available: ['Listed', 'b-green'], hidden: ['Hidden', 'b-red'], processing: ['Processing photos', 'b-grey'] };

/** Everything T6 shows for one provider. */
export function providerView(state, providerId, now) {
  const p = providerById(state, providerId);
  const sold = toSetAside(state, providerId, now);
  const stock = siteStock(state, providerId);
  const toCollect = sold.filter((t) => t.status !== 'not-found');
  const lastKey = lastMonthKey(now);
  const statements = state.statements.filter((s) => s.providerId === providerId).sort((a, b) => (a.month < b.month ? 1 : -1));
  const last = statements.find((s) => s.month === lastKey) || null;
  return {
    provider: p, sold, stock, toCollect, days: collectionDays(state, toCollect),
    hidden: stock.filter((t) => t.status === 'hidden').length,
    lastKey, lastCount: last ? statementCount(last) : 0, statements,
    due: stockCheckDue(state, p), overdue: isCheckOverdue(state, p, now)
  };
}
/** What the provider sees as a statement's status. */
export function providerStatementStatus(st) {
  if (st.status === 'Paid') return { label: 'Paid', cls: 'b-green', paid: true };
  if (st.status === 'Approved') return { label: 'Approved', cls: 'b-blue' };
  return { label: 'Being checked', cls: 'b-grey' };
}
/** The note under the statements: the latest deduction, in the provider's words. */
export function deductionNote(state, statements) {
  const st = statements.find((s) => s.adjustments.length);
  if (!st) return '';
  const a = st.adjustments[0];
  const what = a.kind === 'faulty' || a.claim ? 'a faulty tyre returned by a customer, as your agreement says' : a.reason.replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase());
  return `The deduction in ${monthName(st.month)} is ${a.serial ? a.serial + ', ' : ''}${what}.`;
}
export const PROVIDER_GONE = ['We sold or used it ourselves', 'It is damaged', 'Something else'];
/** T6 "A tyre is no longer here": off the shop at once; staff see it in A4 as Withdrawn. */
export function noLongerHere(state, serial, reason, now) {
  const t = tyreOf(state, serial);
  if (!t || !['available', 'hidden', 'processing'].includes(t.status)) return null;
  t.status = 'withdrawn';
  t.rejectReason = 'Taken back by the provider: ' + reason;
  t.withdrawnAt = now;
  return t;
}

// ---------- T7 fitting jobs ----------
export const JOB_TABS = [['arriving', 'Arriving'], ['book', 'Book fitting'], ['ready', 'Ready to fit'], ['fitted', 'Fitted']];
export const JOB_BADGE = { arriving: ['Arriving', 'b-blue'], book: ['Book fitting', 'b-amber'], ready: ['Ready to fit', 'b-green'], fitted: ['Fitted', 'b-grey'] };
export function jobStage(o) {
  if (o.status === 'Fitted') return 'fitted';
  if (o.status === 'Delivered to shop') return o.fitting ? 'ready' : 'book';
  return 'arriving';
}
/** Retail orders whose customer chose this shop for fitting: arriving first, then to book, ready, fitted; newest first. */
const STAGE_ORDER = { arriving: 0, book: 1, ready: 2, fitted: 3 };
export function shopJobs(state, shopId) {
  return state.orders.filter((o) => o.kind === 'retail' && o.delivery && o.delivery.type === 'shop' && o.delivery.shopId === shopId && !['Refunded', 'Cancelled'].includes(o.status))
    .sort((a, b) => STAGE_ORDER[jobStage(a)] - STAGE_ORDER[jobStage(b)] || b.placedAt - a.placedAt);
}
const liveLines = (o) => o.lines.filter((l) => !l.refunded);
/** "2 x 195/65R15" (and "1 x 205/55R16, 1 x 195/65R15" for mixed sizes). */
export function jobTyresText(state, o) {
  const by = {};
  liveLines(o).forEach((l) => { const s = sizeOf(modelOf(state, tyreOf(state, l.serial))); by[s] = (by[s] || 0) + 1; });
  return Object.entries(by).map(([s, n]) => `${n} x ${s}`).join(', ');
}
/** The tyres to fit, one line per tyre, and the fitting note (brands and patterns per axle). */
export function tyresToFit(state, o) {
  const tyres = liveLines(o).map((l) => tyreOf(state, l.serial)).filter(Boolean);
  const models = tyres.map((t) => modelOf(state, t) || {});
  const lines = tyres.map((t, i) => `1 x ${models[i].brand} ${models[i].model}, ${t.tread == null ? 'New' : Number(t.tread).toFixed(1) + ' mm'}, Made ${t.year}`);
  const one = (k) => new Set(models.map((m) => m[k])).size <= 1;
  let note = '';
  if (tyres.length > 1) {
    const sizes = new Set(models.map(sizeOf)).size <= 1;
    if (sizes && one('pattern') && one('brand')) note = 'Same size, brand and tread pattern.';
    else if (sizes && one('pattern')) note = 'Same size and tread pattern. Different brands: fit the same brand on each axle.';
    else if (sizes) note = 'Same size. Different tread patterns: fit matching pairs on each axle.';
    else note = 'Different sizes: check the vehicle placard before fitting.';
  }
  return { lines, note };
}
/** When the tyres arrive at the shop: the working day after Ready from (C10, C6 show the same date). */
export const arrivalDay = (state, o) => shopArrival(orderReadyFrom(state, o));
export function shopStats(state, shop, now) {
  const jobs = shopJobs(state, shop.id);
  const month = monthKey(now);
  const fittedNow = jobs.filter((o) => o.fittedAt && monthKey(o.fittedAt) === month).length;
  return {
    arriving: jobs.filter((o) => jobStage(o) === 'arriving').length,
    toFit: jobs.filter((o) => ['book', 'ready'].includes(jobStage(o))).length,
    fitted: (shop.fitted || 0) + fittedNow,
    jobs: (shop.jobs || 0) + jobs.filter((o) => o.placedAt > CLOCK_START).length // seed counts are the month so far; demo orders add to them
  };
}
export function markReceived(state, id, now) {
  const o = orderById(state, id);
  if (!o || jobStage(o) !== 'arriving') return [];
  return advanceOrder(state, id, 'Delivered to shop', now, { receivedAt: now });
}
export function bookFitting(state, id, at, now) {
  const o = orderById(state, id);
  if (!o || o.status !== 'Delivered to shop') return null;
  o.fitting = { at, bookedAt: now };
  o.events.push({ at: now, what: 'Fitting booked' });
  return o;
}
export function markFitted(state, id, now) {
  const o = orderById(state, id);
  if (!o || o.status !== 'Delivered to shop') return [];
  return advanceOrder(state, id, 'Fitted', now, { fittedAt: now });
}

// ---------- A7 partners and payouts ----------
/** Statement months to choose from: every month with statements, newest first, plus the month so far. */
export function statementMonths(state, now) {
  const keys = new Set(state.statements.map((s) => s.month));
  keys.add(monthKey(now));
  return Array.from(keys).sort().reverse();
}
export const defaultMonth = (state, now) => {
  const drafts = state.statements.filter((s) => s.status !== 'Paid').map((s) => s.month).sort().reverse();
  return drafts[0] || lastMonthKey(now);
};
/** A month's statements, most tyres collected first (the A7 board order). */
export const monthStatements = (state, key) => state.statements.filter((x) => x.month === key)
  .sort((a, b) => statementCount(b) - statementCount(a) || state.providers.findIndex((p) => p.id === a.providerId) - state.providers.findIndex((p) => p.id === b.providerId));
export const STATEMENT_BADGE = { Draft: 'b-grey', Approved: 'b-blue', Paid: 'b-green' };
export const adjustmentText = (st) => (st.adjustments.length ? `${st.adjustments.length} ${st.adjustments.length === 1 ? 'deduction' : 'deductions'}` : '–');

export function partnersTiles(state, key, now) {
  const sts = state.statements.filter((s) => s.month === key);
  const sold = state.tyres.filter((t) => t.providerId && ['awaiting-provider', 'set-aside'].includes(t.status));
  const sites = new Set(sold.map((t) => t.providerId));
  const atSites = state.tyres.filter((t) => t.providerId && t.location === 'site' && t.status === 'available').length;
  const hiddenBy = {};
  state.tyres.filter((t) => t.providerId && t.status === 'hidden').forEach((t) => { hiddenBy[t.providerId] = (hiddenBy[t.providerId] || 0) + 1; });
  return {
    toApprove: sts.filter((s) => s.status === 'Draft').length,
    collected: sts.reduce((a, s) => a + statementCount(s), 0),
    sold: sold.length, soldSites: sites.size, atSites,
    hidden: Object.entries(hiddenBy).map(([pid, n]) => ({ provider: providerById(state, pid), n }))
  };
}
/** The line under the statements table: last month's statements and how they were paid. */
export function previousMonthNote(state, key) {
  const [y, m] = key.split('-').map(Number);
  const prev = `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}`;
  const sts = state.statements.filter((s) => s.month === prev);
  if (!sts.length) return '';
  const paid = sts.filter((s) => s.status === 'Paid');
  const name = monthName(prev);
  const n = `${sts.length} ${sts.length === 1 ? 'statement' : 'statements'}`;
  if (paid.length === sts.length) {
    const days = new Set(paid.map((s) => startOfDay(s.paidAt)));
    const refs = Array.from(new Set(paid.map((s) => s.reference)));
    return { name, n, all: true, one: days.size === 1 ? paid[0].paidAt : null, ref: refs.length === 1 ? refs[0] : null };
  }
  return { name, n, all: false, paid: paid.length };
}
/** One statement's lines with the tyre facts (A7 statement detail). */
export function statementLines(state, st) {
  return st.lines.map((l) => {
    const t = tyreOf(state, l.serial);
    const m = modelOf(state, t);
    return { serial: l.serial, tyre: t, model: m, size: sizeOf(m), payout: l.payout, soldAt: t && t.soldAt, collectedAt: t && t.collectedAt };
  });
}
/** Providers (consignment): stock at the site and the base, sold to collect, stock check and reliability. */
export function providerRows(state, now) {
  return state.providers.map((p) => {
    const mine = state.tyres.filter((t) => t.providerId === p.id);
    const site = mine.filter((t) => t.location === 'site' && t.status === 'available').length;
    const base = mine.filter((t) => t.location === 'base' && ['available', 'in-inspection'].includes(t.status)).length;
    const hidden = mine.filter((t) => t.status === 'hidden').length;
    const toCollect = mine.filter((t) => ['awaiting-provider', 'set-aside'].includes(t.status)).length;
    const overdue = isCheckOverdue(state, p, now);
    const nf = p.reliability.notFound;
    return {
      provider: p, site, base, hidden, toCollect, overdue, lastCheck: p.lastCheck,
      reliability: nf ? `${nf} not found` : 'All supplied',
      status: !p.active ? ['Ended', 'b-grey'] : overdue ? ['Stock check overdue', 'b-red'] : ['Active', 'b-green']
    };
  });
}
/** Retailer incentive for a month: earlier runs from the seed, later months counted from the driver's runs (A2). */
export function retailerIncentive(state, key) {
  const rows = (state.incentives || []).filter((r) => r.month === key).map((r) => Object.assign({}, r));
  (state.sourcing || []).filter((x) => x.job === 'base' && monthKey(x.at) === key).forEach((x) => {
    const site = (state.sourcingSites || []).find((s) => s.id === x.site) || { id: x.site, name: x.site };
    let r = rows.find((y) => y.site === x.site);
    if (!r) {
      const stored = (state.incentives || []).find((y) => y.month === key && y.site === x.site);
      r = { month: key, site: x.site, name: site.name, area: (site.name || '').replace(/ (Tyre|Tyres|Auto).*$/, ''), taken: 0, rejected: 0, paidAt: stored ? stored.paidAt : null, live: true };
      rows.push(r);
    }
    if (r.live) { if (x.ok) r.taken++; else r.rejected++; }
  });
  return rows;
}
export function markIncentivePaid(state, key, site, now) {
  state.incentives = state.incentives || [];
  let r = state.incentives.find((x) => x.month === key && x.site === site);
  if (!r) {
    const live = retailerIncentive(state, key).find((x) => x.site === site);
    r = Object.assign({}, live, { live: undefined });
    state.incentives.push(r);
  }
  r.paidAt = now;
  return r;
}
export function installerRows(state, now) {
  return state.shops.map((s) => ({ shop: s, stats: shopStats(state, s, now), status: s.active ? ['Active', 'b-green'] : ['Paused', 'b-grey'] }));
}
/** A deduction or other adjustment on a draft statement, with a reason (A7 "Add adjustment"). */
export function addStatementAdjustment(state, id, serial, reason) {
  const st = state.statements.find((s) => s.id === id);
  if (!st || st.status !== 'Draft' || !String(reason).trim()) return null;
  const adj = { serial: serial || null, reason: String(reason).trim(), amount: null };
  st.adjustments.push(adj);
  return adj;
}

// ---------- A6 trade accounts ----------
export const ROLE_INFO = [
  ['Buyer', 'Buyer: trade prices and Deals', "Today's offer, Clearance and Specials. Trade only. No limit on tyres per order (the 4-tyre limit is for retail customers)."],
  ['Installer', 'Installer partner', 'Shows in the shop list at checkout and gets fitting jobs. Needs address and service area.'],
  ['Provider', 'Provider', 'Turns on the provider portal: stock with Tyrewow, tyres to set aside, statements and payouts.']
];
export const TIERS = ['Standard trade', 'Volume'];
export const pendingApplications = (state) => state.applications.filter((a) => ['Pending', 'Info requested'].includes(a.status)).sort((a, b) => b.applied - a.applied);
export const APP_BADGE = { Pending: null, 'Info requested': ['Info requested', 'b-amber'], Approved: ['Approved', 'b-green'], Declined: ['Declined', 'b-grey'] };

/** What an approval needs before it can go: a role, and for an installer an address and service area. */
export function approvalErrors(d) {
  const e = {};
  if (!d.roles.length) e.roles = 'Choose at least one role.';
  if (d.roles.includes('Installer') && !String(d.site || '').trim()) e.site = 'Enter the shop address for the checkout shop list.';
  if (d.roles.includes('Installer') && !String(d.area || '').trim()) e.area = 'Enter the service area.';
  if (d.roles.includes('Provider') && !String(d.site || '').trim()) e.site = 'Enter the site where tyres are kept.';
  return e;
}
const slug = (s) => String(s).toLowerCase().replace(/\b(ltd|limited)\b/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** "Approve and email": the account with its roles, a provider record and an installer shop where chosen. */
export function approveApplication(state, appId, d, now) {
  const app = state.applications.find((a) => a.id === appId);
  if (!app || Object.keys(approvalErrors(d)).length) return null;
  let id = slug(app.business);
  for (let k = 2; state.tradeAccounts.some((a) => a.id === id) || state.providers.some((p) => p.id === id); k++) id = slug(app.business) + '-' + k;
  const name = app.business.replace(/\s+(Ltd|Limited)$/i, '');
  const acc = { id, name: app.trading || name, legal: app.business, nzbn: app.nzbn, roles: d.roles.slice(), tier: d.roles.includes('Buyer') ? d.tier : null, contact: app.contact ? Object.assign({}, app.contact) : null, status: 'Active', approvedAt: now, address: app.site || null };
  const area = d.area || app.area || '';
  if (d.roles.includes('Provider')) {
    const p = { id, name, area, kind: 'provider', tradeId: id, address: d.site, hours: 'Mon to Fri, 8 am to 5 pm', payoutRule: d.payoutRule || 'Standard table', settlement: d.settlement || 'Monthly', lastCheck: now, reliability: { supplied: 0, notFound: 0 }, active: true, agreementSignedAt: app.agreementSignedAt || null };
    state.providers.push(p);
    acc.providerId = id;
    (state.sourcingSites || []).push({ id, name, kind: 'Provider', providerId: id, bays: ['Bay 1'] });
  }
  if (d.roles.includes('Installer')) {
    const shop = { id: id + '-shop', name, area, address: d.site, km: null, fitLag: 1, tradeId: id, active: true, jobs: 0, fitted: 0 };
    state.shops.push(shop);
    acc.shopId = shop.id;
  }
  state.tradeAccounts.push(acc);
  app.status = 'Approved'; app.decidedAt = now; app.accountId = id;
  const roles = d.roles.map((r) => (r === 'Installer' ? 'Installer partner' : r)).join(', ');
  const m = message(state, 'trade-approved', app.contact ? app.contact.email : app.business, { contact_name: app.contact ? app.contact.name.split(' ')[0] : '', business_name: name, roles });
  return { account: acc, messages: m ? [m] : [] };
}
export function askForInfo(state, appId, text, now) {
  const app = state.applications.find((a) => a.id === appId);
  if (!app) return null;
  app.status = 'Info requested'; app.infoAskedAt = now;
  return { to: app.contact ? app.contact.email : app.business, channel: 'Email', template: 'staff', subject: 'About your Tyrewow trade application', text };
}
export function declineApplication(state, appId, reason, now) {
  const app = state.applications.find((a) => a.id === appId);
  if (!app) return null;
  app.status = 'Declined'; app.decidedAt = now; app.declineReason = reason;
  return { to: app.contact ? app.contact.email : app.business, channel: 'Email', template: 'staff', subject: 'Your Tyrewow trade application', text: `Thank you for applying. We cannot offer ${app.business} a trade account at the moment. ${reason}`.trim() };
}
/** Active accounts with their orders in the last 30 days and provider stock (A6 table). */
export function accountRows(state, now) {
  const since = now - 30 * DAY;
  return state.tradeAccounts.filter((a) => a.status !== 'Declined').map((a) => {
    const own = state.orders.filter((o) => o.kind === 'trade' && o.tradeId === a.id);
    const recent = own.filter((o) => o.placedAt >= since);
    const prior = a.priorOrders || { n: 0, last: null };
    const lasts = own.map((o) => o.placedAt).concat(prior.last ? [prior.last] : []);
    let stock = '–';
    if (a.providerId) {
      const p = providerById(state, a.providerId);
      const mine = state.tyres.filter((t) => t.providerId === a.providerId);
      const site = mine.filter((t) => t.location === 'site' && t.status === 'available').length;
      const hidden = mine.filter((t) => t.status === 'hidden').length;
      const coll = mine.filter((t) => ['awaiting-provider', 'set-aside'].includes(t.status)).length;
      const parts = [];
      if (site || !hidden) parts.push(`${site} at site`);
      if (hidden) parts.push(`${hidden} hidden`);
      if (p && isCheckOverdue(state, p, now)) parts.push('check overdue');
      else if (coll) parts.push(`${coll} to collect`);
      stock = parts.join(' · ');
    }
    return { account: a, orders30: (a.roles.includes('Buyer') ? recent.length + prior.n : 0), last: a.roles.includes('Buyer') && lasts.length ? Math.max(...lasts) : null, stock };
  });
}
export const ACCOUNT_FILTERS = [['all', 'All'], ['Buyer', 'Buyers'], ['Installer', 'Installers'], ['Provider', 'Providers']];
export function accountCounts(state) {
  const live = state.tradeAccounts.filter((a) => a.status !== 'Declined');
  return { all: live.length, Buyer: live.filter((a) => a.roles.includes('Buyer')).length, Installer: live.filter((a) => a.roles.includes('Installer')).length, Provider: live.filter((a) => a.roles.includes('Provider')).length };
}
/** Edit an account's roles, tier and status (suspending hides a provider's stock from the shop). */
export function updateAccount(state, id, { roles, tier, status }, now) {
  const a = accountOf(state, id);
  if (!a || !roles.length) return null;
  a.roles = roles.slice(); a.tier = roles.includes('Buyer') ? tier : null; a.status = status;
  if (a.providerId) {
    const p = providerById(state, a.providerId);
    const on = roles.includes('Provider') && status === 'Active';
    if (p && p.active !== on) {
      p.active = on;
      state.tyres.forEach((t) => {
        if (t.providerId !== p.id) return;
        if (!on && t.status === 'available' && t.location === 'site') { t.status = 'hidden'; t.hiddenFor = 'provider-ended'; }
        if (on && t.status === 'hidden' && t.hiddenFor === 'provider-ended') { t.status = 'available'; t.hiddenFor = null; }
      });
    }
  }
  if (a.shopId) { const s = shopById(state, a.shopId); if (s) s.active = roles.includes('Installer') && status === 'Active'; }
  a.updatedAt = now;
  return a;
}
