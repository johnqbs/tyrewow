// Milestone 9: the scenarios' starting states and step guides (js/demo/scenarios.js) and the demo tools
// (js/demo/actions.js). Each block starts from a fresh seed.
import { buildSeed, CLOCK_START } from '../data/seed.js';
import { SCENARIOS, SCENARIO_GROUPS, applyScenario, moveToStep, stepPage, scenarioById } from '../demo/scenarios.js';
import * as A from '../demo/actions.js';
import { SCREENS } from '../routes.js';
import { tick } from '../logic/tick.js';
import { cartOf, specConfirmed, addToCart } from '../logic/cart.js';
import { nz } from '../logic/time.js';

const now = CLOCK_START;
const fresh = () => buildSeed();

export default function (t) {
  // ---------- Every scenario ----------
  t('21 scenarios, S1 to S21, in the four groups', SCENARIOS.length === 21 && SCENARIOS.every((x, i) => x.id === 'S' + (i + 1)) && SCENARIOS.every((x) => SCENARIO_GROUPS.some(([g]) => g === x.group)), SCENARIOS.length);
  const routes = new Set(SCREENS.map((r) => r.route.split('?')[0]));
  SCENARIOS.forEach((sc) => {
    const s = fresh();
    let ok = true, detail = '';
    try {
      applyScenario(s, sc.id, now);
      ok = s.scenario && s.scenario.id === sc.id && s.scenario.step === 0 && sc.steps.length > 0 && !!stepPage(s, sc.steps[0]);
      sc.steps.forEach((st, k) => {
        moveToStep(s, k);
        const p = stepPage(s, st);
        if (p && !routes.has(p.split('?')[0])) { ok = false; detail = 'unknown page ' + p; }
        if (!st.text) { ok = false; detail = 'step ' + (k + 1) + ' has no text'; }
      });
      const P = s.persons;
      const people = (P.site === 'guest' || s.customers.some((c) => c.id === P.site)) && s.tradeAccounts.some((a) => a.id === P.trade) && s.staff.some((u) => u.id === P.admin) && s.staff.some((u) => u.id === P.driver);
      if (!people) { ok = false; detail = 'unknown person ' + JSON.stringify(P); }
    } catch (e) { ok = false; detail = e.message; }
    t(`${sc.id} starts from the seed, and every step opens a built screen`, ok, detail);
  });

  // ---------- Starting states ----------
  let s = fresh();
  const leftC1b = () => s.tyres.filter((x) => x.modelId === 'michelin-primacy4-195-65r15' && x.status === 'available').length;
  const before = leftC1b();
  applyScenario(s, 'S4', now);
  t('S4: one Michelin Primacy 4 is sold, so 1 is left (C1c)', before === 2 && leftC1b() === 1, `${before} → ${leftC1b()}`);

  s = fresh(); applyScenario(s, 'S2', now);
  t('S2: Home option A, as a guest', s.options.home === 'A' && s.persons.site === 'guest');

  s = fresh(); applyScenario(s, 'S8', now);
  let c = cartOf(s, 'guest');
  t('S8: the guest cart holds 2 tyres with Check before you order ticked', c && c.status === 'held' && c.serials.length === 2 && specConfirmed(s, 'guest'), c && c.serials.length);

  s = fresh(); applyScenario(s, 'S9', now);
  t('S9: the next payment is Declined', s.nextPayment === 'declined' && cartOf(s, 'guest').serials.length === 2);

  s = fresh(); applyScenario(s, 'S11', now);
  const o79 = s.orders.find((o) => o.id === 'TW-10479');
  const two = ['TW-000842', 'TW-000843'].map((x) => s.tyres.find((y) => y.serial === x));
  t('S11: a fresh copy of TW-10479, its Mt Roskill tyres back to set aside, Jordan signed in', two.every((x) => x.status === 'awaiting-provider' && x.setAsideBy > now && !x.setAsideAt) && o79.status === 'Awaiting provider'
    && !s.runs.some((r) => r.stops.includes('TW-000842')) && s.persons.site === 'jordan' && s.persons.trade === 'mt-roskill-tyres', o79.status);
  moveToStep(s, 5);
  t('S11 step 6 signs in Henderson Wheel Works', s.persons.trade === 'henderson-wheel-works');

  s = fresh(); applyScenario(s, 'S12', now);
  const o81 = s.orders.find((o) => o.id === 'TW-10481');
  t('S12: TW-000795 is back to set aside and TW-10481 has no exception yet', s.tyres.find((x) => x.serial === 'TW-000795').status === 'awaiting-provider' && !o81.exception && o81.status === 'Awaiting provider' && s.persons.trade === 'albany-auto-group');

  s = fresh(); applyScenario(s, 'S13', now);
  const late = tick(s, A.clockTarget(now, '4wh')).late;
  t('S13: +4 working hours passes the set-aside deadline for TW-10483', late.includes('TW-000851'), late.join(', '));

  s = fresh(); applyScenario(s, 'S19', now);
  t('S19: the board\'s claim is taken out, so TW-10311 can be reported again', !s.claims.some((x) => x.id === 'CL-10311') && A.faultyCandidates(s).some((x) => x.orderId === 'TW-10311'));

  s = fresh(); applyScenario(s, 'S21', now);
  moveToStep(s, 1);
  t('S21: step 1 is Kiri (Warehouse), step 2 signs admin in as Tama (Driver)', s.persons.admin === 'tama' && moveToStep(s, 0) && s.persons.admin === 'kiri');

  s = fresh(); applyScenario(s, 'S17', now);
  s.applications.push({ id: 'app-new', business: 'New Tyres Ltd', wants: ['Buyer'], applied: now + 1000, status: 'Pending', contact: { name: 'A B', email: 'a@example.co.nz' } });
  t('S17 step 4 opens the newest application\'s confirmation page', stepPage(s, scenarioById('S17').steps[3]) === 'trade/application-received.html?id=app-new');
  t('moveToStep keeps the step within the scenario', moveToStep(s, 99) && s.scenario.step === scenarioById('S17').steps.length - 1);

  // ---------- Clock ----------
  const at = (ms) => { const p = nz(ms); return `${p.wd} ${p.d}/${p.m} ${p.h}:${String(p.min).padStart(2, '0')}`; };
  t('Clock: +15 minutes and +1 hour', A.clockTarget(now, '15m') - now === 900000 && A.clockTarget(now, '1h') - now === 3600000);
  t('Clock: +4 working hours from Tue 10:30 am is 2:30 pm the same day', at(A.clockTarget(now, '4wh')) === '2 11/11 14:30', at(A.clockTarget(now, '4wh')));
  t('Clock: next collection run day is Thursday at 8 am', at(A.clockTarget(now, 'run')) === '4 13/11 8:00', at(A.clockTarget(now, 'run')));
  t('Clock: +14 days', at(A.clockTarget(now, '14d')) === '2 25/11 10:30', at(A.clockTarget(now, '14d')));
  t('Clock: end of month moves to the 1st at 8 am', at(A.clockTarget(now, 'month')).endsWith(' 1/12 8:00'), at(A.clockTarget(now, 'month')));
  s = fresh();
  tick(s, now);
  s.payoutLines.push({ providerId: 'mt-roskill', serial: 'TW-000842', amount: 20, at: now });
  const made = tick(s, A.clockTarget(now, 'month')).statements;
  t('Clock: passing the month end makes the November draft statement', made.length === 1 && made[0].id === 'ST-2026-11-mt-roskill', made.map((x) => x.id).join());

  // ---------- Stock ----------
  s = fresh();
  const groups = A.sellableTyres(s, { myKey: 'guest', modelId: 'continental-ecocontact6-195-65r15', chosen: ['TW-001041'] });
  t('Sell a tyre: the chosen tyres come first, then the model, then the rest of the shop', groups[0].label === 'Chosen on this page' && groups[0].tyres[0].serial === 'TW-001041' && groups[1].label === 'This tyre', groups.map((g) => g.label).join(', '));
  t('Sell a tyre: background stock is not offered', groups.every((g) => g.tyres.every((x) => !x.background)));
  const sold = A.sellTyre(s, 'TW-001041', now, 'guest');
  t('Sell a tyre: an available tyre becomes Sold', sold && sold.status === 'sold' && sold.soldElsewhere);
  addToCart(s, 'sam', ['TW-001042'], now, 'continental-ecocontact6-195-65r15');
  A.sellTyre(s, 'TW-001042', now, 'guest');
  t('Sell a tyre: a tyre held by another cart is taken off that cart', !cartOf(s, 'sam').serials.includes('TW-001042') && s.tyres.find((x) => x.serial === 'TW-001042').status === 'sold');
  addToCart(s, 'guest', ['TW-001043'], now, 'continental-ecocontact6-195-65r15');
  t('Sell a tyre: my own held tyre is not offered or sold', A.sellTyre(s, 'TW-001043', now, 'guest') === null && !A.sellableTyres(s, { myKey: 'guest' }).some((g) => g.tyres.some((x) => x.serial === 'TW-001043')));

  s = fresh(); applyScenario(s, 'S8', now);
  const first = cartOf(s, 'guest').serials[0];
  t('Expire my hold and sell one tyre: the hold ends and the first held tyre is sold', A.expireAndSell(s, 'guest', now) === first && s.tyres.find((x) => x.serial === first).status === 'sold' && cartOf(s, 'guest').status === 'expired');
  t('Expire my hold and sell one tyre: nothing held, nothing done', A.expireAndSell(s, 'guest', now) === null);

  // ---------- Providers ----------
  s = fresh();
  t('Provider cannot find a tyre: offers sold tyres at provider sites', A.providerSoldTyres(s).map((x) => x.serial).includes('TW-000848') && A.providerSoldTyres(s).every((x) => x.location === 'site' && x.orderId));
  const o84 = A.providerCannotFind(s, 'TW-000848', now);
  t('Provider cannot find a tyre: Not found, and the order needs action', s.tyres.find((x) => x.serial === 'TW-000848').status === 'not-found' && o84.status === 'Needs action' && o84.exception.serial === 'TW-000848');
  t('Provider cannot find a tyre: an unsold tyre is refused', A.providerCannotFind(s, 'TW-001041', now) === null);
  s = fresh();
  const hid = A.makeCheckOverdue(s, 'penrose', now);
  t('Make a stock check overdue: the provider\'s unsold tyres are hidden', hid.length > 0 && hid.every((x) => s.tyres.find((y) => y.serial === x).status === 'hidden'), hid.length);

  // ---------- Customers and trade ----------
  s = fresh();
  const pick = A.faultyCandidates(s)[0];
  const cl = A.reportFaulty(s, pick.orderId, pick.serial, now);
  t('Report a faulty tyre: a New claim on a delivered order, as from C8', cl && cl.status === 'New' && cl.orderId === pick.orderId && s.claims[0] === cl, pick.label);
  t('Report a faulty tyre: the same tyre is not offered again', !A.faultyCandidates(s).some((x) => x.serial === pick.serial));
  s = fresh();
  const appr = A.approveAll(s, now);
  t('Approve all trade applications: all 3 approved with the roles they asked for, and emailed', appr.length === 3 && s.applications.every((a) => a.status === 'Approved')
    && appr.every((x) => x.account.roles.join() === x.app.wants.join() && x.messages.length === 1), appr.length);
}
