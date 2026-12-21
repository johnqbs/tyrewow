// Rules in js/logic/, tested against fresh copies of the seed with explicit times.
import { buildSeed, CLOCK_START } from '../data/seed.js';
import { bestSet, nextBest, weakest, matchNotes, pickRun } from '../logic/matching.js';
import { addToCart, limitCheck, tickLimitMessage, expireHolds, reHold, startPayment, paymentFailed, cartOf, cartNet } from '../logic/cart.js';
import { readyFrom, shopArrival, setAsideDeadline, createOrderFromCart, orderTotals, customerSteps } from '../logic/orders.js';
import { setAside, collect, cannotFind, useReplacement, applyStockChecks, confirmStock, makeStatements, monthKey, lateSetAsides } from '../logic/providers.js';
import { priceOf, gst, totals } from '../logic/pricing.js';
import { tick } from '../logic/tick.js';
import { fromNZ, MINUTE } from '../logic/time.js';
import { dayShort, time } from '../ui/format.js';

const CONT = 'continental-ecocontact6-195-65r15';
const MICH = 'michelin-primacy4-195-65r15';
// Board dates: the demo calendar runs on 2025 weekdays (see seed.js), shown as 2026.
const nzt = (m, d, h = 10, min = 0) => fromNZ(2025, m, d, h, min);
const ids = (ts) => ts.map((t) => t.serial).join(' ');
const depths = (ts) => ts.map((t) => t.tread.toFixed(1)).join(' ');

