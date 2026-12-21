// Milestone 7 rules: the trade application (T1, T2), the trade dashboard (T3), the trade shop (T8), trade
// checkout (T4), the order placed page (T9) and Orders and invoices (T5). Each block starts from a fresh seed.
import { buildSeed, CLOCK_START } from '../data/seed.js';
import * as T from '../logic/trade.js';
import * as P from '../logic/partners.js';
import { candidates } from '../logic/matching.js';
import { cartOf, cartTyres } from '../logic/cart.js';
import { createOrderFromCart } from '../logic/orders.js';
import { nz } from '../logic/time.js';

const now = CLOCK_START;
const KEY = T.tradeKey('mt-roskill-tyres');
const order = (s, id) => s.orders.find((o) => o.id === id);
const acc = (s, id = 'mt-roskill-tyres') => T.accountById(s, id);
const modelId = (s, brand, name, size) => s.catalogue.find((m) => m.brand === brand && m.model === name && T.sizeOf(m) === size).id;
const SAMPLE = { business: 'Kingsland Tyres Ltd', trading: 'Kingsland Tyres', nzbn: '9429 1111 22222', gst: '123-456-789', street: '1 Example Road, Kingsland, Auckland 1021', name: 'Robin Lee', role: 'Owner', phone: '09 111 2222', email: 'robin@example.co.nz', password: 'long-enough-pass', roles: ['Buyer'], terms: true };

