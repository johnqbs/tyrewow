// All sample data for the prototype. Sources: the A and T boards (people, providers, orders,
// serials, statements), Main-v8-2 (the 12 home models and their stock) and the C1b units() list
// (the 195/65R15 Asymmetric tyre-page group). See BRIEF.md "Mock data".
// buildSeed() returns a fresh state object; it is deterministic, so Reset always gives the same data.

import { seedMasterLists, MASTER_TOTALS } from './master-lists.js';
import { TEMPLATES } from './templates.js';

export const SEED_VERSION = 7; // bump when the seed changes, so stored demo states start again

// Tuesday 11 November 2026, 10:30 am NZDT.
// The boards' weekdays (Tue 11 Nov, Thu 13 Nov, Mon 10 Nov) follow the 2025 calendar, so the demo clock
// runs on 2025 dates and the display adds DISPLAY_YEAR_OFFSET to every year shown (see ui/format.js).
export const DISPLAY_YEAR_OFFSET = 1;
const shift = (iso) => iso.replace(/^2026-/, '2025-');
export const CLOCK_START = Date.parse(shift('2026-11-11T10:30:00') + '+13:00');
const at = (iso) => Date.parse(shift(iso) + '+13:00');

// ---------- Catalogue ----------
const slug = (brand, model, size) => {
  const m = size.match(/^(\d+)\/(\d+)R(\d+)/);
  return [brand, model.replace(/[^a-z0-9]/gi, ''), m[1], m[2] + 'r' + m[3]].join('-').toLowerCase();
};
function model(brand, name, size, rating, pattern, opts = {}) {
  const m = size.match(/^(\d+)\/(\d+)R(\d+)/);
  const id = opts.id || slug(brand, name, size) + (opts.idSuffix || '');
  return {
    id, brand, model: name, width: +m[1], profile: +m[2], rim: +m[3], size, rating,
    pattern, isNew: !!opts.isNew, year: opts.year || null, newPrice: opts.isNew ? 59 : null,
    image: 'assets/tyre-representative.jpg'
  };
}

// The 12 home models (Main-v8-2 `data`), in board order, with their stock counts and tread ranges.
const HOME = [
  { b: 'Continental', m: 'EcoContact 6', s: '195/65R15', r: '91H', t: 'Asymmetric', left: 8, units: [[8.0, 2023], [7.5, 2023], [7.0, 2022], [6.5, 2022], [6.0, 2021], [5.5, 2021], [4.5, 2020], [4.0, 2020]], serials: ['TW-001041', 'TW-001042', 'TW-001043', 'TW-001044', 'TW-001045', 'TW-001046', 'TW-001047', 'TW-001048'] },
  { b: 'Goodyear', m: 'Assurance MaxGuard', s: '195/65R15', r: '91V', t: 'Non-directional', left: 4, dmin: 6.0, dmax: 7.5, named: { 6.5: ['TW-000811', 2020, 'B4'] } },
  { b: 'Hankook', m: 'Dynapro HP2', s: '225/55R18', r: '98H', t: 'Asymmetric', left: 2, dmin: 6.0, dmax: 6.5 },
  { b: 'Michelin', m: 'Primacy 4', s: '205/55R16', r: '91V', t: 'Asymmetric', left: 3, dmin: 7.5, dmax: 8.0 },
  { b: 'Yokohama', m: 'Geolandar SUV G055', s: '225/55R18', r: '98H', t: 'Asymmetric', left: 4, dmin: 5.5, dmax: 7.5 },
  { b: 'Bridgestone', m: 'Turanza T005', s: '205/60R16', r: '92H', t: 'Asymmetric', left: 4, isNew: true, year: 2022 },
  { b: 'Continental', m: 'PremiumContact 6', s: '215/55R17', r: '94V', t: 'Asymmetric', left: 6, dmin: 5.0, dmax: 7.5 },
  { b: 'Michelin', m: 'Energy Saver+', s: '185/65R15', r: '88H', t: 'Non-directional', left: 1, dmin: 6.5, dmax: 6.5 },
  { b: 'Goodyear', m: 'EfficientGrip Performance', s: '205/55R16', r: '91V', t: 'Asymmetric', left: 5, dmin: 6.0, dmax: 8.5 },
  { b: 'Hankook', m: 'Ventus Prime 3', s: '205/60R16', r: '92V', t: 'Asymmetric', left: 4, isNew: true, year: 2023 },
  { b: 'Yokohama', m: 'BluEarth-GT AE51', s: '215/55R17', r: '94V', t: 'Asymmetric', left: 3, dmin: 6.0, dmax: 7.0 },
  { b: 'Bridgestone', m: 'Ecopia EP150', s: '185/65R15', r: '88H', t: 'Non-directional', left: 2, dmin: 6.0, dmax: 6.5 }
];

// The rest of the C1b group: 195/65R15 Asymmetric (C1b units()). Continental is the home model above.
const C1B_GROUP = [
  { b: 'Michelin', m: 'Primacy 4', s: '195/65R15', r: '91H', t: 'Asymmetric', units: [['TW-004402', 8.0, 2023], ['TW-004403', 7.5, 2023]] },
  { b: 'Goodyear', m: 'EfficientGrip Performance', s: '195/65R15', r: '91V', t: 'Asymmetric', units: [['TW-002210', 7.5, 2023], ['TW-002211', 7.0, 2022], ['TW-002212', 6.5, 2022], ['TW-002213', 6.0, 2021]] },
  { b: 'Bridgestone', m: 'Ecopia EP300', s: '195/65R15', r: '91V', t: 'Asymmetric', units: [['TW-003107', 6.5, 2022], ['TW-003108', 6.0, 2021], ['TW-003109', 5.5, 2021]] }
];

// Models named on the admin and portal boards that are not in the shop listing above.
const OTHER_MODELS = [
  ['Bridgestone', 'Turanza T005', '205/60R16', '92H', 'Asymmetric', { idSuffix: '-used' }],
  ['Toyo', 'Proxes T1R', '205/55R16', '91V', 'Directional'],
  ['Maxxis', 'MT753', '215/75R15', '100S', 'Non-directional'],
  ['Goodyear', 'Wrangler AT', '215/75R15', '100S', 'Non-directional'],
  ['Hankook', 'Kinergy Eco2', '195/65R15', '91H', 'Asymmetric'],
  ['Hankook', 'Ventus Prime 3', '205/55R16', '91V', 'Asymmetric'],
  ['Continental', 'PremiumContact 6', '205/55R16', '91V', 'Asymmetric'],
  ['Yokohama', 'BluEarth-GT AE51', '205/55R16', '91V', 'Asymmetric']
];

// ---------- People and partners ----------
const PROVIDERS = [
  { id: 'penrose', name: 'Penrose Tyre Centre', area: 'Penrose', kind: 'retailer and provider', tradeId: 'penrose-tyre-centre', address: '2 Sample Street, Penrose, Auckland', hours: 'Mon to Fri, 8 am to 5 pm', payoutRule: 'Standard table', settlement: 'Monthly', lastCheck: at('2026-11-07T09:00:00'), reliability: { supplied: 41, notFound: 0 }, active: true },
  { id: 'mt-roskill', name: 'Mt Roskill Tyres', area: 'Mt Roskill', kind: 'also buys and fits', tradeId: 'mt-roskill-tyres', address: '5 Sample Road, Mt Roskill, Auckland', hours: 'Mon to Fri, 8 am to 5 pm', payoutRule: 'Standard table', settlement: 'Monthly', lastCheck: at('2026-11-07T09:00:00'), reliability: { supplied: 19, notFound: 0 }, active: true, contact: { mobile: '021 000 0002', email: 'alex@example.co.nz' }, bank: '4417' },
  { id: 'henderson-auto', name: 'Henderson Auto', area: 'Henderson', kind: 'provider', tradeId: 'henderson-auto', address: '6 Demo Street, Henderson, Auckland', hours: 'Mon to Fri, 8 am to 5 pm', payoutRule: 'Standard table', settlement: 'Monthly', lastCheck: at('2026-11-04T09:00:00'), reliability: { supplied: 9, notFound: 0 }, active: true },
  { id: 'albany', name: 'Albany Auto Group', area: 'Albany', kind: 'provider', tradeId: 'albany-auto-group', address: '7 Example Lane, Albany, Auckland', hours: 'Mon to Fri, 8 am to 5 pm', payoutRule: 'Standard table', settlement: 'Monthly', lastCheck: at('2026-10-26T09:00:00'), reliability: { supplied: 12, notFound: 1 }, active: true }
];