export default function (t) {
  // ---------- Matching ----------
  let s = buildSeed();
  t('C1a: Continental, 2 tyres: the deepest pair 8.0 and 7.5 mm', depths(bestSet(s, CONT, 2)) === '8.0 7.5', depths(bestSet(s, CONT, 2)));
  t('C1a: Continental, 4 tyres: 8.0, 7.5, 7.0, 6.5 mm', depths(bestSet(s, CONT, 4)) === '8.0 7.5 7.0 6.5', depths(bestSet(s, CONT, 4)));
  const c1b = bestSet(s, MICH, 4);
  t('C1b: Michelin (2 left), 4 tyres: both Michelin, then two Continental (same rating 91H)', ids(c1b) === 'TW-004402 TW-004403 TW-001041 TW-001042', ids(c1b));
  const notes = matchNotes(s, MICH, c1b);
  t('C1b: notes say good match, mixed brands and another brand added', notes.good && notes.mixedBrands && notes.otherBrandAdded && !notes.warning);
  s.settings.matchRating = false;
  t('C1b with load and speed matching off: Continental still has the smallest gap', ids(bestSet(s, MICH, 4)) === 'TW-004402 TW-004403 TW-001041 TW-001042', ids(bestSet(s, MICH, 4)));
  s = buildSeed();
  s.tyres.find((x) => x.serial === 'TW-004403').status = 'sold';
  t('C1c: Michelin (1 left), 4 tyres: Michelin 8.0, then Continental 8.0, 7.5, 7.0', ids(bestSet(s, MICH, 4)) === 'TW-004402 TW-001041 TW-001042 TW-001043', ids(bestSet(s, MICH, 4)));
  s = buildSeed();
  const sel = ['TW-004402', 'TW-004403'];
  t('+ adds the closest other-brand tyre when the model has none left (Continental 8.0)', nextBest(s, MICH, sel).serial === 'TW-001041');
  t('+ then stays with the brand already in the set (Continental 7.5)', nextBest(s, MICH, sel.concat('TW-001041')).serial === 'TW-001042');
  t('− removes the last tyre in the list, the weakest match', weakest(s, MICH, ['TW-004402', 'TW-004403', 'TW-001041', 'TW-001042']).serial === 'TW-001042');
  const fake = [8, 7, 5.5, 5.4].map((d, i) => ({ serial: 'X' + i, tread: d, location: 'base', year: 2022 }));
  t('Pick rule "deepest set within the warning" takes 8.0 and 7.0', depths(pickRun(fake, 2, { pickRule: 'deepest', warningMm: 2 })) === '8.0 7.0');
  t('Pick rule "smallest tread difference" takes 5.5 and 5.4', depths(pickRun(fake, 2, { pickRule: 'smallest', warningMm: 2 })) === '5.5 5.4');
  t('A spread over 2 mm shows the tread warning', matchNotes(s, CONT, s.tyres.filter((x) => ['TW-001041', 'TW-001048'].includes(x.serial))).warning);

  // ---------- Prices and GST ----------
  const ty = (d) => ({ modelId: CONT, tread: d });
  t('Price rule: 7.0 mm and over $59, 5.0 to 6.9 mm $49, 3.0 to 4.9 mm $39', priceOf(s, ty(7)) === 59 && priceOf(s, ty(6.9)) === 49 && priceOf(s, ty(4.9)) === 39);
  t('Trade prices: $45, $39, $29', priceOf(s, ty(8), { trade: true }) === 45 && priceOf(s, ty(5), { trade: true }) === 39 && priceOf(s, ty(3.5), { trade: true }) === 29);
  t('New tyres are $59', priceOf(s, { modelId: 'bridgestone-turanzat005-205-60r16', tread: null }) === 59);
  s.options.prices = 'flat';
  t('Flat prices: every used tyre $49', priceOf(s, ty(8)) === 49 && priceOf(s, ty(3.5)) === 49);
  s.options.prices = 'rule';
  t('GST: $248.00 + $37.20 = $285.20', JSON.stringify(totals(248)) === JSON.stringify({ net: 248, gst: 37.2, total: 285.2 }));
  t('GST: $49.00 gives $56.35 incl. GST', totals(49).total === 56.35);
  t('GST rounds once on the total to the cent (33.33 → 5.00)', gst(33.33) === 5 && gst(0.1) === 0.02);

  // ---------- Cart, limit and holds ----------
  s = buildSeed();
  const now = CLOCK_START;
  addToCart(s, 'guest', ['TW-001041', 'TW-001042'], now);
  let lim = limitCheck(s, 'guest', 3);
  t('Limit: 2 in the cart, adding 3 is blocked with the board wording', !lim.ok && lim.message === 'Your cart already has 2 tyres, so you can add 2 more. Lower the number on this tyre, or check out first.', lim.message);
  t('Limit pop-up title: "Up to 4 tyres per order"', lim.title === 'Up to 4 tyres per order');
  t('A blocked Add to cart adds nothing', !addToCart(s, 'guest', ['TW-001043', 'TW-001044', 'TW-001045'], now).ok && cartOf(s, 'guest').serials.length === 2);
  addToCart(s, 'guest', ['TW-001043', 'TW-001044'], now);
  lim = limitCheck(s, 'guest', 1);
  t('Limit: 4 in the cart: "the most for one order"', lim.message === 'Your cart already has 4 tyres, the most for one order. Check out these tyres first.', lim.message);
  t('Tyre page fifth tick message', tickLimitMessage(s) === 'You can order up to 4 tyres at a time. To choose a different tyre, remove one first with ×.');
  const one = buildSeed(); addToCart(one, 'sam', ['TW-001041'], now);
  t('Limit: "1 tyre, so you can add 3 more"', limitCheck(one, 'sam', 4).message.startsWith('Your cart already has 1 tyre, so you can add 3 more.'));
  const tr = buildSeed();
  t('Trade accounts have no limit (6 tyres)', addToCart(tr, 'trade:mt-roskill-tyres', ['TW-001041', 'TW-001042', 'TW-001043', 'TW-001044', 'TW-001045', 'TW-001046'], now).ok);
  t('A tyre can be in only one cart', addToCart(s, 'sam', ['TW-001041'], now).gone[0] === 'TW-001041');
  t('Held prices come from the price rule ($59 + $59 + $59 + $49 = $226)', cartNet(s, 'guest') === 226, cartNet(s, 'guest'));
  s.settings.priceBands[0].retail = 69;
  t('A later price change does not touch held prices', cartNet(s, 'guest') === 226);

  s = buildSeed();
  addToCart(s, 'guest', ['TW-001041'], now);
  t('Hold lasts 15 minutes', cartOf(s, 'guest').holdUntil === now + 15 * MINUTE);
  addToCart(s, 'guest', ['TW-001042'], now + 10 * MINUTE);
  t('Each Add to cart resets the timer (to 25 minutes after the first add)', cartOf(s, 'guest').holdUntil === now + 25 * MINUTE);
  addToCart(s, 'guest', ['TW-001043'], now + 20 * MINUTE);
  t('…up to 30 minutes in total', cartOf(s, 'guest').holdUntil === now + 30 * MINUTE);
  expireHolds(s, now + 29 * MINUTE);
  t('Still held before expiry', s.tyres.find((x) => x.serial === 'TW-001041').status === 'held');
  expireHolds(s, now + 30 * MINUTE);
  t('At expiry the tyres go back on sale', s.tyres.find((x) => x.serial === 'TW-001041').status === 'available' && cartOf(s, 'guest').status === 'expired');
  s.tyres.find((x) => x.serial === 'TW-001042').status = 'sold';
  const rh = reHold(s, 'guest', now + 31 * MINUTE);
  t('Re-hold keeps the tyres still on sale and names the one that has gone', rh.gone.join() === 'TW-001042' && rh.held.length === 2);

  s = buildSeed();
  addToCart(s, 'guest', ['TW-001041', 'TW-001042'], now);
  startPayment(s, 'guest', now + 14 * MINUTE);
  expireHolds(s, now + 16 * MINUTE);
  t('Payment pending is not released by hold expiry', s.tyres.find((x) => x.serial === 'TW-001041').status === 'payment-pending');
  paymentFailed(s, 'guest', now + 17 * MINUTE);
  t('A declined payment returns the tyres to Held', s.tyres.find((x) => x.serial === 'TW-001041').status === 'held');
  startPayment(s, 'guest', now + 18 * MINUTE); paymentFailed(s, 'guest', now + 18 * MINUTE);
  startPayment(s, 'guest', now + 19 * MINUTE);
  const third = paymentFailed(s, 'guest', now + 19 * MINUTE);
  t('After 3 failures the tyres are released', third.released && s.tyres.find((x) => x.serial === 'TW-001041').status === 'available' && !cartOf(s, 'guest'));

  // ---------- Ready from, deadlines ----------
  t('Ready from: provider tyre, placed Monday 10 Nov → Thu 13 Nov', dayShort(readyFrom(nzt(11, 10, 16, 12), true)) === 'Thu 13 Nov');
  t('Ready from: base only, placed Thursday 6 Nov → Fri 7 Nov', dayShort(readyFrom(nzt(11, 6, 18, 41), false)) === 'Fri 7 Nov');
  t('Ready from: base only, placed Friday → Monday', dayShort(readyFrom(nzt(11, 7, 12), false)) === 'Mon 10 Nov');
  t('Ready from: provider tyre, placed Tuesday 11 Nov → Thu 13 Nov', dayShort(readyFrom(nzt(11, 11, 10, 30), true)) === 'Thu 13 Nov');
  t('Ready from: provider tyre, placed Thursday 13 Nov → Tue 18 Nov', dayShort(readyFrom(nzt(11, 13), true)) === 'Tue 18 Nov');
  t('Delivery to a fitting shop: the working day after Ready from (Thu 13 → Fri 14)', dayShort(shopArrival(readyFrom(nzt(11, 10), true))) === 'Fri 14 Nov');
  s = buildSeed();
  t('Set aside within 4 working hours: sold 10:20 am → 2:20 pm', time(setAsideDeadline(s, nzt(11, 11, 10, 20))) === '2:20 pm');
  t('…sold 4:00 pm Tuesday → 11:00 am Wednesday', dayShort(setAsideDeadline(s, nzt(11, 11, 16))) + ' ' + time(setAsideDeadline(s, nzt(11, 11, 16))) === 'Wed 12 Nov 11:00 am');
  t('…sold 3:00 pm Friday → 10:00 am Monday', dayShort(setAsideDeadline(s, nzt(11, 14, 15))) + ' ' + time(setAsideDeadline(s, nzt(11, 14, 15))) === 'Mon 17 Nov 10:00 am');

  // ---------- Orders ----------
  s = buildSeed();
  const k = 'jordan';
  addToCart(s, k, ['TW-001041', 'TW-001042'], now);
  const net = cartNet(s, k);
  const { order, messages } = createOrderFromCart(s, k, { customerId: 'jordan', contact: { first: 'Jordan', email: 'jordan.lee@example.co.nz' }, delivery: { type: 'shop', shopId: 'mt-albert' }, payment: { method: 'card', status: 'Paid' } }, now);
  t('An order keeps the cart total ($59 + $59 = $118.00, $135.70 incl. GST)', orderTotals(s, order).net === net && orderTotals(s, order).total === 135.7);
  t('A base-only order is Paid, ready the next working day, and sends the confirmation email', order.status === 'Paid' && dayShort(order.readyFrom) === 'Wed 12 Nov' && messages[0].template === 'order-confirmed');
  t('The cart is emptied and the tyres are sold', !cartOf(s, k) && s.tyres.find((x) => x.serial === 'TW-001041').status === 'sold');
  t('Customer steps never name a provider', customerSteps(s, s.orders.find((o) => o.id === 'TW-10479')).every((st) => !/Mt Roskill|Penrose|Albany|Henderson Auto|Bay|provider/i.test(st.label + st.sub)));

  // ---------- Providers ----------
  s = buildSeed();
  const run = setAside(s, 'TW-000848', now);
  t('Set aside moves the tyre to Set aside and onto the Thursday run', s.tyres.find((x) => x.serial === 'TW-000848').status === 'set-aside' && run.id === 'RUN-2026-46');
  t('A serial not in the run shows "Wrong tyre"', collect(s, 'RUN-2026-46', 'TW-001041', now).wrong);
  t('Scanning a serial in the run collects it and creates a payout line', collect(s, 'RUN-2026-46', 'TW-000842', now).ok && s.payoutLines.some((l) => l.serial === 'TW-000842'));
  collect(s, 'RUN-2026-46', 'TW-000843', now);
  t('When both provider tyres are collected, TW-10479 shows Collected', s.orders.find((o) => o.id === 'TW-10479').status === 'Collected');

  s = buildSeed();
  const o81 = s.orders.find((o) => o.id === 'TW-10481');
  s.tyres.find((x) => x.serial === 'TW-000795').status = 'awaiting-provider'; delete o81.exception; o81.status = 'Awaiting provider';
  cannotFind(s, 'TW-000795', now);
  t('Cannot find it: Not found, an exception, and the reliability record counts it', o81.exception && o81.exception.replacement === 'TW-000801' && s.providers.find((p) => p.id === 'albany').reliability.notFound === 2);
  const before = orderTotals(s, o81).total;
  useReplacement(s, 'TW-10481', now);
  t('The replacement keeps the same total', o81.lines[0].serial === 'TW-000801' && orderTotals(s, o81).total === before && !o81.exception);

  s = buildSeed();
  applyStockChecks(s, now);
  t('Albany Auto Group is overdue: its tyres stay hidden', s.tyres.filter((x) => x.providerId === 'albany' && x.status === 'hidden').length === 11);
  t('Confirm all still here returns 11 tyres to the shop', confirmStock(s, 'albany', now) === 11 && s.tyres.filter((x) => x.providerId === 'albany' && x.status === 'available').length === 11);
  t('Mt Roskill Tyres goes overdue after 21 Nov', applyStockChecks(s, nzt(11, 21, 12)).filter((x) => x.startsWith('TW-') && s.tyres.find((y) => y.serial === x).providerId === 'mt-roskill').length === 9);

  s = buildSeed();
  t('TW-000848 is late after 2:20 pm', !lateSetAsides(s, nzt(11, 11, 14, 19)).some((x) => x.serial === 'TW-000848') && lateSetAsides(s, nzt(11, 11, 14, 21)).some((x) => x.serial === 'TW-000848'));
  setAside(s, 'TW-000848', now);
  collect(s, 'RUN-2026-46', 'TW-000848', nzt(11, 13, 9));
  s.lastTick = nzt(11, 30, 9);
  const out = tick(s, nzt(12, 1, 9));
  t('Month end makes a Draft November statement from the payout lines', out.statements.some((x) => x.providerId === 'mt-roskill' && x.month === monthKey(nzt(11, 13))) && monthKey(nzt(11, 13)) === '2026-11');
}
