// Milestone 6 rules: the provider portal (T6), the installer's fitting jobs (T7), statements and payouts (A7)
// and trade accounts with applications (A6). Each block starts from a fresh copy of the seed at the demo clock's start.
import { buildSeed, CLOCK_START } from '../data/seed.js';
import * as P from '../logic/partners.js';
import { approveStatement, markPaid, statementCount, setAside, confirmStock } from '../logic/providers.js';
import { DAY } from '../logic/time.js';

const now = CLOCK_START;
const tyre = (s, serial) => s.tyres.find((t) => t.serial === serial);
const order = (s, id) => s.orders.find((o) => o.id === id);

export default function (t) {
  // ---------- T6 provider portal ----------
  let s = buildSeed();
  const v = P.providerView(s, 'mt-roskill', now);
  t('T6: the trade sign-in is Mt Roskill Tyres, a provider', P.accountOf(s).providerId === 'mt-roskill');
  t('T6: "To set aside" lists the waiting tyre first', v.sold[0].serial === 'TW-000848' && v.sold[0].status === 'awaiting-provider', v.sold.map((x) => x.serial).join(' '));
  t('T6: the set-aside tyres for TW-10479 follow', v.sold.filter((x) => x.orderId === 'TW-10479').length === 2);
  t('T6: My tyres counts the 9 unsold tyres at the site', v.stock.length === 9, v.stock.length);
  t('T6: My tyres are newest listing first', v.stock.every((x, i) => i === 0 || (v.stock[i - 1].listedAt || 0) >= (x.listedAt || 0)));
  t('T6: last month is October', v.lastKey === '2026-10' && v.lastCount === 7, v.lastKey + ' ' + v.lastCount);
  t('T6: a draft statement reads "Being checked" to the provider', P.providerStatementStatus({ status: 'Draft' }).label === 'Being checked');
  t('T6: the deduction note uses the provider\'s words', /TW-000702, a faulty tyre returned by a customer/.test(P.deductionNote(s, v.statements)), P.deductionNote(s, v.statements));
  t('T6: default message settings are all on', Object.values(P.prefsOf({})).every(Boolean));
  t('T6: "no longer here" only works on unsold tyres', P.noLongerHere(s, 'TW-000848', 'It is damaged', now) === null);
  const gone = P.noLongerHere(s, v.stock[0].serial, 'It is damaged', now);
  t('T6: a tyre taken back is withdrawn with the reason', gone && gone.status === 'withdrawn' && /damaged/.test(gone.rejectReason));
  setAside(s, 'TW-000848', now);
  const v2 = P.providerView(s, 'mt-roskill', now);
  t('T6: once set aside, nothing waits', v2.sold.every((x) => x.status !== 'awaiting-provider'));
  t('T6: collection days come from the runs', v2.days.length >= 1);
  const alb = P.providerView(s, 'albany', now);
  t('T6: Albany\'s stock check is overdue with 11 hidden', alb.overdue && alb.hidden === 11, alb.hidden);
  confirmStock(s, 'albany', now);
  t('T6: confirming stock puts Albany\'s tyres back on the shop', P.providerView(s, 'albany', now).hidden === 0 && !P.providerView(s, 'albany', now).overdue);

  // ---------- T7 fitting jobs ----------
  s = buildSeed();
  const jobs = P.shopJobs(s, 'mt-roskill-shop');
  t('T7: only retail orders for this shop are jobs', jobs.length > 0 && jobs.every((o) => o.kind === 'retail' && o.delivery.shopId === 'mt-roskill-shop'));
  t('T7: jobs are sorted by stage', jobs.every((o, i) => i === 0 || ['arriving', 'book', 'ready', 'fitted'].indexOf(P.jobStage(jobs[i - 1])) <= ['arriving', 'book', 'ready', 'fitted'].indexOf(P.jobStage(o))));
  t('T7: TW-10476 is arriving', P.jobStage(order(s, 'TW-10476')) === 'arriving');
  t('T7: tyres text groups sizes', P.jobTyresText(s, order(s, 'TW-10476')) === '2 x 195/65R15', P.jobTyresText(s, order(s, 'TW-10476')));
  const fit = P.tyresToFit(s, order(s, 'TW-10476'));
  t('T7: one line per tyre, with "Made", never "DOT"', fit.lines.length === 2 && fit.lines.every((l) => /Made \d{4}/.test(l) && !/DOT/.test(l)));
  t('T7: a mixed-brand pair gets the axle note', /each axle/.test(fit.note), fit.note);
  t('T7: Book fitting needs the tyres first', P.bookFitting(s, 'TW-10476', now + DAY, now) === null);
  const m1 = P.markReceived(s, 'TW-10476', now);
  t('T7: Mark received moves the order to "Delivered to shop" and emails the customer', order(s, 'TW-10476').status === 'Delivered to shop' && m1.length === 1, m1.length);
  t('T7: then the job is "Book fitting"', P.jobStage(order(s, 'TW-10476')) === 'book');
  P.bookFitting(s, 'TW-10476', now + DAY, now);
  t('T7: a booked job is "Ready to fit"', P.jobStage(order(s, 'TW-10476')) === 'ready' && order(s, 'TW-10476').fitting.at === now + DAY);
  const stats0 = P.shopStats(s, s.shops.find((x) => x.id === 'mt-roskill-shop'), now);
  const m2 = P.markFitted(s, 'TW-10476', now + DAY);
  t('T7: Mark fitted closes the job and emails the customer', order(s, 'TW-10476').status === 'Fitted' && m2.length === 1);
  t('T7: Mark fitted twice does nothing', P.markFitted(s, 'TW-10476', now + DAY).length === 0);
  const stats1 = P.shopStats(s, s.shops.find((x) => x.id === 'mt-roskill-shop'), now + DAY);
  t('T7: the Fitted tile counts it', stats1.fitted === stats0.fitted + 1, `${stats0.fitted} -> ${stats1.fitted}`);

  // ---------- A7 partners and payouts ----------
  s = buildSeed();
  t('A7: months are newest first, with November so far', P.statementMonths(s, now)[0] === '2026-11' && P.statementMonths(s, now).includes('2026-09'));
  t('A7: the page opens on October, the month with drafts', P.defaultMonth(s, now) === '2026-10');
  const tiles = P.partnersTiles(s, '2026-10', now);
  t('A7: tiles read 4 to approve, 23 collected, 6 sold to collect at 3 sites, 40 at sites', tiles.toApprove === 4 && tiles.collected === 23 && tiles.sold === 6 && tiles.soldSites === 3 && tiles.atSites === 40, JSON.stringify({ a: tiles.toApprove, c: tiles.collected, s: tiles.sold, ss: tiles.soldSites, at: tiles.atSites }));
  t('A7: 11 hidden at Albany Auto Group', tiles.hidden.length === 1 && tiles.hidden[0].n === 11 && tiles.hidden[0].provider.id === 'albany');
  const ms = P.monthStatements(s, '2026-10');
  t('A7: statements are listed by tyres collected (9, 7, 4, 3)', ms.map(statementCount).join(',') === '9,7,4,3', ms.map(statementCount).join(','));
  const prev = P.previousMonthNote(s, '2026-10');
  t('A7: September: 4 statements, all paid on one day with one reference', prev.all && prev.n === '4 statements' && prev.ref === 'SET-2026-09' && !!prev.one);
  const rosk = ms.find((x) => x.providerId === 'mt-roskill');
  t('A7: Mt Roskill\'s October statement has 7 lines and 1 deduction', P.statementLines(s, rosk).length === 7 && rosk.adjustments.length === 1);
  t('A7: adjustments read "1 deduction" or a dash', P.adjustmentText(rosk) === '1 deduction' && P.adjustmentText({ adjustments: [] }) === '–');
  const rows = P.providerRows(s, now);
  const pen = rows.find((x) => x.provider.id === 'penrose');
  t('A7: Penrose has 24 at the site and 6 at the base', pen.site === 24 && pen.base === 6, `${pen.site} / ${pen.base}`);
  const albRow = rows.find((x) => x.provider.id === 'albany');
  t('A7: Albany is "Stock check overdue" with 1 not found', albRow.overdue && albRow.status[0] === 'Stock check overdue' && albRow.reliability === '1 not found');
  t('A7: the adjustment needs a reason', P.addStatementAdjustment(s, rosk.id, '', '  ') === null);
  P.addStatementAdjustment(s, rosk.id, 'TW-000731', 'Sidewall damage');
  t('A7: an adjustment is added to a draft', rosk.adjustments.length === 2);
  approveStatement(s, rosk.id, now);
  t('A7: no adjustments once approved', P.addStatementAdjustment(s, rosk.id, '', 'Late') === null);
  markPaid(s, rosk.id, 'SET-2026-10', now);
  t('A7: paid with the reference', rosk.status === 'Paid' && rosk.reference === 'SET-2026-10');
  const inc = P.retailerIncentive(s, '2026-10');
  t('A7: October retailer incentive has 4 retailers, Penrose 24 taken and 3 rejected', inc.length === 4 && inc[0].taken === 24 && inc[0].rejected === 3);
  P.markIncentivePaid(s, '2026-10', inc[0].site, now);
  t('A7: Mark paid records the date', P.retailerIncentive(s, '2026-10')[0].paidAt === now);
  t('A7: November counts the driver\'s base jobs as they happen', P.retailerIncentive(s, '2026-11').every((x) => x.live));
  s.sourcing = (s.sourcing || []).concat([{ job: 'base', site: 'penrose', ok: true, at: now }, { job: 'base', site: 'penrose', ok: false, at: now }]);
  const nov = P.retailerIncentive(s, '2026-11').find((x) => x.site === 'penrose');
  t('A7: a taken and a rejected tyre count in November', nov && nov.taken >= 1 && nov.rejected >= 1);
  t('A7: installer shops list every shop with its status', P.installerRows(s, now).length === s.shops.length && P.installerRows(s, now).find((x) => x.shop.id === 'manukau').status[0] === 'Paused');

  // ---------- A6 trade accounts ----------
  s = buildSeed();
  const apps = P.pendingApplications(s);
  t('A6: three applications, newest first', apps.map((a) => a.id).join(' ') === 'app-glen-eden app-pukekohe app-kumeu', apps.map((a) => a.id).join(' '));
  t('A6: at least one role is needed', !!P.approvalErrors({ roles: [] }).roles);
  t('A6: an installer needs an address and a service area', !!P.approvalErrors({ roles: ['Installer'], site: '', area: '' }).site && !!P.approvalErrors({ roles: ['Installer'], site: 'x', area: '' }).area);
  t('A6: a provider needs the site', !!P.approvalErrors({ roles: ['Provider'], site: ' ' }).site);
  t('A6: a buyer needs nothing more', Object.keys(P.approvalErrors({ roles: ['Buyer'] })).length === 0);
  const counts0 = P.accountCounts(s);
  t('A6: All 9, Buyers 5, Providers 4', counts0.all === 9 && counts0.Buyer === 5 && counts0.Provider === 4, JSON.stringify(counts0));
  const acc = P.accountRows(s, now);
  const ros = acc.find((x) => x.account.id === 'mt-roskill-tyres');
  t('A6: Mt Roskill has 9 orders in 30 days', ros.orders30 === 9, ros.orders30);
  t('A6: Mt Roskill stock reads "9 at site · 3 to collect"', ros.stock === '9 at site · 3 to collect', ros.stock);
  t('A6: Albany stock reads "11 hidden · check overdue"', acc.find((x) => x.account.id === 'albany-auto-group').stock === '11 hidden · check overdue');
  t('A6: an installer-only account has no orders', acc.find((x) => x.account.id === 'penrose-tyre-centre').orders30 === 0);
  const res = P.approveApplication(s, 'app-glen-eden', { roles: ['Buyer', 'Provider'], tier: 'Standard trade', site: '12 Example Road, Glen Eden', area: 'Glen Eden', payoutRule: 'Standard table', settlement: 'Monthly' }, now);
  t('A6: approving creates the account with its roles', res && res.account.roles.join(',') === 'Buyer,Provider' && res.account.tier === 'Standard trade');
  t('A6: a provider gets a provider record and a sourcing site', !!s.providers.find((x) => x.id === res.account.providerId) && !!(s.sourcingSites || []).find((x) => x.providerId === res.account.providerId));
  t('A6: the agreement date carries over', !!s.providers.find((x) => x.id === res.account.providerId).agreementSignedAt);
  t('A6: the applicant is emailed "trade account approved"', res.messages.length === 1 && /approved/.test(res.messages[0].subject) && /Rangi/.test(res.messages[0].text), res.messages[0] && res.messages[0].text);
  t('A6: the application leaves the list', P.pendingApplications(s).length === 2);
  t('A6: approving twice does nothing', P.approveApplication(s, 'app-kumeu', { roles: [] }, now) === null);
  const shopRes = P.approveApplication(s, 'app-pukekohe', { roles: ['Installer'], site: '20 Sample Street, Pukekohe', area: 'Pukekohe' }, now);
  t('A6: an installer gets a shop for the checkout list', shopRes && s.shops.find((x) => x.id === shopRes.account.shopId).active && shopRes.account.tier === null);
  const ask = P.askForInfo(s, 'app-kumeu', 'Please send your NZBN certificate.', now);
  t('A6: asking for information keeps it in the list, marked', ask && s.applications.find((a) => a.id === 'app-kumeu').status === 'Info requested' && P.pendingApplications(s).length === 1);
  P.declineApplication(s, 'app-kumeu', 'Not a motor trade business.', now);
  t('A6: a declined application leaves the list', P.pendingApplications(s).length === 0);
  P.updateAccount(s, 'albany-auto-group', { roles: ['Buyer', 'Provider'], tier: 'Volume', status: 'Suspended' }, now);
  t('A6: suspending a provider ends it', s.providers.find((x) => x.id === 'albany').active === false);
  t('A6: an account needs a role', P.updateAccount(s, 'albany-auto-group', { roles: [], tier: null, status: 'Active' }, now) === null);
  s = buildSeed();
  P.updateAccount(s, 'henderson-auto', { roles: ['Provider'], tier: null, status: 'Suspended' }, now);
  t('A6: suspending hides the provider\'s site stock', s.tyres.filter((x) => x.providerId === 'henderson-auto' && x.status === 'available' && x.location === 'site').length === 0);
  P.updateAccount(s, 'henderson-auto', { roles: ['Provider'], tier: null, status: 'Active' }, now);
  t('A6: reactivating puts it back', s.tyres.filter((x) => x.providerId === 'henderson-auto' && x.status === 'available' && x.location === 'site').length === 7);
}