// Installer shops. km is the C10 board's distance from the default area (Mt Roskill); fitLag is how many working
// days after delivery the shop's next free fitting is (C10: Thu, Fri, Mon, Tue for the four shops on the board).
const SHOPS = [
  { id: 'mt-albert', name: 'Mt Albert Tyre & Auto', area: 'Mt Albert', address: '1 Example Road, Mt Albert, Auckland', km: 3.2, fitLag: 0, tradeId: 'mt-albert-tyre-auto', active: true, jobs: 12, fitted: 9 },
  { id: 'penrose-shop', name: 'Penrose Tyre Centre', area: 'Penrose', address: '2 Sample Street, Penrose, Auckland', km: 8.9, fitLag: 1, tradeId: 'penrose-tyre-centre', active: true, jobs: 8, fitted: 8 },
  { id: 'henderson-ww', name: 'Henderson Wheel Works', area: 'Henderson', address: '3 Placeholder Ave, Henderson, Auckland', km: 14.1, fitLag: 2, tradeId: 'henderson-wheel-works', active: true, jobs: 5, fitted: 4 },
  { id: 'manukau', name: 'Manukau Tyre & Brake', area: 'Manukau', address: '4 Demo Drive, Manukau, Auckland', km: 17.6, fitLag: 3, tradeId: 'manukau-tyre-brake', active: false, jobs: 0, fitted: 0 },
  { id: 'mt-roskill-shop', name: 'Mt Roskill Tyres', area: 'Mt Roskill', address: '5 Sample Road, Mt Roskill, Auckland', km: 5.4, fitLag: 1, tradeId: 'mt-roskill-tyres', active: true, jobs: 12, fitted: 9 }
];

const TRADE_ACCOUNTS = [
  { id: 'mt-roskill-tyres', name: 'Mt Roskill Tyres', legal: 'Mt Roskill Tyres Ltd', nzbn: '9429 0000 00001', roles: ['Buyer', 'Installer', 'Provider'], tier: 'Standard trade', contact: { name: 'Alex', email: 'alex@example.co.nz', phone: '021 000 0002' }, status: 'Active', providerId: 'mt-roskill', shopId: 'mt-roskill-shop', priorOrders: { n: 4, last: at('2026-11-05T12:00:00') }, address: '5 Example Street, Mt Roskill, Auckland', sizes: ['195/65R15', '205/55R16', '225/55R18', '235/45R17'] },
  { id: 'albany-auto-group', name: 'Albany Auto Group', nzbn: '9429 0000 00002', roles: ['Buyer', 'Provider'], tier: 'Volume', status: 'Active', providerId: 'albany', priorOrders: { n: 12, last: at('2026-11-10T12:00:00') }, address: '7 Example Lane, Albany, Auckland', sizes: ['205/55R16', '215/55R17'] },
  { id: 'penrose-tyre-centre', name: 'Penrose Tyre Centre', nzbn: '9429 0000 00006', roles: ['Installer', 'Provider'], tier: null, status: 'Active', providerId: 'penrose', shopId: 'penrose-shop' },
  { id: 'henderson-auto', name: 'Henderson Auto', nzbn: '9429 0000 00007', roles: ['Provider'], tier: null, status: 'Active', providerId: 'henderson-auto' },
  { id: 'manukau-tyre-brake', name: 'Manukau Tyre & Brake', nzbn: '9429 0000 00008', roles: ['Buyer', 'Installer'], tier: 'Standard trade', status: 'Active', shopId: 'manukau', priorOrders: { n: 5, last: at('2026-11-08T12:00:00') }, address: '4 Demo Drive, Manukau, Auckland', sizes: ['195/65R15', '205/60R16'] },
  { id: 'auckland-wheel-tyre', name: 'Auckland Wheel & Tyre', nzbn: '9429 0000 00009', roles: ['Buyer'], tier: 'Standard trade', status: 'Active', priorOrders: { n: 8, last: at('2026-11-09T12:00:00') }, address: '9 Sample Avenue, Grey Lynn, Auckland', sizes: ['205/55R16', '225/55R18'], contact: { name: 'Pita Ngata', email: 'pita@example.co.nz', phone: '09 000 0009' } },
  { id: 'mt-albert-tyre-auto', name: 'Mt Albert Tyre & Auto', nzbn: '9429 0000 00010', roles: ['Installer'], tier: null, status: 'Active', shopId: 'mt-albert' },
  { id: 'henderson-wheel-works', name: 'Henderson Wheel Works', nzbn: '9429 0000 00011', roles: ['Installer'], tier: null, status: 'Active', shopId: 'henderson-ww' },
  { id: 'mt-albert-tyres', name: 'Mt Albert Tyres', nzbn: '9429 0000 00012', roles: ['Buyer'], tier: 'Standard trade', status: 'Active', address: '12 Example Road, Mt Albert, Auckland' }
];

const APPLICATIONS = [
  { id: 'app-glen-eden', business: 'Glen Eden Tyres Ltd', nzbn: '9429 0000 00003', wants: ['Buyer', 'Provider'], applied: at('2026-11-10T09:00:00'), docs: 'Agreement signed', agreementSignedAt: at('2026-11-10T09:00:00'), site: '12 Example Road, Glen Eden', area: 'Glen Eden', contact: { name: 'Rangi Hohaia', email: 'rangi@example.co.nz', phone: '09 000 0003' }, status: 'Pending' },
  { id: 'app-pukekohe', business: 'Pukekohe Tyre Shop', nzbn: '9429 0000 00004', wants: ['Installer'], applied: at('2026-11-05T09:00:00'), docs: 'Docs added', site: '20 Sample Street, Pukekohe', area: 'Pukekohe', contact: { name: 'Sione Taufa', email: 'sione@example.co.nz', phone: '09 000 0004' }, status: 'Pending' },
  { id: 'app-kumeu', business: 'Kumeu Auto Centre', nzbn: '9429 0000 00005', wants: ['Buyer'], applied: at('2026-11-04T09:00:00'), docs: 'No docs', area: 'Kumeu', contact: { name: 'Dana Wills', email: 'dana@example.co.nz', phone: '09 000 0005' }, status: 'Pending' }
];

const CUSTOMERS = [
  { id: 'sam', first: 'Sam', last: 'Taylor', email: 'sam.taylor@example.co.nz', mobile: '021 000 0000', addresses: [{ street: '12 Example Street', unit: '', suburb: 'Mt Roskill', city: 'Auckland', postcode: '1041' }] },
  { id: 'jordan', first: 'Jordan', last: 'Lee', email: 'jordan.lee@example.co.nz', mobile: '021 000 0001', addresses: [] },
  { id: 'priya', first: 'Priya', last: 'K.', email: 'priya@example.co.nz', mobile: '021 000 0003', addresses: [] },
  { id: 'mei', first: 'Mei', last: 'C.', email: 'mei@example.co.nz', mobile: '021 000 0004', addresses: [] },
  { id: 'alex-r', first: 'Alex', last: 'R.', email: 'alex.r@example.co.nz', mobile: '021 000 0005', addresses: [] }
];

const STAFF = [
  { id: 'rjohn', name: 'R. John', initials: 'RJ', email: 'john@tyrewow.example', role: 'Owner', status: 'Active', lastActive: 'Today, 8:02', twoStep: true },
  { id: 'mere', name: 'Mere Tane', initials: 'MT', email: 'mere@tyrewow.example', role: 'Operations', status: 'Active', lastActive: 'Today, 7:55', twoStep: true, mobile: '021 000 0000', driverApp: true },
  { id: 'kiri', name: 'Kiri Wiremu', initials: 'KW', email: 'kiri@tyrewow.example', role: 'Warehouse', status: 'Active', lastActive: 'Yesterday', twoStep: true },
  { id: 'tama', name: 'Tama Rua', initials: 'TR', email: 'tama@tyrewow.example', role: 'Driver', status: 'Active', lastActive: 'Today, 6:40', twoStep: false },
  { id: 'aroha', name: 'Aroha Pene', initials: 'AP', email: 'aroha@tyrewow.example', role: 'Support', status: 'Active', lastActive: '6 Nov', twoStep: true },
  { id: 'hemi', name: 'Hemi Lord', initials: 'HL', email: 'hemi@tyrewow.example', role: 'Finance', status: 'Invited', lastActive: 'Not yet signed in', twoStep: false }
];

