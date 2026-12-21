// Every screen in BRIEF.md "Screens to build": canvas code, name, route, board file, portal,
// the milestone that builds it, and the scenarios that use it (for the control page's screen map).
const S = (code, name, route, board, portal, milestone, scenarios = []) => ({ code, name, route, board, portal, milestone, scenarios });

export const SCREENS = [
  S('Home B', 'Home, option B', 'site/index.html', 'Main-v8-2', 'site', 3, ['S1', 'S6', 'S10', 'S20']),
  S('Home A', 'Home, option A', 'site/index.html', 'Main-v8-1', 'site', 3, ['S2']),
  S('C9', 'About', 'site/about.html', 'C9-about', 'site', 3),
  S('C1a, C1b, C1c', 'Tyre page', 'site/tyre.html?model=continental-ecocontact6-195-65r15', 'C1b-tyre-detail-2-left', 'site', 3, ['S1', 'S3', 'S4', 'S5', 'S6', 'S7']),
  S('C1b-2', 'Tyre page, photo cards', 'site/tyre.html?model=michelin-primacy4-195-65r15', 'C1b2-tyre-detail-photos', 'site', 3),
  S('C3b', 'Check before you order', 'site/tyre.html?model=continental-ecocontact6-195-65r15', 'C3b-check-before-order', 'site', 4, ['S1']),
  S('C3', 'Cart', 'site/cart.html', 'C3-cart', 'site', 3, ['S6']),
  S('C10', 'Checkout', 'site/checkout.html', 'C10-checkout', 'site', 4, ['S1', 'S8', 'S9', 'S10']),
  S('C6', 'Order confirmed', 'site/order-confirmed.html?id=TW-10482', 'C6-order-confirmed', 'site', 4, ['S1']),
  S('C0', 'Sign in or create account', 'site/sign-in.html', 'C0-sign-in', 'site', 4),
  S('C7', 'My orders', 'site/account/orders.html?id=TW-10482', 'C7-my-orders', 'site', 4, ['S11', 'S12']),
  S('C8', 'Report a problem', 'site/account/report.html?order=TW-10311', 'C8-report-problem', 'site', 4, ['S19']),
  S('–', 'Warranty', 'site/info/warranty.html', null, 'site', 1),
  S('–', 'Returns policy', 'site/info/returns.html', null, 'site', 1),
  S('–', 'Delivery and fitting', 'site/info/delivery.html', null, 'site', 1),
  S('–', 'Contact', 'site/info/contact.html', null, 'site', 1),
  S('–', 'Terms', 'site/info/terms.html', null, 'site', 1),
  S('–', 'Privacy', 'site/info/privacy.html', null, 'site', 1),
  S('–', 'Tyre sizing guide', 'site/info/sizing.html', null, 'site', 1),

  S('T1', 'Trade application', 'trade/apply.html', 'T1-apply', 'trade', 7, ['S17']),
  S('T2', 'Application received', 'trade/application-received.html', 'T2-received', 'trade', 7, ['S17']),
  S('T3', 'Trade dashboard', 'trade/index.html', 'T3-dashboard', 'trade', 7, ['S17']),
  S('T8', 'Trade shop', 'trade/shop.html', 'T8-trade-shop', 'trade', 7, ['S17']),
  S('T4', 'Trade checkout', 'trade/checkout.html', 'T4-checkout', 'trade', 7, ['S17']),
  S('T9', 'Trade order placed', 'trade/order-placed.html?id=TW-10485', 'T9-order-placed', 'trade', 7, ['S17']),
  S('T5', 'Orders and invoices', 'trade/orders.html', 'T5-orders', 'trade', 7, ['S17']),
  S('T7', 'Fitting jobs', 'trade/fitting-jobs.html', 'T7-fitting-jobs', 'installer', 6, ['S11']),
  S('T6', 'My stock and payouts', 'trade/provider.html', 'T6-stock-sold', 'provider', 6, ['S11', 'S12', 'S14', 'S15', 'S18', 'S19']),

  S('A1', 'Today', 'admin/index.html', 'A1-today', 'admin', 5, ['S12', 'S13', 'S14']),
  S('A5', 'Orders and fulfilment', 'admin/orders.html?id=TW-10479', 'A5-orders', 'admin', 5, ['S11', 'S12']),
  S('A10', 'Returns and claims', 'admin/returns.html?id=CL-10311', 'A10-returns', 'admin', 5, ['S19']),
  S('A4', 'Inventory, with tyre record', 'admin/inventory.html?serial=TW-000842', 'A4-inventory', 'admin', 5, ['S15']),
  S('A3', 'Receiving and grading', 'admin/receiving.html', 'A3-grading', 'admin', 5, ['S16']),
  S('A8', 'Catalogue master', 'admin/catalogue.html', 'A8-catalogue', 'admin', 8),
  S('A6', 'Trade accounts', 'admin/trade-accounts.html', 'A6-trade', 'admin', 6, ['S17']),
  S('A7', 'Partners and payouts', 'admin/partners.html?statement=ST-2026-10-mt-roskill', 'A7-partners', 'admin', 6, ['S18']),
  S('A9', 'Pricing, Deals and rules', 'admin/rules.html', 'A9-rules', 'admin', 8, ['S20']),
  S('A17', 'Reports', 'admin/reports.html', 'A17-reports', 'admin', 8),
  S('A11', 'Users', 'admin/users.html', 'A11-users', 'admin', 8, ['S21']),
  S('A12', 'Roles and permissions', 'admin/roles.html', 'A12-roles', 'admin', 8, ['S21']),
  S('A13', 'Master data', 'admin/master-data.html', 'A13-master-data', 'admin', 8),
  S('A14', 'Master list editor', 'admin/master-list.html?list=reject-reasons', 'A14-master-editor', 'admin', 8),
  S('A15', 'Settings and templates', 'admin/settings.html', 'A15-settings', 'admin', 8),
  S('A16', 'Audit log', 'admin/audit-log.html', 'A16-audit-log', 'admin', 8),

  S('A2', 'Driver app: 8 phone screens', 'driver/index.html', 'A2-sourcing-app', 'driver', 5, ['S11', 'S15', 'S21']),

  S('F0', 'Full workflow map and sign-off', 'reference/workflow.html', 'F0-workflow', 'reference', 8),
  S('F1', 'How customers choose and buy tyres', 'reference/buying-flow.html', 'F1-buying-flow', 'reference', 8),
  // Added 21 Dec 2026 at the client's request: every automatic email and text, when it is sent and how it looks.
  S('E1', 'Emails and texts: when each is sent', 'reference/emails.html', null, 'reference', 11)
];

