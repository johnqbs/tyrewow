// The demo scenarios S1 to S21 (BRIEF.md "Scenarios to support"). Each has its portals, the people it signs in,
// a starting state made from the seed, and steps. "Start" on the control page loads the starting state and opens
// step 1; the demo bar then shows "Step 3 of 7" with Back and Next. A step can sign someone in (as) and open a
// page; a step without a page continues where the last one left off. Every scenario also works without the guide.
import { bestSet } from '../logic/matching.js';
import { addToCart, confirmSpec } from '../logic/cart.js';
import { addWorkingHours } from '../logic/time.js';

export const SCENARIO_GROUPS = [
  ['buying', 'Buying (customer website)'],
  ['fulfilment', 'Fulfilment across portals'],
  ['stock', 'Stock in'],
  ['trade', 'Trade and partners']
];

const ECO = 'continental-ecocontact6-195-65r15';
const PRIMACY_C1B = 'michelin-primacy4-195-65r15';
const tyrePage = (model, qty) => `site/tyre.html?model=${model}&qty=${qty}`;

// ---------- Starting-state helpers ----------
/** A guest cart holding the best-matched n tyres of a model, with "Check before you order" ticked. */
function guestCart(s, now, model = ECO, n = 2) {
  const set = bestSet(s, model, n).map((t) => t.serial);
  const r = addToCart(s, 'guest', set, now, model);
  if (r.ok) confirmSpec(s, 'guest', now);
}
/** Puts provider tyres of an order back to "To set aside", as a fresh copy of the order. */
function backToSetAside(s, orderId, serials, now) {
  const o = s.orders.find((x) => x.id === orderId);
  serials.forEach((serial) => {
    const t = s.tyres.find((x) => x.serial === serial);
    t.status = 'awaiting-provider';
    t.setAsideBy = addWorkingHours(now, s.settings.setAsideHours || 4);
    delete t.setAsideAt; delete t.notFoundAt; delete t.lateAlerted;
    s.runs.forEach((r) => { r.stops = r.stops.filter((x) => x !== serial); });
  });
  if (o) {
    o.status = 'Awaiting provider';
    delete o.exception;
    o.events = o.events.filter((e) => !/set aside|could not find/i.test(e.what));
  }
  // The board's audit lines for what the scenario does again are taken out.
  s.audit = s.audit.filter((a) => !(serials.some((x) => (a.what + ' ' + (a.detail || '')).includes(x))));
}