// A16 board entries, newest first: [when, who, portal, where, what happened, detail, extra].
// ref and short tie an entry to its master list for A14 "Recent changes".
const AUDIT_SEED = [
  ['2026-11-11T09:14:00', 'Albany Auto Group', 'provider', 'Orders', 'Reported "Cannot find it" for TW-000795', 'Order TW-10481. Alert sent to staff'],
  ['2026-11-10T17:01:00', 'Mt Roskill Tyres', 'provider', 'Orders', 'Set aside 2 tyres', 'TW-000842, TW-000843 · order TW-10479'],
  ['2026-11-10T16:40:00', 'Hemi Lord', 'admin', 'Payouts', 'Added a deduction to a statement', 'Mt Roskill Tyres, October · TW-000702, faulty return'],
  ['2026-11-10T09:02:00', 'R. John', 'admin', 'Rules', 'Changed most tyres per retail order', 'Not set → 4'],
  ['2026-11-09T15:42:00', 'R. John', 'admin', 'Pricing', 'Changed trade price, 15 inch, 5.0 to 6.9 mm', 'Trade $38.00 → $39.00'],
  ['2026-11-09T14:10:00', 'Kiri Wiremu', 'admin', 'Grading', 'Graded tyre TW-000812', 'Grade B → A, tread 6.5 mm'],
  ['2026-11-09T11:30:00', 'Mere Tane', 'admin', 'Trade accounts', 'Approved Mt Roskill Tyres Ltd', 'Standard trade, Deals on, Installer on'],
  ['2026-11-09T09:05:00', 'Aroha Pene', 'admin', 'Returns', 'Declined claim for TW-09987', 'Fault-free tyre'],
  ['2026-11-08T16:20:00', 'R. John', 'admin', 'Users and roles', 'Invited Hemi Lord', 'Role: Finance'],
  ['2026-11-08T13:48:00', 'Mere Tane', 'admin', 'Master data', 'Added reject reason', 'Cracking or dry rot', { ref: 'reject-reasons', short: 'Added "Cracking or dry rot"' }],
  ['2026-11-08T08:12:00', 'Tama Rua', 'driver', 'Sign-in', 'Signed in on the driver app', 'Phone, Auckland'],
  ['2026-11-07T17:02:00', 'R. John', 'admin', 'Settings', 'Changed cart hold time', '10 → 15 minutes'],
  ['2026-11-07T10:40:00', 'Kiri Wiremu', 'admin', 'Inventory', 'Moved tyre TW-000790', 'Bay B-04 → Bay A-12'],
  ['2026-10-28T15:20:00', 'R. John', 'admin', 'Master data', 'Renamed reject reason', '"Too old" → "Too old (year made)"', { ref: 'reject-reasons', short: 'Renamed "Too old" to "Too old (year made)"' }],
  ['2026-10-28T15:12:00', 'R. John', 'admin', 'Master data', 'Reordered reject reasons', '', { ref: 'reject-reasons', short: 'Reordered the list' }]
];

// Admin modules, in sidebar order (A1), with the A12 module each one belongs to.
export const MODULES = ['today', 'orders', 'collections', 'returns', 'inventory', 'receiving', 'catalogue', 'trade', 'partners', 'statements', 'rules', 'reports', 'users', 'master', 'settings', 'audit'];
const ALL = Object.fromEntries(MODULES.map((m) => [m, 'VCEAX']));
const only = (map) => Object.fromEntries(MODULES.map((m) => [m, map[m] || '']));
// Permission letters: V view, C create, E edit, A approve, X export. Warehouse is copied from the A12 board;
// the other roles follow each role's description on A12.
const ROLES = [
  { id: 'Owner', locked: true, desc: 'Everything, including users and settings', perms: ALL, data: { source: true, money: true, contacts: true, locations: true, payouts: true, driverApp: true } },
  { id: 'Operations', desc: 'Runs the day: orders, stock, accounts, rules', perms: only({ today: 'V', orders: 'VCEX', collections: 'VCE', returns: 'VE', inventory: 'VCEX', receiving: 'VCE', catalogue: 'VCE', trade: 'VCEA', partners: 'VE', statements: 'V', rules: 'VE', reports: 'VX', master: 'VCE', audit: 'V' }), data: { source: true, money: true, contacts: true, locations: true, payouts: false, driverApp: false } },
  { id: 'Warehouse', desc: 'Receiving, grading, inventory, packing', perms: only({ today: 'V', orders: 'VE', collections: 'VE', returns: 'V', inventory: 'VCEX', receiving: 'VCE', catalogue: 'V', master: 'V' }), data: { source: true, money: false, contacts: false, locations: true, payouts: false, driverApp: false } },
  { id: 'Driver', desc: 'Driver app only: sourcing, listing at provider sites, collections', perms: only({}), data: { source: true, money: false, contacts: false, locations: true, payouts: false, driverApp: true } },
  { id: 'Support', desc: 'Orders, returns and customer messages', perms: only({ today: 'V', orders: 'VE', returns: 'VCE', inventory: 'V', trade: 'V' }), data: { source: false, money: true, contacts: true, locations: false, payouts: false, driverApp: false } },
  { id: 'Finance', desc: 'Invoices, provider statements, payouts and reports. Approves statements. Cannot edit stock', perms: only({ today: 'V', orders: 'VX', inventory: 'V', trade: 'V', partners: 'VEX', statements: 'VEAX', reports: 'VX', audit: 'V' }), data: { source: false, money: true, contacts: true, locations: false, payouts: true, driverApp: false } },
  { id: 'Read-only', desc: 'Can look, cannot change', perms: Object.fromEntries(MODULES.map((m) => [m, m === 'users' || m === 'settings' ? '' : 'V'])), data: { source: true, money: true, contacts: false, locations: true, payouts: false, driverApp: false } }
];

// A9 values on the board.
const SETTINGS = {
  maxPerOrder: 4, holdMinutes: 15, holdMaxMinutes: 30, paymentPendingMinutes: 20, failedPaymentsBeforeRelease: 3, homeStartQty: 1,
  matchRating: true, pickRule: 'deepest', warningMm: 2, equalWithinMm: 0.5, otherBrandsBeforeShowAll: 4,
  minTreadMm: 3.0, oldestYear: 2016,
  priceBands: [
    { from: 7.0, retail: 59, trade: 45, label: '7.0 mm and over' },
    { from: 5.0, retail: 49, trade: 39, label: '5.0 to 6.9 mm' },
    { from: 3.0, retail: 39, trade: 29, label: '[3.0] to 4.9 mm' }
  ],
  payoutRule: 'fixed', payoutEarned: 'collection', settlement: 'monthly', setAsideHours: 4, stockCheckDays: 14, reinspectDays: 90,
  collectionLeadDays: 1, providersSeePrice: false,
  fittingShops: true, privateDelivery: true, afterpay: true, deals: true,
  returnTransportByCustomer: true, chargeFaultyToProvider: true,
  weeklyReport: true, // A17 "Send this weekly"
  gstRate: 0.15
};

// ---------- Tyres ----------
function yearFor(d) { return d >= 7.5 ? 2023 : d >= 6.5 ? 2022 : d >= 5.5 ? 2021 : d >= 4.5 ? 2020 : 2019; }
const PHOTOS_ALL = { whole: true, side: true, tread: true, date: true };