export const GROUPS = [
  ['site', 'Customer website'], ['trade', 'Trade buyer'], ['provider', 'Provider portal'], ['installer', 'Installer shop'],
  ['admin', 'Admin'], ['driver', 'Driver app'], ['reference', 'Reference pages']
];

// The admin sidebar (A1), grouped, with the A12 module that controls each item.
export const ADMIN_NAV = [
  [null, [['Today', 'admin/index.html', 'today', 'home']]],
  ['Sell', [['Orders', 'admin/orders.html', 'orders', 'receipt'], ['Returns', 'admin/returns.html', 'returns', 'undo']]],
  ['Stock', [['Inventory', 'admin/inventory.html', 'inventory', 'box'], ['Receiving & grading', 'admin/receiving.html', 'receiving', 'scan'], ['Catalogue', 'admin/catalogue.html', 'catalogue', 'layers']]],
  ['People', [['Trade accounts', 'admin/trade-accounts.html', 'trade', 'users'], ['Partners & payouts', 'admin/partners.html', 'partners', 'pin']]],
  ['Rules and insight', [['Pricing, Deals & rules', 'admin/rules.html', 'rules', 'sliders'], ['Reports', 'admin/reports.html', 'reports', 'chart']]],
  ['Administration', [['Users', 'admin/users.html', 'users', 'user'], ['Roles & permissions', 'admin/roles.html', 'users', 'key'], ['Master data', 'admin/master-data.html', 'master', 'db'], ['Settings & templates', 'admin/settings.html', 'settings', 'pen'], ['Audit log', 'admin/audit-log.html', 'audit', 'clock']]]
];
