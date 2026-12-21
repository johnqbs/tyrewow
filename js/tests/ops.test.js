// Milestone 5 rules: A1 Today, A5 orders and fulfilment, A4 inventory, A3 receiving, A10 claims and the A2 driver app.
// Each block starts from a fresh copy of the seed, with the demo clock at its start (Tue 11 Nov, 10:30 am).
import { buildSeed, CLOCK_START } from '../data/seed.js';
import * as O from '../logic/ops.js';
import * as I from '../logic/inventory.js';
import * as R from '../logic/receiving.js';
import * as D from '../logic/driver.js';
import { decideClaim, claimInfo, passport } from '../logic/claims.js';
import { collect, notAsListed, setAside, refundLine, useReplacement } from '../logic/providers.js';
import { tick } from '../logic/tick.js';
import { fromNZ, nz, DAY, startOfDay } from '../logic/time.js';
import { time, dayShort, dateShort } from '../ui/format.js';

const now = CLOCK_START;
const nzt = (m, d, h = 10, min = 0) => fromNZ(2025, m, d, h, min);
const tyre = (s, serial) => s.tyres.find((t) => t.serial === serial);
const order = (s, id) => s.orders.find((o) => o.id === id);

export default function (t) {
  // ---------- A5 orders ----------
  let s = buildSeed();
  const counts = O.filterCounts(s);
  t('A5: "All" counts every order', counts.all === s.orders.length, counts.all);
  t('A5: the chips add up to All, apart from closed orders', ['needs-action', 'awaiting', 'collecting', 'to-pack', 'packed', 'dispatched'].reduce((a, k) => a + counts[k], 0) <= counts.all);
  const all = O.ordersIn(s, 'all');
  t('A5: orders are listed newest first', all.every((o, i) => i === 0 || all[i - 1].placedAt >= o.placedAt));
  t('A5: an order with an exception is under Needs action', O.orderBucket(order(s, 'TW-10481')) === 'needs-action');
  t('A5: a "Set aside" order is under Collecting', O.orderBucket(order(s, 'TW-10479')) === 'collecting');
  t('A5: age reads "Today" and "1 day"', O.ageText(now, now) === 'Today' && O.ageText(now - DAY, now) === '1 day');
  const ex = O.exceptionInfo(s, order(s, 'TW-10481'));
  t('A5: the refund for a missing tyre includes GST', ex && Math.abs(ex.refund - ex.line.price * 1.15) < 0.01, ex && ex.refund);
  t('A5: TW-10479 cannot be packed until its provider tyres are collected', O.markPacked(s, 'TW-10479', now) === null && O.packCheck(s, order(s, 'TW-10479')).waiting === 2);
  collect(s, 'RUN-2026-46', 'TW-000842', now);
  collect(s, 'RUN-2026-46', 'TW-000843', now);
  t('A5: once both are collected, the order is Collected', order(s, 'TW-10479').status === 'Collected', order(s, 'TW-10479').status);
  t('A5: Mark packed then works', !!O.markPacked(s, 'TW-10479', now) && order(s, 'TW-10479').status === 'Packed');
  const sendBy = O.sendByOptions(s, order(s, 'TW-10479'));
  t('A5: a fitting-shop order can go on the shop delivery run', sendBy[0][0] === 'shop-run', sendBy.map((x) => x[0]).join(' '));
  O.markDispatched(s, 'TW-10479', 'shop-run', 'RUN-SHOP', now);
  t('A5: Mark dispatched stores how it was sent', order(s, 'TW-10479').status === 'Dispatched' && order(s, 'TW-10479').sendBy === 'shop-run');

  s = buildSeed();
  const days = O.nextRunDays(now, 4);
  t('A5: collection days are Tuesdays and Thursdays', days.every((d) => [2, 4].includes(nz(d).wd)), days.map((d) => dayShort(d)).join(', '));
  const moved = O.changeCollectionDay(s, 'TW-10479', days[2], now);
  t('A5: changing the collection day moves both provider tyres to that run', moved.serials.length === 2 && moved.run.stops.includes('TW-000842') && !s.runs.find((r) => r.id === 'RUN-2026-46').stops.includes('TW-000842'));
  t('A5: the provider is told about the new day', moved.messages.length === 1 && /Mt Roskill/.test(moved.messages[0].to), moved.messages.length);

  // ---------- A1 Today ----------
  s = buildSeed();
  let na = O.needsAction(s, now);
  t('A1: the first alert is the tyre not found for TW-10481', /TW-10481/.test(na[0].title) && na[0].tone === 'red', na[0] && na[0].title);
  t('A1: TW-10483 and TW-10484 are amber "not set aside yet" before their deadlines', ['TW-10483', 'TW-10484'].every((id) => na.some((a) => a.tone === 'amber' && a.title === 'Not set aside yet: order ' + id)));
  t('A1: Albany Auto Group stock check is overdue', na.some((a) => a.title === 'Stock check overdue: Albany Auto Group'));
  na = O.needsAction(s, nzt(11, 11, 14, 31));
  t('A1: after 2:30 pm, TW-10483 turns red: not set aside in time', na.some((a) => a.tone === 'red' && a.title === 'Not set aside in time: order TW-10483'));
  const sheet = O.runSheet(s, now);
  t("A1: today's run sheet collects from Penrose Tyre Centre (2) and Henderson Auto (1)", sheet.collections.map((g) => `${g.provider.name} ${g.tyres.length}`).join(', ') === 'Penrose Tyre Centre 2, Henderson Auto 1', sheet.collections.map((g) => `${g.provider.name} ${g.tyres.length}`).join(', '));
  t('A1: Henderson Auto is flagged as waiting', sheet.waiting.includes('Henderson Auto'));
  const week = O.salesWeek(s, now);
  t('A1: sales this week cover 7 days and add up', week.days.length === 7 && week.total === week.days.reduce((a, d) => a + d.n, 0) && week.total > 0, week.total);
  t('A1: sizes running low have 3 or fewer left, fewest first', O.lowSizes(s, s.homeModelIds).every((x, i, a) => x.n <= 3 && (i === 0 || a[i - 1].n <= x.n)));
  const re = O.reinspection(s, now);
  if (re.length) {
    O.addReinspection(s, re[0].provider.id, now);
    t('A1: "Add to run" marks the tyres for re-inspection', O.reinspection(s, now)[0].added);
  }

  // ---------- A4 inventory ----------
  s = buildSeed();
  const avail = I.inventoryRows(s, { status: 'available' });
  t('A4: the Available filter shows only available tyres', avail.length > 0 && avail.every((x) => x.status === 'available'));
  const st = I.tyreStatus(s, tyre(s, 'TW-000851'), now);
  t('A4: an awaiting tyre shows its order and set-aside deadline', st.label === 'Awaiting provider' && /TW-10483, due 2:30 pm/.test(st.sub), st.sub);
  const site = s.tyres.find((x) => x.location === 'site' && x.status === 'available');
  I.moveToBase(s, [site.serial, 'TW-000851'], now);
  t('A4: Move to base re-inspects an available site tyre', site.location === 'base' && site.status === 'in-inspection');
  t('A4: a sold tyre is not moved', tyre(s, 'TW-000851').location === 'site');
  const free = s.tyres.filter((x) => x.status === 'available').slice(0, 2).map((x) => x.serial);
  t('A4: Change price sets an override on each tyre', I.changePrice(s, free, 44).length === 2 && tyre(s, free[0]).priceOverride === 44);
  t('A4: Withdraw takes tyres off sale with the reason', I.withdraw(s, free, 'Scrapped').length === 2 && tyre(s, free[1]).status === 'withdrawn' && tyre(s, free[1]).rejectReason === 'Scrapped');
  const csv = I.inventoryCsv(s, avail.slice(0, 5), now).split('\n');
  t('A4: the CSV has a header and one line per tyre', csv.length === 6 && /^"Serial","Brand"/.test(csv[0]));

  // ---------- A3 receiving ----------
  s = buildSeed();
  const q = R.inspectionQueue(s);
  t('A3: the queue starts with TW-000813', q[0] && q[0].serial === 'TW-000813', q[0] && q[0].serial);
  const d = R.draftFor(s, tyre(s, 'TW-000813'));
  const photos = R.listingChecks(s, d).find((c) => c.key === 'photos');
  t('A3: TW-000813 is missing its whole tyre photo (3 of 4)', !photos.ok && photos.label === 'Whole tyre photo missing (3 of 4)', photos.label);
  t('A3: it cannot be set Available yet', !R.canList(s, d) && R.setAvailable(s, 'TW-000813', d, now) === null);
  t('A3: tread at the minimum fails the tread check', !R.listingChecks(s, Object.assign({}, d, { tread: '3.0' })).find((c) => c.key === 'tread').ok);
  t('A3: a tyre made before 2016 fails the year check', !R.listingChecks(s, Object.assign({}, d, { year: '2015' })).find((c) => c.key === 'year').ok);
  d.photos.whole = true;
  const listed = R.setAvailable(s, 'TW-000813', d, now);
  t('A3: with all 4 photos it goes on sale with its grade and location', listed && listed.status === 'available' && listed.grade === 'A' && listed.bay === 'Rack B3' && listed.owner === 'consignment' && listed.providerId === 'penrose');
  t('A3: the rule prices are not stored as overrides', listed.priceOverride === null && listed.tradeOverride === null);
  const before = s.masterLists['reject-reasons'][0].used;
  R.rejectTyre(s, q[1].serial, s.masterLists['reject-reasons'][0].name, '', now);
  t('A3: rejecting counts the reason in the master list', s.masterLists['reject-reasons'][0].used === before + 1 && tyre(s, q[1].serial).status === 'withdrawn');
  const n0 = s.catalogue.length;
  R.catalogueModel(s, Object.assign({}, d, { brand: 'Demo', model: 'Test One', size: '205/55R16', rating: '91V', pattern: 'Asymmetric' }));
  t('A3: an unknown model is added to the catalogue', s.catalogue.length === n0 + 1);
  t('A3: the price rule prices follow the tread', R.draftPrices(s, { tread: '7.5', retail: '', trade: '', size: '205/55R16' }).retail === 59);

  // ---------- A10 claims ----------
  s = buildSeed();
  const c = s.claims.find((x) => x.id === 'CL-10311');
  const info = claimInfo(s, c);
  t('A10: the claim knows its tyre and order', info.tyre && info.tyre.serial === 'TW-000804' && info.order && info.order.id === 'TW-10311');
  const pass = passport(s, c, (ms) => dateShort(ms));
  t('A10: the passport shows the grade as staff only', pass.some(([k, v]) => k === 'Grade at listing' && /staff only/.test(v)));
  const consign = info.tyre.owner === 'consignment';
  const out = decideClaim(s, 'CL-10311', 'refund', now, (ms) => dateShort(ms));
  t('A10: approving with a refund closes the claim as Approved and returns the tyre', out.claim.status === 'Approved' && tyre(s, 'TW-000804').status === 'returned');
  if (consign) t("A10: a consignment tyre's payout is deducted on the provider's draft statement", !!(out.statement && (out.statement.pending || out.statement.adjustments.some((a) => a.serial === 'TW-000804'))));
  t('A10: declining closes the claim', decideClaim(s, 'CL-10102', 'decline', now, (ms) => dateShort(ms)).claim.status === 'Closed');

  // ---------- A2 driver app ----------
  s = buildSeed();
  t('A2: the last used site is listed first', D.sitesFor(s)[0].id === 'penrose');
  t('A2: Penrose Tyre Centre has 4 listed today and 6 taken to the base', D.todayAtSite(s, 'penrose', now, 'list') === 4 && D.todayAtSite(s, 'penrose', now, 'base') === 6);
  const sum = D.runSummary(s, now);
  t('A2: run summary: 19 sourced, 11 to the base, 8 listed', sum.total === 19 && sum.baseCount === 11 && sum.listCount === 8, `${sum.total} ${sum.baseCount} ${sum.listCount}`);
  t('A2: run summary notes read like the board', sum.base[0].note === '6 good, 1 rejected' && sum.list.map((g) => g.note).join(' / ') === 'Racks P1 to P3 / Racks 1 and 2, 1 rejected', sum.list.map((g) => g.note).join(' / '));
  t('A2: bays read "Racks P1 and P3", "Racks P1 to P3" and "Bay 1"', D.bayText(['Rack P3', 'Rack P1']) === 'Racks P1 and P3' && D.bayText(['Rack P1', 'Rack P2', 'Rack P3']) === 'Racks P1 to P3' && D.bayText(['Bay 1', 'Bay 1']) === 'Bay 1');
  t('A2: a retailer site can only take tyres to the base', !D.canListAt(D.siteById(s, 'mt-albert-tyres')) && D.canListAt(D.siteById(s, 'penrose')));
  const peek = D.peekSerial(s);
  const base = D.takeToBase(s, 'mt-albert-tyres', D.photoRead(s, 0), now);
  t('A2: the next serial shown is the one the tag gets', base.serial === peek, `${peek} ${base.serial}`);
  t('A2: Take to the base: In inspection at the base, bought outright from a retailer', base.status === 'in-inspection' && base.location === 'base' && base.owner === 'tyrewow' && base.providerId === null);
  t('A2: it joins the A3 inspection queue', R.inspectionQueue(s).some((x) => x.serial === base.serial));
  const r = D.photoRead(s, 1);
  const draft = { modelId: r.modelId, size: r.size, year: r.year, tread: '2.5', pattern: '', grade: '', bay: 'Rack P3' };
  const errs = D.gradeErrors(s, draft);
  t('A2: tread at or under the minimum, no pattern and no grade are flagged', !!(errs.tread && errs.pattern && errs.grade));
  Object.assign(draft, { tread: '7.0', pattern: 'Asymmetric', grade: 'A+' });
  t('A2: a complete check has no errors', Object.keys(D.gradeErrors(s, draft)).length === 0);
  const lst = D.listAtSite(s, 'penrose', draft, 'Tama Rua', now);
  t('A2: List at this site: processing photos, at the provider site and bay', lst.status === 'processing' && lst.location === 'site' && lst.providerId === 'penrose' && lst.bay === 'Rack P3' && lst.owner === 'consignment');
  t('A2: "Listed here today" goes up by one', D.todayAtSite(s, 'penrose', now, 'list') === 5);
  tick(s, now + 1000);
  t('A2: still processing a second later', tyre(s, lst.serial).status === 'processing');
  tick(s, now + D.PROCESSING_MS + 1);
  t('A2: Available after the 5-second processing step', tyre(s, lst.serial).status === 'available');
  D.rejectOnSite(s, 'albany', 'list', 'Uneven or one-sided wear', now);
  t('A2: a rejection counts on the run summary', D.runSummary(s, now).list.find((g) => g.site.id === 'albany').rejected === 2);
  D.finishRun(s, now);
  t('A2: Finish run marks the run finished', D.runSummary(s, now).finished);

  s = buildSeed();
  const runs = D.driverRuns(s, now);
  t("A2: the driver sees today's run first, then Thursday's", runs[0].id === 'RUN-2026-46-TUE' && runs[1].id === 'RUN-2026-46', runs.map((x) => x.id).join(' '));
  const groups = D.runCollections(s, runs[0]);
  const pen = D.stopInfo(s, groups[0]);
  t("A2: Penrose Tyre Centre: set aside, racks P1 and P3, order TW-10480, open 8 am to 5 pm", pen.status === 'ready' && pen.bays === 'Racks P1 and P3' && pen.ordersText === 'order TW-10480' && pen.hours === '8 am to 5 pm', `${pen.status} ${pen.bays} ${pen.ordersText} ${pen.hours}`);
  const hen = D.stopInfo(s, groups[1]);
  t("A2: Henderson Auto: not set aside yet, the window ends 2:30 pm", hen.status === 'waiting' && time(hen.by) === '2:30 pm', `${hen.status} ${hen.by && time(hen.by)}`);
  const first = D.nextToScan(s, runs[0], 'penrose');
  t('A2: a set-aside tyre scans as "in this collection"', D.scanResult(s, runs[0], first.serial).kind === 'ok');
  t('A2: a tyre not on the run is the wrong tyre', D.scanResult(s, runs[0], D.wrongTagFor(s, runs[0], 'penrose')).kind === 'wrong');
  t('A2: a tyre not set aside yet cannot be collected', D.scanResult(s, runs[0], 'TW-000851').kind === 'waiting');
  const res = collect(s, runs[0].id, first.serial, now);
  t('A2: Collected creates a payout line at the agreed payout', res.ok && s.payoutLines.length === 1 && s.payoutLines[0].serial === first.serial);
  t('A2: a collected tyre scans as already collected', D.scanResult(s, runs[0], first.serial).kind === 'collected');
  const second = D.nextToScan(s, runs[0], 'penrose');
  notAsListed(s, second.serial, 'Damaged since listing', now);
  t('A2: Not as listed raises an exception on the order, with no payout', order(s, 'TW-10480').exception.type === 'not-as-listed' && s.payoutLines.length === 1);
  t('A2: the Penrose stop is then done', D.stopInfo(s, D.runCollections(s, runs[0])[0]).status === 'done');
  t('A2: nothing set aside is left once Henderson Auto has not set aside', D.nextStop(s, runs[0]) === null);
  const s2 = buildSeed();
  const pen2 = s2.tyres.filter((x) => x.orderId === 'TW-10480' && x.providerId === 'penrose').map((x) => x.serial);
  notAsListed(s2, pen2[0], 'Tread lower than listed', now);
  refundLine(s2, 'TW-10480', pen2[0], now);
  t('A5: after refunding a tyre rejected at pickup, the order waits for its other set-aside tyre', order(s2, 'TW-10480').status === 'Set aside' && !order(s2, 'TW-10480').exception, order(s2, 'TW-10480').status);
  collect(s2, 'RUN-2026-46-TUE', pen2[1], now);
  t('A5: once that one is collected, the order is Collected', order(s2, 'TW-10480').status === 'Collected', order(s2, 'TW-10480').status);
  const s3 = buildSeed();
  const rep = useReplacement(s3, 'TW-10481', now);
  t('A5: a replacement from the base leaves the order ready to pack', rep && order(s3, 'TW-10481').status === 'Paid' && O.orderBucket(order(s3, 'TW-10481')) === 'to-pack', order(s3, 'TW-10481').status);
  setAside(s, 'TW-000851', now);
  t('A2: when Henderson Auto sets aside, it becomes the next stop', D.nextStop(s, runs[0]) === 'henderson-auto');
  s.persons.driver = 'kiri';
  t('A2: a Warehouse user cannot open the driver app', !D.driverUser(s).allowed);
  s.persons.driver = 'tama';
  t('A2: the Driver role can', D.driverUser(s).allowed);
  t('A2: the start of the day is the seed clock day', startOfDay(now) === startOfDay(runs[0].day));
}