function tyre(serial, modelId, tread, year, extra = {}) {
  return Object.assign({
    serial, modelId, tread, year, grade: 'A', owner: 'tyrewow', providerId: null, location: 'base', bay: 'Rack B1',
    status: 'available', priceOverride: null, tradeOverride: null, payout: null,
    photos: Object.assign({}, PHOTOS_ALL), listedAt: at('2026-10-20T10:00:00'), confirmedAt: null,
    orderId: null, holdId: null, background: false, sourcedAt: at('2026-10-20T10:00:00'), sourcePoint: 'Penrose Tyre Centre', history: []
  }, extra);
}
const gradeFor = (d) => d >= 8 ? 'A++' : d >= 7 ? 'A+' : d >= 6 ? 'A' : d >= 5 ? 'B' : 'C';

export function buildSeed() {
  const catalogue = [];
  const tyres = [];
  const add = (t) => { t.grade = t.grade === 'A' ? gradeFor(t.tread || 8) : t.grade; tyres.push(t); return t; };
  const used = new Set();
  const take = (s) => { used.add(s); return s; };

  // Home models and their units, all at the base.
  let next = 5001;
  const homeIds = [];
  HOME.forEach((h) => {
    const mdl = model(h.b, h.m, h.s, h.r, h.t, { isNew: h.isNew, year: h.year });
    catalogue.push(mdl); homeIds.push(mdl.id);
    let units;
    if (h.units) units = h.units.map(([d, y]) => [d, y]);
    else if (h.isNew) units = Array.from({ length: h.left }, () => [null, h.year]);
    else units = Array.from({ length: h.left }, (_, k) => {
      const f = h.left === 1 ? 0 : k / (h.left - 1);
      const d = Math.round((h.dmax - f * (h.dmax - h.dmin)) * 2) / 2; // same spread as Main-v8-2 unitsOf()
      return [d, yearFor(d)];
    });
    units.forEach(([d, y], k) => {
      const named = h.named && d != null && h.named[d];
      const serial = h.serials ? h.serials[k] : named && !used.has(named[0]) ? named[0] : 'TW-00' + (next++);
      add(tyre(take(serial), mdl.id, d, named ? named[1] : y, { bay: named ? 'Rack ' + named[2] : 'Rack ' + 'ABCD'[k % 4] + (1 + (k % 4)), grade: h.isNew ? 'New' : 'A' }));
    });
  });

  C1B_GROUP.forEach((g) => {
    const mdl = model(g.b, g.m, g.s, g.r, g.t);
    catalogue.push(mdl);
    g.units.forEach(([s, d, y]) => add(tyre(take(s), mdl.id, d, y, { bay: 'Rack B2' })));
  });

  OTHER_MODELS.forEach(([b, m, s, r, t, o]) => catalogue.push(model(b, m, s, r, t, o)));
  const id = (b, m, s, suffix = '') => slug(b, m, s) + suffix;

  // Named serials from the admin and portal boards (A1, A3, A4, A5, A7, A10, T3, T6, T7).
  const NAMED = [
    // Order TW-10479 (Jordan Lee): 2 at the base, 2 at Mt Roskill Tyres, set aside (A4, A5, T6)
    ['TW-000810', id('Hankook', 'Dynapro HP2', '225/55R18'), 8.0, 2022, { bay: 'Rack C2', status: 'sold', orderId: 'TW-10479', priceOverride: 69 }],
    ['TW-000830', id('Hankook', 'Dynapro HP2', '225/55R18'), 7.5, 2022, { bay: 'Rack C2', status: 'sold', orderId: 'TW-10479', priceOverride: 65 }],
    ['TW-000842', id('Yokohama', 'Geolandar SUV G055', '225/55R18'), 7.5, 2022, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 3', status: 'set-aside', orderId: 'TW-10479', priceOverride: 59, listedAt: at('2026-10-28T11:00:00'), confirmedAt: at('2026-11-07T09:00:00') }],
    ['TW-000843', id('Yokohama', 'Geolandar SUV G055', '225/55R18'), 7.0, 2021, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 3', status: 'set-aside', orderId: 'TW-10479', priceOverride: 55, listedAt: at('2026-10-28T11:00:00'), confirmedAt: at('2026-11-07T09:00:00') }],
    // Sold this morning at Mt Roskill Tyres, to set aside by 2:20 pm (T3, T6)
    ['TW-000848', id('Hankook', 'Ventus Prime 3', '205/55R16'), 6.5, 2021, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 2', status: 'awaiting-provider', orderId: 'TW-10484', priceOverride: 49 }],
    // Mt Roskill Tyres stock at their site (T6)
    ['TW-000856', id('Continental', 'PremiumContact 6', '205/55R16'), 7.0, 2021, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 2', listedAt: at('2026-11-04T10:00:00'), background: true }],
    ['TW-000855', id('Michelin', 'Primacy 4', '205/55R16'), 6.5, 2020, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 2', listedAt: at('2026-11-04T10:00:00'), background: true }],
    ['TW-000849', id('Yokohama', 'Geolandar SUV G055', '225/55R18'), 6.5, 2021, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 3', listedAt: at('2026-10-28T10:00:00'), background: true }],
    ['TW-000844', id('Goodyear', 'Wrangler AT', '215/75R15'), 8.0, 2022, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 1', listedAt: at('2026-10-28T10:00:00'), background: true }],
    ['TW-000839', id('Hankook', 'Kinergy Eco2', '195/65R15'), 5.5, 2019, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 1', listedAt: at('2026-10-21T10:00:00'), background: true }],
    ['TW-000836', id('Bridgestone', 'Turanza T005', '205/60R16', '-used'), 6.0, 2020, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 1', listedAt: at('2026-10-21T10:00:00'), background: true }],
    // Henderson Auto: sold, not set aside yet, window ends 2:30 pm (A1, A4, A5)
    ['TW-000851', id('Michelin', 'Primacy 4', '205/55R16'), 8.5, 2023, { owner: 'consignment', providerId: 'henderson-auto', location: 'site', bay: 'Bay 1', status: 'awaiting-provider', orderId: 'TW-10483', priceOverride: 79 }],
    // Albany Auto Group: not found (TW-10481), and hidden stock (A1, A4, A5)
    ['TW-000795', id('Bridgestone', 'Turanza T005', '205/60R16', '-used'), 6.0, 2020, { owner: 'consignment', providerId: 'albany', location: 'site', bay: 'Rack 1', status: 'not-found', orderId: 'TW-10481', priceOverride: 49, grade: 'B' }],
    ['TW-000820', id('Toyo', 'Proxes T1R', '205/55R16'), 5.5, 2019, { owner: 'consignment', providerId: 'albany', location: 'site', bay: 'Rack 2', status: 'hidden', priceOverride: 45, grade: 'B', background: true }],
    // Base stock named on A4 and A5
    ['TW-000801', id('Bridgestone', 'Turanza T005', '205/60R16', '-used'), 6.0, 2021, { bay: 'Rack D2', background: true }],
    ['TW-000812', id('Continental', 'EcoContact 6', '195/65R15'), 7.0, 2021, { bay: 'Rack B3', status: 'held', holdId: 'other-shopper-1', holdUntil: at('2026-11-11T10:39:00'), background: true }],
    ['TW-000807', id('Maxxis', 'MT753', '215/75R15'), 4.0, 2018, { bay: 'Rack D1', grade: 'C', background: true }],
    ['TW-000805', id('Yokohama', 'Geolandar SUV G055', '225/55R18'), 6.0, 2021, { owner: 'consignment', providerId: 'penrose', location: 'site', bay: 'Rack P2', listedAt: at('2026-08-07T10:00:00'), background: true }],
    // Receiving queue (A3): TW-000813 to TW-000819 named, 7 more generated below
    // TW-000813 is next on A3: read from its photos, graded, owner and location filled; only the whole-tyre photo is missing (S16).
    ['TW-000813', id('Continental', 'EcoContact 6', '195/65R15'), null, 2019, { status: 'in-inspection', bay: 'Receiving', grade: null, photos: { whole: false, side: true, tread: true, date: true }, sourcedAt: at('2026-11-11T08:30:00'), draft: { tread: '7.0', grade: 'A', owner: 'consignment', providerId: 'penrose', keptAt: 'Base · Rack B3' } }],
    ['TW-000814', id('Goodyear', 'Assurance MaxGuard', '195/65R15'), null, null, { status: 'in-inspection', bay: 'Receiving', grade: null, photos: { whole: false, side: false, tread: false, date: false } }],
    ['TW-000815', id('Toyo', 'Proxes T1R', '205/55R16'), null, null, { status: 'in-inspection', bay: 'Receiving', grade: null, photos: { whole: false, side: false, tread: false, date: false } }],
    ['TW-000816', id('Michelin', 'Primacy 4', '205/55R16'), null, null, { status: 'in-inspection', bay: 'Receiving', grade: null, sourcePoint: 'Mt Albert Tyres', photos: { whole: false, side: false, tread: false, date: false } }],
    ['TW-000817', id('Hankook', 'Dynapro HP2', '225/55R18'), null, null, { status: 'in-inspection', bay: 'Receiving', grade: null, sourcePoint: 'Mt Albert Tyres', photos: { whole: false, side: false, tread: false, date: false } }],
    ['TW-000818', id('Yokohama', 'Geolandar SUV G055', '225/55R18'), null, null, { status: 'in-inspection', bay: 'Receiving', grade: null, sourcePoint: 'Henderson Auto', photos: { whole: false, side: false, tread: false, date: false } }],
    ['TW-000819', id('Maxxis', 'MT753', '215/75R15'), null, null, { status: 'in-inspection', bay: 'Receiving', grade: null, sourcePoint: 'Henderson Auto', photos: { whole: false, side: false, tread: false, date: false } }],
    // Sam Taylor's claim (A10): TW-10311, Bridgestone Ecopia EP300 from Penrose Tyre Centre
    ['TW-000804', id('Bridgestone', 'Ecopia EP300', '195/65R15'), 6.5, 2019, { owner: 'consignment', providerId: 'penrose', location: 'site', bay: 'Rack P1', status: 'fitted', orderId: 'TW-10311', priceOverride: 49, sourcedAt: at('2026-09-28T10:00:00'), listedAt: at('2026-09-28T10:00:00'), setAsideAt: at('2026-10-12T14:10:00'), collectedAt: at('2026-10-14T11:00:00') }],
    // Mt Roskill Tyres' October statement lines (A7)
    ['TW-000790', id('Yokohama', 'BluEarth-GT AE51', '205/55R16'), 6.0, 2021, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 2', status: 'fitted', collectedAt: at('2026-10-04T11:00:00'), soldAt: at('2026-10-03T11:00:00') }],
    ['TW-000788', id('Michelin', 'Primacy 4', '205/55R16'), 8.0, 2023, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 2', status: 'fitted', collectedAt: at('2026-10-04T11:00:00'), soldAt: at('2026-10-03T11:00:00') }],
    ['TW-000774', id('Hankook', 'Dynapro HP2', '225/55R18'), 7.0, 2022, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 3', status: 'fitted', collectedAt: at('2026-10-02T11:00:00'), soldAt: at('2026-10-01T11:00:00') }],
    ['TW-000761', id('Goodyear', 'Assurance MaxGuard', '195/65R15'), 6.5, 2021, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 1', status: 'fitted', collectedAt: at('2026-10-02T11:00:00'), soldAt: at('2026-09-30T11:00:00') }],
    ['TW-000755', id('Goodyear', 'Wrangler AT', '215/75R15'), 7.5, 2022, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 1', status: 'fitted', collectedAt: at('2026-10-02T11:00:00'), soldAt: at('2026-09-29T11:00:00') }],
    ['TW-000749', id('Bridgestone', 'Turanza T005', '205/60R16', '-used'), 6.0, 2020, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 1', status: 'fitted', collectedAt: at('2026-10-21T11:00:00'), soldAt: at('2026-10-18T11:00:00') }],
    ['TW-000731', id('Continental', 'EcoContact 6', '195/65R15'), 7.5, 2022, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 2', status: 'fitted', collectedAt: at('2026-10-28T11:00:00'), soldAt: at('2026-10-24T11:00:00') }],
    ['TW-000702', id('Hankook', 'Kinergy Eco2', '195/65R15'), 6.0, 2020, { owner: 'consignment', providerId: 'mt-roskill', location: 'site', bay: 'Bay 1', status: 'returned', soldAt: at('2026-09-20T11:00:00') }],
    // TW-10476 (Sam Taylor, fitted at Mt Roskill Tyres, T7)
    ['TW-000822', id('Continental', 'EcoContact 6', '195/65R15'), 7.0, 2021, { bay: 'Rack B3', status: 'sold', orderId: 'TW-10476', priceOverride: 49 }],
    ['TW-000823', id('Bridgestone', 'Ecopia EP300', '195/65R15'), 6.5, 2020, { bay: 'Rack B2', status: 'sold', orderId: 'TW-10476', priceOverride: 49 }],
    // TW-10482 (Sam Taylor, fitted at Mt Albert Tyre & Auto, C7)
    ['TW-000861', id('Continental', 'EcoContact 6', '195/65R15'), 7.0, 2022, { bay: 'Rack B3', status: 'sold', orderId: 'TW-10482', priceOverride: 49 }],
    ['TW-000860', id('Bridgestone', 'Ecopia EP300', '195/65R15'), 6.5, 2021, { bay: 'Rack B2', status: 'sold', orderId: 'TW-10482', priceOverride: 49 }]
  ];
  NAMED.forEach(([s, m, d, y, extra]) => { if (!used.has(s)) add(tyre(take(s), m, d, y, extra)); });

  // ---------- Generated stock to reach the A1 and A4 counts ----------
  // Available: 310 at the base, 40 at provider sites (Penrose 24, Mt Roskill 9, Henderson Auto 7).
  // Hidden: 11 at Albany Auto Group. In inspection: 14. Generated tyres are "background" stock (see notes).
  const bgModels = OTHER_MODELS.map(([b, m, s, , , o]) => id(b, m, s, (o && o.idSuffix) || ''));
  let g = 2000;
  const gen = (n, extra) => {
    for (let k = 0; k < n; k++) {
      let s; do { s = 'TW-00' + (g++); } while (used.has(s));
      const d = [8.0, 7.5, 7.0, 6.5, 6.0, 5.5, 5.0, 4.5, 4.0, 3.5][(g * 7) % 10];
      add(tyre(take(s), bgModels[g % bgModels.length], d, yearFor(d), Object.assign({ background: true, bay: 'Rack ' + 'ABCDEF'[g % 6] + (1 + (g % 5)) }, extra)));
    }
  };
  const count = (fn) => tyres.filter(fn).length;
  const avail = (t) => t.status === 'available';
  gen(310 - count((t) => avail(t) && t.location === 'base'), {});
  [['penrose', 24, 'Rack P'], ['mt-roskill', 9, 'Bay '], ['henderson-auto', 7, 'Bay ']].forEach(([p, n, bay]) => {
    gen(n - count((t) => avail(t) && t.providerId === p), { owner: 'consignment', providerId: p, location: 'site', bay: bay + '1', listedAt: at('2026-10-14T10:00:00'), confirmedAt: at('2026-11-07T09:00:00') });
  });
  // Four Penrose tyres listed for more than 90 days (A1 re-inspection), including TW-000805.
  tyres.filter((t) => t.providerId === 'penrose' && avail(t) && t.serial !== 'TW-000805').slice(0, 3).forEach((t) => { t.listedAt = at('2026-08-05T10:00:00'); });
  // Six Penrose consignment tyres already collected to the base (A7 Providers: "24 at site, 6 at the base").
  tyres.filter((t) => t.background && t.location === 'base' && avail(t) && t.owner === 'tyrewow').slice(-6).forEach((t) => { t.owner = 'consignment'; t.providerId = 'penrose'; t.sourcePoint = 'Penrose Tyre Centre'; });
  // Trade Deals (T3, T8): four base tyres with a trade-only price. Deal tyres show in the trade shop only, never to retail customers.
  [[id('Hankook', 'Kinergy Eco2', '195/65R15'), 5.5, 2019, 'clearance', null, 29],
    [id('Michelin', 'Primacy 4', '205/55R16'), 8.0, 2023, 'todays-offer', 79, 55],
    [id('Yokohama', 'BluEarth-GT AE51', '205/55R16'), 6.0, 2020, 'special', null, 35],
    [id('Hankook', 'Kinergy Eco2', '195/65R15'), 5.0, 2020, 'clearance', null, 29]
  ].forEach(([modelId, tread, year, deal, priceOverride, tradeOverride], i) => {
    const t = tyres.filter((x) => x.background && x.serial >= 'TW-002000' && x.location === 'base' && avail(x) && x.owner === 'tyrewow' && !x.deal)[i * 7];
    Object.assign(t, { modelId, tread, year, grade: gradeFor(tread), deal, priceOverride, tradeOverride, listedAt: at('2026-11-10T09:00:00') });
  });
  gen(11 - count((t) => t.status === 'hidden' && t.providerId === 'albany'), { owner: 'consignment', providerId: 'albany', location: 'site', bay: 'Rack 2', status: 'hidden', confirmedAt: at('2026-10-26T09:00:00') });
  gen(14 - count((t) => t.status === 'in-inspection'), { status: 'in-inspection', bay: 'Receiving', grade: null, photos: { whole: false, side: false, tread: false, date: false } });
  gen(9, { status: 'withdrawn' });
  gen(5, { status: 'held', holdId: 'other-shopper-2', holdUntil: at('2026-11-11T10:41:00') });
  gen(1, { status: 'payment-pending', holdId: 'other-shopper-3', holdUntil: at('2026-11-11T10:48:00') });
  // Base stock held as Mt Roskill Tyres consignment stock at the base (A7: "6 at the base") is not modelled separately.

  // ---------- Orders ----------
  const line = (serial, price, source) => ({ serial, price, source });
  const orders = [
    { id: 'TW-10476', kind: 'retail', customerId: 'sam', placedAt: at('2026-11-11T09:12:00'), lines: [line('TW-000822', 49, 'base'), line('TW-000823', 49, 'base')], delivery: { type: 'shop', shopId: 'mt-roskill-shop' }, payment: { method: 'card', status: 'Paid' }, specConfirmedAt: at('2026-11-11T09:10:00'), status: 'Paid', events: [{ at: at('2026-11-11T09:12:00'), what: 'Paid' }] },
    { id: 'TW-10477', kind: 'trade', tradeId: 'mt-roskill-tyres', placedAt: at('2026-11-05T10:20:00'), lines: [], fill: { count: 4, net: 158.00, retail: 206.00 }, delivery: { type: 'trade', shopId: 'mt-roskill-shop' }, payment: { method: 'card', status: 'Paid', last4: '4242' }, status: 'Dispatched', events: [] },
    { id: 'TW-10478', kind: 'retail', customerId: 'mei', placedAt: at('2026-11-11T08:05:00'), lines: [], fill: { count: 2, net: 98.00 }, delivery: { type: 'shop', shopId: 'mt-albert' }, payment: { method: 'card', status: 'Paid' }, status: 'Paid', events: [] },
    { id: 'TW-10479', kind: 'retail', customerId: 'jordan', placedAt: at('2026-11-10T16:12:00'), lines: [line('TW-000810', 69, 'base'), line('TW-000830', 65, 'base'), line('TW-000842', 59, 'mt-roskill'), line('TW-000843', 55, 'mt-roskill')], delivery: { type: 'shop', shopId: 'henderson-ww' }, payment: { method: 'card', status: 'Paid' }, specConfirmedAt: at('2026-11-10T16:09:00'), status: 'Set aside', collectionRun: 'RUN-2026-46', events: [{ at: at('2026-11-10T16:12:00'), what: 'Paid' }, { at: at('2026-11-10T17:01:00'), what: 'Provider set aside (2 of 2)' }] },
    { id: 'TW-10480', kind: 'trade', tradeId: 'mt-roskill-tyres', placedAt: at('2026-11-10T11:30:00'), lines: [], fill: { count: 6, net: 228.00, retail: 276.00, providerTyres: { penrose: 2 } }, delivery: { type: 'trade', shopId: 'mt-roskill-shop' }, payment: { method: 'card', status: 'Paid', last4: '4242' }, status: 'Set aside', events: [] },
    { id: 'TW-10481', kind: 'retail', customerId: 'priya', placedAt: at('2026-11-09T14:00:00'), lines: [line('TW-000795', 49, 'albany')], delivery: { type: 'shop', shopId: 'penrose-shop' }, payment: { method: 'card', status: 'Paid' }, status: 'Needs action', exception: { type: 'not-found', serial: 'TW-000795', providerId: 'albany', replacement: 'TW-000801' }, events: [] },
    { id: 'TW-10482', kind: 'retail', customerId: 'sam', placedAt: at('2026-11-06T18:41:00'), lines: [line('TW-000861', 49, 'base'), line('TW-000860', 49, 'base')], delivery: { type: 'shop', shopId: 'mt-albert' }, payment: { method: 'card', status: 'Paid' }, status: 'Paid', events: [{ at: at('2026-11-06T18:41:00'), what: 'Order placed and paid' }] },
    { id: 'TW-10483', kind: 'retail', customerId: 'alex-r', placedAt: at('2026-11-11T10:30:00'), lines: [line('TW-000851', 79, 'henderson-auto')], fill: { count: 4 }, delivery: { type: 'address' }, payment: { method: 'card', status: 'Paid' }, status: 'Awaiting provider', setAsideBy: at('2026-11-11T14:30:00'), events: [] },
    { id: 'TW-10484', kind: 'retail', customerId: 'jordan', placedAt: at('2026-11-11T10:20:00'), lines: [line('TW-000848', 49, 'mt-roskill')], delivery: { type: 'shop', shopId: 'mt-albert' }, payment: { method: 'card', status: 'Paid' }, status: 'Awaiting provider', setAsideBy: at('2026-11-11T14:20:00'), events: [] },
    { id: 'TW-10485', kind: 'trade', tradeId: 'mt-roskill-tyres', placedAt: at('2026-11-11T08:40:00'), lines: [], fill: { count: 4, net: 158.00, retail: 206.00, models: [[id('Continental', 'PremiumContact 6', '205/55R16'), 1, 7.0, 2021, 39], [id('Michelin', 'Primacy 4', '205/55R16'), 1, 8.0, 2023, 55], [id('Yokohama', 'BluEarth-GT AE51', '205/55R16'), 1, 6.0, 2020, 35], [id('Hankook', 'Kinergy Eco2', '195/65R15'), 1, 5.5, 2019, 29]] }, reference: 'PO-2231', readyFrom: at('2026-11-13T00:00:00'), delivery: { type: 'trade', shopId: 'mt-roskill-shop' }, payment: { method: 'card', status: 'Paid', last4: '4242' }, status: 'Paid', events: [] },
    // Earlier orders shown on C7, T5 and A10
    { id: 'TW-10311', kind: 'retail', customerId: 'sam', placedAt: at('2026-10-12T12:00:00'), lines: [line('TW-000804', 49, 'penrose')], delivery: { type: 'shop', shopId: 'penrose-shop' }, payment: { method: 'card', status: 'Paid' }, status: 'Fitted', events: [] },
    { id: 'TW-10020', kind: 'retail', customerId: 'sam', placedAt: at('2026-09-03T12:00:00'), lines: [], fill: { count: 2, net: 98.00, modelId: id('Hankook', 'Dynapro HP2', '225/55R18') }, delivery: { type: 'shop', shopId: 'henderson-ww' }, payment: { method: 'card', status: 'Paid' }, status: 'Fitted', events: [] },
    { id: 'TW-10466', kind: 'retail', customerId: 'jordan', placedAt: at('2026-11-03T12:00:00'), lines: [], fill: { count: 4, modelId: id('Hankook', 'Dynapro HP2', '225/55R18') }, delivery: { type: 'shop', shopId: 'mt-roskill-shop' }, payment: { method: 'card', status: 'Paid' }, status: 'Delivered to shop', fitting: { at: at('2026-11-07T10:00:00') }, events: [] },
    { id: 'TW-10470', kind: 'retail', customerId: 'priya', placedAt: at('2026-11-02T12:00:00'), lines: [], fill: { count: 1, modelId: id('Continental', 'PremiumContact 6', '205/55R16') }, delivery: { type: 'shop', shopId: 'mt-roskill-shop' }, payment: { method: 'card', status: 'Paid' }, status: 'Delivered to shop', receivedAt: at('2026-11-04T10:00:00'), events: [] },
    { id: 'TW-10452', kind: 'trade', tradeId: 'mt-roskill-tyres', placedAt: at('2026-11-01T12:00:00'), lines: [], fill: { count: 6, net: 234.00, retail: 306.00 }, delivery: { type: 'trade' }, payment: { method: 'card', status: 'Paid', last4: '4242' }, status: 'Delivered', invoiceAt: at('2026-11-01T12:00:00'), events: [] },
    { id: 'TW-10398', kind: 'trade', tradeId: 'mt-roskill-tyres', placedAt: at('2026-10-24T12:00:00'), lines: [], fill: { count: 2, net: 78.00, retail: 98.00 }, delivery: { type: 'trade' }, payment: { method: 'card', status: 'Paid', last4: '4242' }, status: 'Delivered', invoiceAt: at('2026-10-24T12:00:00'), events: [] },
    { id: 'TW-10204', kind: 'trade', tradeId: 'mt-roskill-tyres', placedAt: at('2026-09-30T12:00:00'), lines: [], fill: { count: 4, net: 156.00, retail: 204.00 }, delivery: { type: 'trade' }, payment: { method: 'card', status: 'Paid', last4: '4242' }, status: 'Delivered', invoiceAt: at('2026-09-30T12:00:00'), events: [] }
  ];

  // Orders whose tyres the boards do not list get generated tyres, so every total is computed from lines.
  const tyreStatusFor = { 'Paid': 'sold', 'Set aside': 'sold', 'Awaiting provider': 'sold', 'Dispatched': 'dispatched', 'Delivered': 'delivered', 'Delivered to shop': 'delivered', 'Fitted': 'fitted' };
  orders.forEach((o) => {
    const f = o.fill; delete o.fill;
    if (!f) return;
    const have = o.lines.reduce((a, l) => a + l.price, 0);
    const n = f.count - o.lines.length;
    const each = f.net != null ? Math.round(((f.net - have) / n) * 100) / 100 : 49;
    const fromSite = Object.entries(f.providerTyres || {});
    // T4 and T9 list TW-10485's tyres: [model, count, tread, year, trade price]
    const specs = f.models ? f.models.flatMap(([m, c, d, y, p]) => Array.from({ length: c }, () => ({ m, d, y, p }))) : [];
    const trade = o.kind === 'trade';
    for (let k = 0; k < n; k++) {
      let s; do { s = 'TW-00' + (g++); } while (used.has(s));
      const site = fromSite.length && k < fromSite[0][1] ? fromSite[0][0] : null;
      const sp = specs[k] || {};
      const d = sp.d != null ? sp.d : [7.5, 7.0, 6.5, 6.0][k % 4];
      const price = sp.p != null ? sp.p : each;
      add(tyre(take(s), sp.m || f.modelId || bgModels[k % bgModels.length], d, sp.y || yearFor(d), {
        status: site ? 'set-aside' : (tyreStatusFor[o.status] || 'sold'), orderId: o.id, priceOverride: trade ? null : price, tradeOverride: trade ? price : null, background: true,
        owner: site ? 'consignment' : 'tyrewow', providerId: site, location: site ? 'site' : 'base', bay: site ? ['Rack P1', 'Rack P3'][k % 2] : 'Rack E1'
      }));
      // Trade lines keep the retail value of the same tyre, for "saved against retail" (T5)
      o.lines.push(Object.assign(line(s, price, site || 'base'), trade && f.retail != null ? { retail: Math.round((f.retail / f.count) * 100) / 100 } : {}));
    }
  });

  // Sale times and set-aside deadlines from each order.
  orders.forEach((o) => o.lines.forEach((l) => {
    const t = tyres.find((x) => x.serial === l.serial);
    t.soldAt = t.soldAt || o.placedAt;
    if (t.status === 'awaiting-provider') t.setAsideBy = o.setAsideBy;
    if (t.status === 'set-aside') t.setAsideAt = at('2026-11-10T17:01:00');
  }));
  const penroseSetAside = tyres.filter((t) => t.orderId === 'TW-10480' && t.providerId === 'penrose').map((t) => t.serial);

  // ---------- Statements (A7, T6) ----------
  const statements = [
    { id: 'ST-2026-10-mt-roskill', providerId: 'mt-roskill', month: '2026-10', status: 'Draft', lines: ['TW-000790', 'TW-000788', 'TW-000774', 'TW-000761', 'TW-000755', 'TW-000749', 'TW-000731'].map((s) => ({ serial: s, payout: null })), adjustments: [{ serial: 'TW-000702', kind: 'faulty', reason: 'Faulty tyre returned by a customer on 20 Oct. Charged back as the agreement says.', amount: null }], reference: null },
    { id: 'ST-2026-10-penrose', providerId: 'penrose', month: '2026-10', status: 'Draft', lineCount: 9, lines: [], adjustments: [], reference: null },
    { id: 'ST-2026-10-albany', providerId: 'albany', month: '2026-10', status: 'Draft', lineCount: 4, lines: [], adjustments: [], reference: null },
    { id: 'ST-2026-10-henderson-auto', providerId: 'henderson-auto', month: '2026-10', status: 'Draft', lineCount: 3, lines: [], adjustments: [], reference: null },
    { id: 'ST-2026-09-mt-roskill', providerId: 'mt-roskill', month: '2026-09', status: 'Paid', lineCount: 12, lines: [], adjustments: [], reference: 'SET-2026-09', paidAt: at('2026-10-06T10:00:00') },
    { id: 'ST-2026-09-penrose', providerId: 'penrose', month: '2026-09', status: 'Paid', lineCount: 11, lines: [], adjustments: [], reference: 'SET-2026-09', paidAt: at('2026-10-06T10:00:00') },
    { id: 'ST-2026-09-albany', providerId: 'albany', month: '2026-09', status: 'Paid', lineCount: 6, lines: [], adjustments: [], reference: 'SET-2026-09', paidAt: at('2026-10-06T10:00:00') },
    { id: 'ST-2026-09-henderson-auto', providerId: 'henderson-auto', month: '2026-09', status: 'Paid', lineCount: 3, lines: [], adjustments: [], reference: 'SET-2026-09', paidAt: at('2026-10-06T10:00:00') },
    { id: 'ST-2026-08-mt-roskill', providerId: 'mt-roskill', month: '2026-08', status: 'Paid', lineCount: 9, lines: [], adjustments: [], reference: 'SET-2026-08', paidAt: at('2026-09-05T10:00:00') }
  ];

  // ---------- Claims (A10) ----------
  const claims = [
    { id: 'CL-10311', orderId: 'TW-10311', serial: 'TW-000804', customerId: 'sam', reason: 'Sidewall bulge', text: 'The sidewall has a bulge near the rim.', photos: 2, status: 'New', openedAt: at('2026-11-10T15:00:00'), note: 'tyre 2 of 2' },
    { id: 'CL-10102', orderId: 'TW-10102', serial: null, customerId: 'mei', reason: 'Slow leak', text: '', model: 'Hankook Kinergy Eco2', photos: 0, status: 'Awaiting photos', openedAt: at('2026-11-08T12:00:00') },
    { id: 'CL-09987', orderId: 'TW-09987', serial: null, customerId: 'jordan', reason: 'Fault-free tyre', text: '', photos: 1, status: 'Closed', outcome: 'Declined. Fault-free tyre.', openedAt: at('2026-10-20T12:00:00') }
  ];

  // A deep copy, so changes in one demo never leak into the constants above (Reset must restore them).
  return markSentAlerts(JSON.parse(JSON.stringify({
    version: SEED_VERSION,
    now: CLOCK_START,
    clockStartedAt: null, // set by the store when the demo starts ticking
    persons: { site: 'guest', trade: 'mt-roskill-tyres', provider: 'mt-roskill', installer: 'mt-roskill-shop', admin: 'rjohn', driver: 'tama' },
    options: { home: 'B', photos: 'C1b', prices: 'rule', presentation: false },
    scenario: null,
    nextPayment: 'success',
    settings: SETTINGS,
    catalogue, homeModelIds: homeIds, tyres,
    providers: PROVIDERS, shops: SHOPS, tradeAccounts: TRADE_ACCOUNTS, applications: APPLICATIONS,
    customers: CUSTOMERS, staff: STAFF, roles: ROLES,
    carts: {}, orders, statements, claims, payoutLines: [],
    // Collection runs (A1 run sheet, A5): today's run collects Penrose Tyre Centre (2); Thursday's collects Mt Roskill Tyres (2).
    runs: [
      // Henderson Auto's TW-000851 (TW-10483) is on today's run, not set aside yet (A1, A2); TW-000848 (TW-10484) on Thursday's (T6).
      { id: 'RUN-2026-46-TUE', day: at('2026-11-11T08:00:00'), driver: 'tama', stops: penroseSetAside.concat(['TW-000851']) },
      { id: 'RUN-2026-46', day: at('2026-11-13T08:00:00'), driver: 'tama', stops: ['TW-000842', 'TW-000843', 'TW-000848'] }
    ],
    // A1 run sheet: Thursday's sourcing and listing visits (take to the base, list on site).
    sourcingPlan: { day: at('2026-11-13T08:00:00'), take: ['Penrose Tyre Centre', 'Mt Albert Tyres'], list: ['Albany Auto Group'] },
    // A1 "Sales this week": tyres sold on earlier days by orders that are not in the demo (the demo's own orders add to these).
    salesHistory: { '2025-11-05': 2, '2025-11-06': 9, '2025-11-07': 9, '2025-11-08': 4, '2025-11-09': 1 },
    // Driver app sites (A2): providers keep listed tyres; retailers sell their tyres to Tyrewow outright.
    sourcingSites: [
      { id: 'penrose', name: 'Penrose Tyre Centre', kind: 'Retailer and provider', area: 'Penrose', providerId: 'penrose', bays: ['Rack P1', 'Rack P2', 'Rack P3'] },
      { id: 'albany', name: 'Albany Auto Group', kind: 'Provider', area: 'Albany', providerId: 'albany', bays: ['Rack 1', 'Rack 2'] },
      { id: 'mt-albert-tyres', name: 'Mt Albert Tyres', kind: 'Retailer', area: 'Mt Albert', providerId: null, bays: [] },
      { id: 'henderson-auto', name: 'Henderson Auto', kind: 'Provider', area: 'Henderson', providerId: 'henderson-auto', bays: ['Bay 1'] },
      { id: 'mt-roskill', name: 'Mt Roskill Tyres', kind: 'Provider', area: 'Mt Roskill', providerId: 'mt-roskill', bays: ['Bay 1', 'Bay 2', 'Bay 3'] },
      // More retailers on the driver's round (added 21 Dec 2026, so the "Where are you?" search has a long list).
      ...[['onehunga-tyre-mart', 'Onehunga Tyre Mart', 'Onehunga'], ['takapuna-tyres', 'Takapuna Tyres', 'Takapuna'], ['glen-innes-tyre-service', 'Glen Innes Tyre Service', 'Glen Innes'],
        ['east-tamaki-tyre-wholesale', 'East Tamaki Tyre Wholesale', 'East Tamaki'], ['new-lynn-tyre-battery', 'New Lynn Tyre & Battery', 'New Lynn'], ['botany-tyre-centre', 'Botany Tyre Centre', 'Botany'],
        ['manukau-tyre-depot', 'Manukau Tyre Depot', 'Manukau'], ['papakura-wheels-tyres', 'Papakura Wheels & Tyres', 'Papakura'], ['westgate-tyres', 'Westgate Tyres', 'Westgate'],
        ['ellerslie-tyre-co', 'Ellerslie Tyre Co', 'Ellerslie'], ['avondale-tyre-shop', 'Avondale Tyre Shop', 'Avondale'], ['pukekohe-auto-tyre', 'Pukekohe Auto & Tyre', 'Pukekohe']]
        .map(([id, name, area]) => ({ id, name, kind: 'Retailer', area, providerId: null, bays: [] }))
    ],
    // Today's sourcing run so far (A2 run summary): 11 taken to the base, 8 listed at provider sites, 2 rejected.
    sourcing: [
      ...Array.from({ length: 6 }, (_, k) => ({ at: at('2026-11-11T08:' + String(10 + k) + ':00'), site: 'penrose', job: 'base', ok: true, serial: null, bay: null })),
      { at: at('2026-11-11T08:17:00'), site: 'penrose', job: 'base', ok: false, serial: null, bay: null, reason: 'Sidewall damage or bulge' },
      ...['Rack P1', 'Rack P1', 'Rack P2', 'Rack P3'].map((bay, k) => ({ at: at('2026-11-11T08:' + String(30 + k) + ':00'), site: 'penrose', job: 'list', ok: true, serial: null, bay })),
      ...Array.from({ length: 5 }, (_, k) => ({ at: at('2026-11-11T09:' + String(10 + k) + ':00'), site: 'mt-albert-tyres', job: 'base', ok: true, serial: null, bay: null })),
      ...['Rack 1', 'Rack 1', 'Rack 2', 'Rack 2'].map((bay, k) => ({ at: at('2026-11-11T09:' + String(40 + k) + ':00'), site: 'albany', job: 'list', ok: true, serial: null, bay })),
      { at: at('2026-11-11T09:45:00'), site: 'albany', job: 'list', ok: false, serial: null, bay: null, reason: 'Uneven or one-sided wear' }
    ],
    lastSite: 'penrose',
    // A7 "Retailer incentive, October": tyres taken outright and rejected, from the October sourcing runs.
    incentives: [
      { month: '2026-10', site: 'penrose', name: 'Penrose Tyre Centre', area: 'Penrose', taken: 24, rejected: 3, paidAt: null },
      { month: '2026-10', site: 'mt-albert-tyres', name: 'Mt Albert Tyres', area: 'Mt Albert', taken: 19, rejected: 1, paidAt: null },
      { month: '2026-10', site: 'henderson-auto', name: 'Henderson Auto', area: 'Henderson', taken: 11, rejected: 4, paidAt: null },
      { month: '2026-10', site: 'manukau', name: 'Manukau Tyre & Brake', area: 'Manukau', taken: 7, rejected: 0, paidAt: null }
    ],
    // Master lists (A13, A14). Reject reasons are picked in the driver app, at inspection and at pickup;
    // return reasons are the C8 choices. Brands and sizes list the catalogue's own rows and count the rest.
    // A15 automatic emails and texts. Each can be switched off or reworded; the Outbox uses the current wording.
    templates: TEMPLATES,
    masterLists: seedMasterLists(catalogue),
    masterExtra: (() => { const l = seedMasterLists(catalogue); return { brands: MASTER_TOTALS.brands - l.brands.length, sizes: MASTER_TOTALS.sizes - l.sizes.length }; })(),
    // A16: the board's entries, plus the two older A14 "Recent changes".
    audit: AUDIT_SEED.map(([iso, who, portal, where, what, detail, extra], k) => Object.assign({ id: 'AU-S' + (k + 1), at: at(iso), who, portal, where, what, detail, demo: false }, extra || {})),
    messages: [],
    seq: { order: 10486, claim: 1, msg: 1, audit: 1, serial: 862 }
  })));
}
// Alerts for things that were already true when the demo starts count as sent before it began, so the Outbox
// starts empty: stock check reminders and overdue alerts (tick.js) and re-inspection emails.
function markSentAlerts(s) {
  const DAYMS = 24 * 3600 * 1000;
  s.providers.forEach((p) => {
    const due = p.lastCheck + s.settings.stockCheckDays * DAYMS;
    if (s.now >= due - 2 * DAYMS) p.checkReminded = due;
    if (s.now >= due) p.overdueAlerted = due;
  });
  s.tyres.forEach((t) => { if (t.location === 'site' && t.listedAt && s.now - t.listedAt > s.settings.reinspectDays * DAYMS) t.reinspectAlerted = true; });
  return s;
}