// ---------- The scenarios ----------
export const SCENARIOS = [
  { id: 'S1', group: 'buying', title: 'First visit: buy 2 matched tyres, fitted at a shop', portals: ['Customer website'],
    persons: { site: 'guest' }, options: { home: 'B' },
    steps: [
      { page: 'site/index.html', text: 'On the Continental EcoContact 6 card, press + to make it 2 tyres and see the exact total.' },
      { page: tyrePage(ECO, 2), text: 'This is the tyre page with 8 available (C1a). In Your 2 tyres, click tyre 2: the photos on the left change to that tyre. Click one of its thumbnails: the main image changes.' },
      { text: 'Press Add 2 tyres to cart, then Checkout.' },
      { text: 'In Check before you order (C3b), tick the confirmation, then press Continue to checkout.' },
      { text: 'Checkout (C10): enter the details (or press Demo: fill in sample details), choose Fitted at a partner shop, Mt Albert Tyre & Auto, pay by card, tick the terms and press Pay.' },
      { text: 'The confirmation (C6) shows the order and its Ready from date. The Outbox in this panel shows the confirmation email.' }
    ] },
  { id: 'S2', group: 'buying', title: 'Quantity asked in the search (Home option A)', portals: ['Customer website'],
    persons: { site: 'guest' }, options: { home: 'A' },
    steps: [
      { page: 'site/index.html', text: 'Set Tyres needed to 4.' },
      { text: 'Only models with 4 or more tyres show, each with its 4-tyre total.' }
    ] },
  { id: 'S3', group: 'buying', title: 'Only 2 left, needs 4: another brand fills the set (C1b)', portals: ['Customer website'],
    persons: { site: 'guest' }, options: { home: 'B' },
    steps: [
      { page: tyrePage(PRIMACY_C1B, 4), text: 'Michelin Primacy 4 has only 2 left and you need 4. Two Continental tyres are added, the Other brands section opens and the mixed-brand note shows.' },
      { text: 'Press Add 4 tyres to cart. The cart holds the set of 4.' }
    ] },
  { id: 'S4', group: 'buying', title: 'Only 1 left, needs 4 (C1c)', portals: ['Customer website'],
    persons: { site: 'guest' }, options: { home: 'B' },
    setup(s, now) {
      // One Michelin Primacy 4 195/65R15 is sold to someone else, so 1 is left.
      const t = s.tyres.filter((x) => x.modelId === PRIMACY_C1B && x.status === 'available').sort((a, b) => a.tread - b.tread)[0];
      if (t) Object.assign(t, { status: 'sold', soldAt: now, soldElsewhere: true });
    },
    steps: [
      { page: tyrePage(PRIMACY_C1B, 4), text: 'One Michelin Primacy 4 was sold for this scenario, so only 1 is left. Tyres of other brands fill the set of 4 (C1c).' },
      { text: 'Press Add 4 tyres to cart.' }
    ] },
  { id: 'S5', group: 'buying', title: 'Change the selection on the tyre page', portals: ['Customer website'],
    persons: { site: 'guest' }, options: { home: 'B' },
    steps: [
      { page: tyrePage(ECO, 4), text: 'Press −: the weakest tyre is removed, with Undo.' },
      { text: 'Press × on a chosen tyre to remove it, then Undo to put it back.' },
      { text: 'Tick a tyre in the list to add it. The total and Your tyres update at once.' }
    ] },
  { id: 'S6', group: 'buying', title: 'The 4-tyre limit', portals: ['Customer website'],
    persons: { site: 'guest' }, options: { home: 'B' },
    steps: [
      { page: 'site/index.html', text: 'On one card, make it 2 tyres and press Add 2 to cart. A Product added to cart notice shows, then their tyre page opens.' },
      { page: 'site/index.html', text: 'Back in the shop, on another card, make it 3 tyres and press Add 3 to cart: it is blocked, and the pop-up explains the limit.' },
      { page: tyrePage(ECO, 4), text: 'On a tyre page, + stops at 4, and ticking a fifth tyre is refused.' }
    ] },
  { id: 'S7', group: 'buying', title: 'A tyre sells while you look', portals: ['Customer website'],
    persons: { site: 'guest' }, options: { home: 'B' },
    steps: [
      { page: tyrePage(ECO, 2), text: 'Open Demo tools in this panel and use Sell a tyre to someone else on one of the chosen tyres.' },
      { text: 'Press Add 2 tyres to cart. The page shows the replacement and the new total before adding.' }
    ] },
  { id: 'S8', group: 'buying', title: 'The hold runs out during checkout', portals: ['Customer website'],
    persons: { site: 'guest' }, options: { home: 'B' }, setup: (s, now) => guestCart(s, now),
    steps: [
      { page: 'site/checkout.html', text: '2 tyres are held in the cart. Open Demo tools in this panel and press Expire my hold now.' },
      { text: 'Checkout held the same tyres again. Now press Expire my hold and sell one tyre: checkout offers the next best match and the new total before payment.' }
    ] },
  { id: 'S9', group: 'buying', title: 'Card declined, then paid', portals: ['Customer website'],
    persons: { site: 'guest' }, options: { home: 'B' }, setup(s, now) { guestCart(s, now); s.nextPayment = 'declined'; },
    steps: [
      { page: 'site/checkout.html', text: 'The next payment is set to Declined. Enter the details (or press Demo: fill in sample details) and press Pay: an error shows and the tyres stay held.' },
      { text: 'Press Pay again. The payment succeeds and the order is placed.' },
      { text: 'To see the tyres released, start again and set Next payment to Declined before each of three presses of Pay.' }
    ] },
  { id: 'S10', group: 'buying', title: 'Delivery to a private address', portals: ['Customer website', 'Admin'],
    persons: { site: 'guest', admin: 'rjohn' }, options: { home: 'B' }, setup: (s, now) => guestCart(s, now),
    steps: [
      { page: 'site/checkout.html', text: 'Choose To your address: the courier delivery fields show.' },
      { page: 'admin/rules.html', text: 'On Rules (A9), turn off To a private address and save.' },
      { page: 'site/checkout.html', text: 'To your address now shows Coming soon.' }
    ] },

  { id: 'S11', group: 'fulfilment', title: 'An order with tyres at a provider site, start to finish', portals: ['Customer website', 'Provider portal', 'Admin', 'Driver app', 'Installer shop'],
    persons: { site: 'jordan', trade: 'mt-roskill-tyres', admin: 'rjohn', driver: 'tama' },
    setup: (s, now) => backToSetAside(s, 'TW-10479', ['TW-000842', 'TW-000843'], now),
    steps: [
      { page: 'site/account/orders.html?id=TW-10479', as: { site: 'jordan' }, text: 'Jordan Lee\'s order TW-10479: 2 tyres at the base and 2 at Mt Roskill Tyres. It reads Ready from Thursday 13 Nov.' },
      { page: 'trade/provider.html', as: { trade: 'mt-roskill-tyres' }, text: 'As Mt Roskill Tyres, the two tyres are to set aside. Press Set aside on each.' },
      { page: 'admin/orders.html?id=TW-10479', as: { admin: 'rjohn' }, text: 'The order shows both provider tyres set aside and the collection run.' },
      { page: 'driver/index.html?screen=collections', as: { driver: 'tama' }, text: 'Collections: start collections, scan both tags, then press Collected. Payout lines are created.' },
      { page: 'admin/orders.html?id=TW-10479', as: { admin: 'rjohn' }, text: 'Press Mark packed, choose the shop run, then Mark dispatched.' },
      { page: 'trade/fitting-jobs.html', as: { trade: 'henderson-wheel-works' }, text: 'As Henderson Wheel Works: Mark received, Book fitting, then Mark fitted.' },
      { page: 'site/account/orders.html?id=TW-10479', as: { site: 'jordan' }, text: 'Every step is done: the order reads Fitted.' }
    ] },
  { id: 'S12', group: 'fulfilment', title: 'Provider cannot find a tyre', portals: ['Provider portal', 'Admin', 'Customer website'],
    persons: { trade: 'albany-auto-group', admin: 'rjohn', site: 'priya' },
    setup: (s, now) => backToSetAside(s, 'TW-10481', ['TW-000795'], now),
    steps: [
      { page: 'trade/provider.html', as: { trade: 'albany-auto-group' }, text: 'As Albany Auto Group, press Cannot find it on the tyre for order TW-10481.' },
      { page: 'admin/index.html', as: { admin: 'rjohn' }, text: 'Today (A1) shows the exception.' },
      { page: 'admin/orders.html?id=TW-10481', text: 'The order shows the exception. Offer the replacement.' },
      { page: 'site/account/orders.html?id=TW-10481', as: { site: 'priya' }, text: 'The customer\'s order shows the new tyre and the same total.' }
    ] },
  { id: 'S13', group: 'fulfilment', title: 'Provider does not set aside in time', portals: ['Admin'],
    persons: { admin: 'rjohn' },
    steps: [
      { page: 'admin/index.html', as: { admin: 'rjohn' }, text: 'Order TW-10483 has a tyre at Henderson Auto to set aside by 2:30 pm. Open Demo tools in this panel and press +4 working hours.' },
      { text: 'Today (A1) shows the alert: not set aside in time. The Outbox has the staff email.' }
    ] },
  { id: 'S14', group: 'fulfilment', title: 'Stock check overdue', portals: ['Provider portal', 'Admin'],
    persons: { trade: 'albany-auto-group', admin: 'rjohn' },
    steps: [
      { page: 'trade/provider.html', as: { trade: 'albany-auto-group' }, text: 'As Albany Auto Group, the stock check is late and 11 tyres are hidden. Press Confirm all 11 still here.' },
      { page: 'admin/index.html', as: { admin: 'rjohn' }, text: 'The tyres are back on the shop and the Today alert has cleared.' }
    ] },

  { id: 'S15', group: 'stock', title: 'List tyres at a provider site', portals: ['Driver app', 'Admin', 'Provider portal'],
    persons: { driver: 'tama', admin: 'rjohn', trade: 'penrose-tyre-centre' },
    steps: [
      { page: 'driver/index.html', as: { driver: 'tama' }, text: 'Choose Penrose Tyre Centre, then List at this site.' },
      { text: 'Take the 4 photos, check and grade the tyre, fit the tag, enter Rack P3, then save.' },
      { page: 'admin/inventory.html', as: { admin: 'rjohn' }, text: 'After processing, the tyre is in Inventory (A4) at the provider site, and on the shop.' },
      { page: 'trade/provider.html', as: { trade: 'penrose-tyre-centre' }, text: 'It is in Penrose Tyre Centre\'s stock (T6).' }
    ] },
  { id: 'S16', group: 'stock', title: 'Receive and grade at the base', portals: ['Admin'],
    persons: { admin: 'rjohn' },
    steps: [
      { page: 'admin/receiving.html', as: { admin: 'rjohn' }, text: 'Open the next tyre. Set Available and next stays disabled until the whole-tyre photo is added.' },
      { text: 'Add the whole-tyre photo and complete the checks, then press Set Available and next: the tyre is listed.' }
    ] },

  { id: 'S17', group: 'trade', title: 'Trade account from application to order', portals: ['Trade buyer', 'Admin'],
    persons: { admin: 'rjohn' },
    steps: [
      { page: 'trade/apply.html', text: 'Apply as a buyer and provider. The sample business is filled in: type a password, then press Submit application.' },
      { text: 'The confirmation (T2) shows the emails.' },
      { page: 'admin/trade-accounts.html', as: { admin: 'rjohn' }, text: 'Open the new application and press Approve and email.' },
      { page: (s) => { const a = s.applications.slice().sort((x, y) => (y.applied || 0) - (x.applied || 0))[0]; return 'trade/application-received.html' + (a ? '?id=' + a.id : ''); },
        text: 'In the approval email, press Sign in to my trade account. The trade dashboard (T3) opens.' },
      { page: 'trade/shop.html', text: 'Add 6 Goodyear tyres. Trade orders have no tyre limit.' },
      { text: 'Check out (T4) and place the order.' },
      { text: 'The order (T9) shows; download the tax invoice.' },
      { page: 'trade/orders.html', text: 'Orders (T5) lists the new order.' }
    ] },
  { id: 'S18', group: 'trade', title: 'Monthly provider payout', portals: ['Admin', 'Provider portal'],
    persons: { admin: 'rjohn', trade: 'mt-roskill-tyres' },
    steps: [
      { page: 'admin/partners.html?statement=ST-2026-10-mt-roskill', as: { admin: 'rjohn' }, text: 'Mt Roskill Tyres\' October statement: add an adjustment with a reason, then approve it.' },
      { text: 'Export the bank file, then mark it Paid with a reference.' },
      { page: 'trade/provider.html', as: { trade: 'mt-roskill-tyres' }, text: 'My stock and payouts (T6) shows Paid and the reference.' }
    ] },
  { id: 'S19', group: 'trade', title: 'Faulty tyre claim', portals: ['Customer website', 'Admin'],
    persons: { site: 'sam', admin: 'rjohn' },
    setup(s) { s.claims = s.claims.filter((c) => c.id !== 'CL-10311'); }, // a fresh copy: the board's claim is made again on C8
    steps: [
      { page: 'site/account/report.html?order=TW-10311', as: { site: 'sam' }, text: 'Choose the tyre, choose The tyre is faulty or damaged, add a photo and send.' },
      { page: 'admin/returns.html', as: { admin: 'rjohn' }, text: 'Returns and claims (A10) shows the claim with the tyre passport. Approve it.' },
      { page: 'admin/partners.html?statement=ST-2026-10-penrose', text: 'Penrose Tyre Centre\'s draft statement shows the deduction.' }
    ] },
  { id: 'S20', group: 'trade', title: 'Change a rule', portals: ['Admin', 'Customer website'],
    persons: { admin: 'rjohn', site: 'guest' },
    steps: [
      { page: 'admin/rules.html', as: { admin: 'rjohn' }, text: 'Set Most tyres per retail order to 2 and Cart hold time to 5 minutes, then Save changes.' },
      { page: 'site/index.html', as: { site: 'guest' }, text: 'The shop says up to 2 tyres per order.' },
      { page: tyrePage(ECO, 2), text: '+ stops at 2. Add the tyres to the cart: the timer starts at 5:00.' },
      { page: 'admin/rules.html', as: { admin: 'rjohn' }, text: 'Set the values back to 4 and 15 minutes and save, or reset the demo data.' }
    ] },
  { id: 'S21', group: 'trade', title: 'Roles', portals: ['Admin', 'Driver app'],
    persons: { admin: 'kiri' },
    steps: [
      { page: 'admin/index.html', as: { admin: 'kiri' }, text: 'As Kiri Wiremu (Warehouse), payouts, settings and users are not in the menu.' },
      { page: 'admin/index.html', as: { admin: 'tama' }, text: 'As Tama Rua (Driver), admin shows Driver app only.' },
      { page: 'driver/index.html', as: { driver: 'tama' }, text: 'Only the driver app opens for Tama.' }
    ] }
];

export const scenarioById = (id) => SCENARIOS.find((x) => x.id === id) || null;

/** The page a step opens, or null when the step continues on the current page. */
export function stepPage(state, step) {
  if (!step || !step.page) return null;
  return typeof step.page === 'function' ? step.page(state) : step.page;
}

/**
 * Applies a scenario's starting state to a fresh seed: who is signed in, the options and its own changes.
 * The running scenario is stored as { id, step } (step counts from 0).
 */
export function applyScenario(state, id, now) {
  const sc = scenarioById(id);
  if (!sc) return null;
  Object.assign(state.persons, sc.persons || {});
  Object.assign(state.options, sc.options || {});
  if (sc.setup) sc.setup(state, now);
  state.scenario = { id, step: 0 };
  return sc;
}

/** Moves the running scenario to step n and signs in the people that step needs. */
export function moveToStep(state, n) {
  const sc = state.scenario && scenarioById(state.scenario.id);
  if (!sc) return null;
  const k = Math.max(0, Math.min(n, sc.steps.length - 1));
  state.scenario.step = k;
  Object.assign(state.persons, sc.steps[k].as || {});
  return sc.steps[k];
}
