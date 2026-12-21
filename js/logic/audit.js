// Audit log (A16): a permanent, read-only record of who did what and when. Nothing here edits or deletes an
// entry; the store adds them (store.write). Filters: area, user, date and a search for a serial, order or account.

// The short "Where" label shown on A16, for the longer screen names some actions record.
const SHORT = {
  'Pricing, Deals and rules': 'Rules', 'Receiving and grading': 'Grading', 'Partners and payouts': 'Payouts', 'Returns and claims': 'Returns',
  'Settings and templates': 'Settings', 'Catalogue master': 'Catalogue', 'Orders and invoices': 'Orders', 'Trade checkout': 'Orders',
  'My orders': 'Orders', 'Order confirmed': 'Orders', 'Fitting jobs': 'Fitting jobs', 'Trade dashboard': 'Orders', 'Tax invoice': 'Orders',
  'Your account': 'Accounts', 'Create an account': 'Accounts', 'Trade application': 'Trade accounts', 'Report a problem': 'Returns',
  'Check before you order': 'Checkout', 'Tyre page': 'Cart', Home: 'Cart'
};
export const whereLabel = (w) => SHORT[w] || w || '';

export const CATEGORIES = [['all', 'All activity'], ['prices', 'Prices and rules'], ['stock', 'Stock'], ['users', 'Users and roles'], ['master', 'Master data'], ['signins', 'Sign-ins']];
const CAT_OF = {
  Rules: 'prices', Pricing: 'prices', Settings: 'prices',
  Inventory: 'stock', Grading: 'stock', Catalogue: 'stock', 'Driver app': 'stock', Receiving: 'stock', Collections: 'stock',
  'Users and roles': 'users', 'Master data': 'master', 'Sign-in': 'signins'
};
export function categoryOf(a) {
  if (a.where === 'Sign-in' || /^Signed in\b/.test(a.what || '')) return 'signins';
  return CAT_OF[whereLabel(a.where)] || 'other';
}
export const DATES = [['today', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['all', 'All time']];
export const PORTAL_SUB = { provider: 'Provider portal', trade: 'Trade portal', installer: 'Installer portal', site: 'Website', demo: 'Demo tools' };

const DAY = 864e5;
/** Midnight NZ time of the day that holds ms. */
function nzMidnight(ms) {
  const p = new Intl.DateTimeFormat('en-NZ', { timeZone: 'Pacific/Auckland', hour: 'numeric', minute: 'numeric', second: 'numeric', hour12: false }).formatToParts(new Date(ms))
    .reduce((a, x) => (a[x.type] = +x.value, a), {});
  return ms - (((p.hour % 24) * 60 + p.minute) * 60 + p.second) * 1000 - (ms % 1000);
}

/** The "User" choices: anyone, each staff member, then the portals. */
export function whoOptions(state) {
  return [['anyone', 'Anyone']].concat(state.staff.map((u) => [u.name, u.name]), [['portals', 'Trade, provider and installer portals'], ['site', 'Website customers']]);
}

/** Filtered entries, newest first. Demo-tool entries show only when demo is true. */
export function auditRows(state, { cat = 'all', who = 'anyone', date = '7', q = '', now, demo = false } = {}) {
  const from = date === 'all' ? -Infinity : date === 'today' ? nzMidnight(now) : now - (+date) * DAY;
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return state.audit.filter((a) => {
    if (a.demo && !demo) return false;
    if (a.at < from) return false;
    if (cat !== 'all' && categoryOf(a) !== cat) return false;
    if (who === 'portals') { if (!['provider', 'trade', 'installer'].includes(a.portal)) return false; }
    else if (who === 'site') { if (a.portal !== 'site') return false; }
    else if (who !== 'anyone' && a.who !== who) return false;
    const text = `${a.who} ${a.where} ${a.what} ${a.detail || ''}`.toLowerCase();
    return words.every((w) => text.includes(w));
  }).sort((x, y) => y.at - x.at);
}

const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
/** Export CSV of the rows shown. fmt(ms) gives the "When" text. */
export function auditCsv(rows, fmt) {
  return ['When,Who,Portal,Where,What happened,Detail'].concat(rows.map((a) => [fmt(a.at), a.who, PORTAL_SUB[a.portal] || (a.portal === 'driver' ? 'Driver app' : 'Admin'), whereLabel(a.where), a.what, a.detail || ''].map(q).join(','))).join('\n') + '\n';
}