export default function (t) {
  // ---------- Deals ----------
  let s = buildSeed();
  const deals = T.dealsLive(s);
  t('Deals: 4 Deal tyres are live', deals.length === 4, deals.length);
  const cards = T.dealCards(s);
  t('Deals: one card per model, 3 cards', cards.length === 3, cards.map((c) => c.model.model).join(', '));
  const k = cards.find((c) => c.model.model === 'Kinergy Eco2');
  t('Deals: Kinergy Eco2 is Clearance at $29 + GST, retail $49', k && k.label === 'Clearance' && k.trade === 29 && k.retail === 49, k && `${k.label} ${k.trade} ${k.retail}`);
  const mi = cards.find((c) => c.model.model === 'Primacy 4');
  t("Deals: Primacy 4 is Today's offer at $55, retail $79", mi && mi.label === "Today's offer" && mi.trade === 55 && mi.retail === 79);
  const dealTyre = deals.find((x) => x.background);
  t('Deals: Deal tyres from background stock are never offered to retail customers', dealTyre && !candidates(s, dealTyre.modelId, {}).some((x) => x.serial === dealTyre.serial));
  t('Deals: they are offered to trade accounts', dealTyre && candidates(s, dealTyre.modelId, { trade: true }).some((x) => x.serial === dealTyre.serial));
  t('Deals: background tyres without a Deal stay off the trade shop', !s.tyres.some((x) => x.background && !x.deal && T.tradeOnSale(x)));

  // ---------- T1 application ----------
  s = buildSeed();
  const e0 = T.applicationErrors(s, {});
  t('T1: an empty form has errors for every required field', ['business', 'nzbn', 'gst', 'street', 'name', 'phone', 'email', 'password', 'roles', 'terms'].every((x) => e0[x]), Object.keys(e0).join(' '));
  t('T1: the sample details pass', Object.keys(T.applicationErrors(s, SAMPLE)).length === 0, JSON.stringify(T.applicationErrors(s, SAMPLE)));
  t('T1: the NZBN must be 13 digits', !!T.applicationErrors(s, Object.assign({}, SAMPLE, { nzbn: '9429 1111' })).nzbn);
  t('T1: an NZBN that already has a trade account is refused', /already has a trade account/.test(T.applicationErrors(s, Object.assign({}, SAMPLE, { nzbn: '9429000000001' })).nzbn || ''));
  t('T1: the GST number is 8 or 9 digits', !!T.applicationErrors(s, Object.assign({}, SAMPLE, { gst: '1234' })).gst && !T.applicationErrors(s, Object.assign({}, SAMPLE, { gst: '12-345-678' })).gst);
  t('T1: the password needs 10 characters', !!T.applicationErrors(s, Object.assign({}, SAMPLE, { password: 'short' })).password);
  t('T1: NZBN is shown in groups', T.formatNzbn('9429111122222') === '9429 1111 22222');
  const sub = T.submitApplication(s, SAMPLE, now);
  t('T1: submitting adds a Pending application for A6', sub && sub.application.status === 'Pending' && s.applications.includes(sub.application) && sub.application.fromT1);
  t('T1: the id comes from the business name', sub.application.id === 'app-kingsland-tyres', sub.application.id);
  t('T2: the applicant is emailed "We have received your trade application"', sub.messages[0] && sub.messages[0].subject === 'We have received your trade application' && sub.messages[0].to === 'robin@example.co.nz');
  t('T1: a second application for the same NZBN is refused while one is pending', /already have an application/.test(T.applicationErrors(s, SAMPLE).nzbn || ''));
  const ap = P.approveApplication(s, sub.application.id, { roles: ['Buyer'], tier: 'Standard trade' }, now);
  const newAcc = s.tradeAccounts.find((a) => a.id === sub.application.accountId);
  t('A6: approving makes an Active trade account with the T1 address', newAcc && newAcc.status === 'Active' && newAcc.address === SAMPLE.street, ap && JSON.stringify(newAcc || {}).slice(0, 120));

  // ---------- T3 dashboard ----------
  s = buildSeed();
  const a = acc(s);
  const tiles = T.dashboardTiles(s, a, now, { shopJobs: P.shopJobs, providerView: P.providerView });
  t('T3: 2 open orders, ready from Thu 13 Nov', tiles.open.n === 2 && nz(tiles.open.ready).d === 13, `${tiles.open.n} ${tiles.open.ready && nz(tiles.open.ready).d}`);
  t('T3: 3 fitting jobs waiting', tiles.jobs === 3, tiles.jobs);
  t('T3: 4 Deals live', tiles.deals === 4, tiles.deals);
  t('T3: 9 tyres with Tyrewow', tiles.stock === 9, tiles.stock);
  const buyerOnly = T.dashboardTiles(s, acc(s, 'auckland-wheel-tyre'), now, { shopJobs: P.shopJobs, providerView: P.providerView });
  t('T3: a buyer-only account has no jobs or stock tiles', buyerOnly.jobs === undefined && buyerOnly.stock === undefined && buyerOnly.open);
  const recent = T.tradeOrders(s, a.id).slice(0, 4).map((o) => o.id).join(' ');
  t('T3: recent orders are newest first', recent === 'TW-10485 TW-10480 TW-10477 TW-10452', recent);
  t('T3: TW-10485 is $181.70 for 4 tyres', T.orderMoney(s, order(s, 'TW-10485')).total === 181.7 && T.orderCount(order(s, 'TW-10485')) === 4);
  t('T3: TW-10485 saves $48 against retail', T.orderMoney(s, order(s, 'TW-10485')).saved === 48, T.orderMoney(s, order(s, 'TW-10485')).saved);
  t('T3: statuses read Preparing, Dispatched and Delivered', T.tradeStatus(s, order(s, 'TW-10485')).key === 'preparing' && T.tradeStatus(s, order(s, 'TW-10477')).label === 'Dispatched' && T.tradeStatus(s, order(s, 'TW-10452')).label === 'Delivered');

  // ---------- T8 trade shop ----------
  s = buildSeed();
  t('T8: Your sizes are the account\'s sizes', T.yourSizes(s, acc(s)).join(' ') === '195/65R15 205/55R16 225/55R18 235/45R17');
  const all = T.sizesInStock(s, KEY, { mine: T.yourSizes(s, acc(s)) });
  t('T8: Your sizes come first in Sizes in stock', all.list[0].key === '195/65R15', all.list.map((x) => x.key).join(' '));
  t('T8: "205" matches only sizes 205 wide', T.sizesInStock(s, KEY, { query: '205' }).list.every((x) => x.width === 205));
  t('T8: a brand search finds its sizes', T.sizesInStock(s, KEY, { query: 'goodyear' }).list.some((x) => x.key === '195/65R15'));
  t('T8: the R16 rim chip keeps only R16', T.sizesInStock(s, KEY, { rim: '16' }).list.every((x) => x.rim === 16));
  t('T8: Deals only keeps sizes with Deals', T.sizesInStock(s, KEY, { dealsOnly: true }).list.every((x) => x.deals > 0));
  t('T8: a pasted list is read in any format', T.parseSizeList('205/55R16\n2254518, 215 45 17').join(' ') === '205/55R16 225/45R18 215/45R17');
  const rows = T.sizeRows(s, KEY, '195/65R15');
  t('T8: models are sorted by lowest trade price', rows.rows.every((r, i) => i === 0 || rows.rows[i - 1].from <= r.from));
  t('T8: each model defaults to up to 4 tyres', rows.rows.every((r) => r.n === Math.min(r.avail, 4)));
  t('T8: the row total is the exact sum of the picked tyres', rows.rows.every((r) => Math.abs(r.total - r.pick.reduce((x, y) => x + T.tradePrice(s, y), 0)) < 0.001));
  t('T8: tread is listed deepest first', /^\d\.\d(, \d\.\d)* and \d\.\d mm$/.test(T.treadList(rows.rows[0].pick)), T.treadList(rows.rows[0].pick));
  const mg = modelId(s, 'Goodyear', 'Assurance MaxGuard', '195/65R15');
  const eg = modelId(s, 'Goodyear', 'EfficientGrip Performance', '195/65R15');
  const add1 = T.addModel(s, KEY, mg, 4, now);
  const add2 = T.addModel(s, KEY, eg, 4, now);
  t('T8: "Add 4" holds 4 tyres of that model', add1.ok && add1.added.length === 4 && add1.added.every((x) => x.modelId === mg && x.status === 'held'));
  t('T8: trade accounts have no 4-tyre limit', add2.ok && cartOf(s, KEY).serials.length === 8, cartOf(s, KEY).serials.length);
  t('T8: held prices are trade prices', cartTyres(s, KEY).every((x) => cartOf(s, KEY).prices[x.serial] === T.tradePrice(s, x)));
  const after = T.sizeRows(s, KEY, '195/65R15');
  const mgGone = after.gone.find((r) => r.model.id === mg);
  t('T8: a model whose tyres are all in the order moves to the note under the rows', mgGone && mgGone.inOrder === 4 && !after.rows.some((r) => r.model.id === mg));
  t('T8: the size counts what is already in the order', after.inOrder === 8, after.inOrder);
  const groups = T.orderGroups(s, KEY);
  t('T8: the order groups tyres by size', groups.length === 1 && groups[0].size === '195/65R15' && groups[0].items.length === 8);
  const os = T.orderSummary(s, KEY);
  t('T8: the summary adds GST and the saving against retail', os.count === 8 && Math.abs(os.total - os.net * 1.15) < 0.01 && os.saved === os.retail - os.net, JSON.stringify(os));
  s = buildSeed();
  const re = T.reorderLast(s, acc(s), now);
  t('T8: "Reorder last order" repeats TW-10485', re.ok && re.order.id === 'TW-10485', re.order && re.order.id);
  t('T8: models that are short are reported', re.short.length === 1 && re.short[0].model.model === 'PremiumContact 6' && re.short[0].got === 0, JSON.stringify(re.short.map((x) => x.model.model)));
  t('T8: the reorder message names what was short', /Not enough in stock for Continental PremiumContact 6 \(0 of 1\)/.test(T.reorderMessage(re)), T.reorderMessage(re));

  // ---------- T4 checkout and T9 ----------
  t('T4: a card number, expiry and CVC are needed', ['cardNo', 'expiry', 'cvc'].every((x) => T.tradeCheckoutErrors({ deliver: 'account' }, now)[x]));
  t('T4: another address needs street, suburb, city and postcode', ['street', 'suburb', 'city', 'postcode'].every((x) => T.tradeCheckoutErrors({ deliver: 'other', cardNo: '4242 4242 4242 4242', expiry: '12/28', cvc: '123' }, now)[x]));
  t('T4: the sample card passes', Object.keys(T.tradeCheckoutErrors({ deliver: 'account', cardNo: '4242 4242 4242 4242', expiry: '12 / 28', cvc: '123' }, now)).length === 0);
  const det = T.tradeOrderDetails(s, acc(s), { deliver: 'account', cardNo: '4242 4242 4242 4242', reference: 'PO-1' });
  t('T4: delivery goes to the account address by default', det.delivery.type === 'trade' && det.delivery.address === acc(s).address && !det.delivery.other);
  t('T4: the card is recorded by its last 4 digits and the reference kept', det.payment.last4 === '4242' && det.reference === 'PO-1');
  const { order: placed } = createOrderFromCart(s, KEY, det, now);
  t('T9: the trade order keeps the trade prices and the retail value per tyre', placed.kind === 'trade' && placed.tradeId === 'mt-roskill-tyres' && placed.lines.every((l) => l.retail >= l.price));
  t('T9: the reference is on the order', placed.reference === 'PO-1');
  t('T9: the order is open and preparing', T.tradeStatus(s, placed).key === 'preparing');

  // ---------- T5 orders and invoices ----------
  s = buildSeed();
  const m = T.monthSummary(s, 'mt-roskill-tyres', now);
  t('T5: this month counts November orders only', m.orders === 4 && m.tyres === 20, `${m.orders} ${m.tyres}`);
  t('T5: Open lists orders not yet delivered', T.filterOrders(s, 'mt-roskill-tyres', 'open').map((o) => o.id).join(' ') === 'TW-10485 TW-10480 TW-10477');
  t('T5: Needs invoice leaves out invoiced orders', T.filterOrders(s, 'mt-roskill-tyres', 'invoice').length === 3, T.filterOrders(s, 'mt-roskill-tyres', 'invoice').map((o) => o.id).join(' '));
  T.markInvoiced(s, 'TW-10485', now);
  t('T5: downloading the invoice clears Needs invoice', !T.filterOrders(s, 'mt-roskill-tyres', 'invoice').some((o) => o.id === 'TW-10485'));
  const csv = T.ordersCsv(s, 'mt-roskill-tyres').split('\n');
  t('T5: the CSV has a header and one row per order', /^"Order","Date"/.test(csv[0]) && csv.length === 1 + T.tradeOrders(s, 'mt-roskill-tyres').length);
  t('T5: CSV dates show the display year', /"TW-10485","2026-11-11"/.test(csv[1]), csv[1]);
  t('T5: TW-10485 is delivered to the shop', T.deliveredTo(s, order(s, 'TW-10485')) === 'Mt Roskill Tyres');
}
