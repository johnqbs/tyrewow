// Reports (A17): sales, stock and sourcing at a glance. The figures are the board's sample figures for "Last 30
// days", scaled for the other periods; they are not counted from the demo's own orders (the demo holds a few
// dozen tyres, the sample describes a running business). Two things are live: provider stock hidden after a
// late stock check, and the ordering-health wording, which follows the rules on A9.
import { isCheckOverdue } from './providers.js';

export const PERIODS = [['week', 'This week'], ['30', 'Last 30 days'], ['quarter', 'This quarter'], ['custom', 'Custom']];
const FACTOR = { week: 0.25, 30: 1, quarter: 2.85, custom: 1 };

const BASE = {
  sales: { retail: 4120, trade: 5740 }, sold: { retail: 84, trade: 128 }, stock: 386, shelfDays: 18, kept: 88,
  weeks: [18, 22, 25, 21, 30, 34, 29, 33],
  ageing: [['0-14', 210], ['15-30', 96], ['31-60', 52], ['60+', 28]],
  grades: [['A++', 6, 68, 10, 3], ['A+', 14, 58, 9, 7], ['A', 71, 44, 8, 33], ['B', 88, 40, 7, 42], ['C', 33, 34, 6, 15]], // grade, sold, average price, bar (of 10), share %
  retailers: [['Penrose Tyre Centre', 96, 91], ['Manukau Tyre & Brake', 74, 86], ['Albany Auto Group', 58, 88], ['Henderson Wheel Works', 31, 79]],
  providers: [['penrose', 'Penrose Tyre Centre', 24, 9, 1.2, 0], ['mt-roskill', 'Mt Roskill Tyres', 9, 7, 1.0, 0], ['albany', 'Albany Auto Group', 11, 5, 1.8, 1], ['henderson-auto', 'Henderson Auto', 7, 3, 1.4, 0]],
  health: { holdsEnded: 18, justSold: 9, dropOff: 31, payFails: 4, atLimit: 6, notFound: 1 }
};
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'];
const ordinal = (n) => ORD[n] || n + 'th';

/** Everything A17 shows, for one period. */
export function reportFor(state, period, now) {
  const f = FACTOR[period] || 1;
  const r = (x) => Math.round(x * f);
  const retail = r(BASE.sales.retail), trade = r(BASE.sales.trade);
  const soldR = r(BASE.sold.retail), soldT = r(BASE.sold.trade);
  const grades = BASE.grades.map(([g, n, avg, bar, share]) => ({ grade: g, sold: r(n), avg, bar, share }));
  const s = state.settings;
  return {
    tiles: { sales: retail + trade, retail, trade, sold: soldR + soldT, soldR, soldT, stock: BASE.stock, shelfDays: BASE.shelfDays, kept: BASE.kept, rejects: 100 - BASE.kept },
    weeks: BASE.weeks.map((v, i) => ['W' + (i + 1), v]),
    ageing: BASE.ageing, over60: BASE.ageing[3][1],
    grades,
    retailers: BASE.retailers.map(([name, taken, kept]) => ({ name, taken: r(taken), kept })),
    providers: BASE.providers.map(([id, name, atSite, sold, days, notFound]) => {
      const p = state.providers.find((x) => x.id === id);
      return { id, name, atSite, hidden: !!(p && isCheckOverdue(state, p, now)), sold: r(sold), days, notFound: Math.round(notFound * Math.max(1, f)) };
    }),
    health: [
      ['Holds that ended without an order', BASE.health.holdsEnded + '%', `Tyres went back on sale after ${s.holdMinutes} minutes`],
      ['"Just sold" while viewed', String(r(BASE.health.justSold)), 'A chosen tyre sold before Add to cart'],
      ['Checkout drop-off', BASE.health.dropOff + '%', 'Opened checkout but did not pay'],
      ['Payment failures', String(r(BASE.health.payFails)), 'Declined cards and cancelled Afterpay'],
      [`Orders hitting the ${s.maxPerOrder}-tyre limit`, String(r(BASE.health.atLimit)), `Retail customers who tried to add a ${ordinal(s.maxPerOrder + 1)}`],
      ['Provider not found', String(Math.max(1, r(BASE.health.notFound))), 'Replaced or refunded']
    ]
  };
}

const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const rows = (head, list) => [head.join(',')].concat(list.map((x) => x.map(q).join(',')));
/** "Export CSV": every table on the page, one after another. */
export function reportCsv(rep, periodLabel) {
  const t = rep.tiles;
  return [
    `Tyrewow report,${q(periodLabel)},Sample figures`, '',
    ...rows(['Measure', 'Value'], [['Sales excl. GST', t.sales], ['Retail sales', t.retail], ['Trade sales', t.trade], ['Tyres sold', t.sold], ['Retail tyres', t.soldR], ['Trade tyres', t.soldT], ['Tyres in stock', t.stock], ['Average days on shelf', t.shelfDays], ['Kept after inspection %', t.kept]]), '',
    ...rows(['Week', 'Tyres sold'], rep.weeks), '',
    ...rows(['Days on the shelf', 'Tyres'], rep.ageing), '',
    ...rows(['Grade', 'Sold', 'Average price', 'Share %'], rep.grades.map((g) => [g.grade, g.sold, g.avg.toFixed(2), g.share])), '',
    ...rows(['Retailer', 'Tyres taken', 'Kept %', 'Incentive due'], rep.retailers.map((x) => [x.name, x.taken, x.kept, '[TBC]'])), '',
    ...rows(['Provider', 'At site', 'Sold', 'Days to collect', 'Not found', 'Payout'], rep.providers.map((p) => [p.name, p.atSite + (p.hidden ? ' (hidden)' : ''), p.sold, p.days.toFixed(1), p.notFound, '$[amount]'])), '',
    ...rows(['Ordering health', 'Value', 'Meaning'], rep.health)
  ].join('\n') + '\n';
}
