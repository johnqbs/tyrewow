// Milestone 8 rules: Pricing, Deals and rules (A9) with live effects, the catalogue (A8), users (A11), roles (A12),
// master data and the list editor (A13, A14), settings and templates (A15), the audit log (A16) and reports (A17).
// Each block starts from a fresh seed.
import { buildSeed, CLOCK_START, MODULES } from '../data/seed.js';
import * as R from '../logic/rules.js';
import * as C from '../logic/catalogue.js';
import * as U from '../logic/users.js';
import * as M from '../logic/masters.js';
import * as S from '../logic/settings.js';
import * as A from '../logic/audit.js';
import * as P from '../logic/reports.js';
import { addToCart, limitCheck } from '../logic/cart.js';
import { message } from '../data/templates.js';
import { fittingShops } from '../logic/checkout.js';
import { problemChoices } from '../logic/claims.js';
import { rejectReasons } from '../logic/receiving.js';
import { canUseDriverApp } from '../logic/driver.js';
import { priceOf } from '../logic/pricing.js';

const now = CLOCK_START;
const MIN = 60000;
const avail = (s, n) => s.tyres.filter((t) => t.status === 'available' && !t.background).slice(0, n).map((t) => t.serial);

export default function (t) {
  // ---------- A9 rules ----------
  let s = buildSeed();
  let d = R.draftFrom(s.settings);
  t('A9: the draft starts from the saved settings', R.rulesDiff(s.settings, d).length === 0 && d.maxPerOrder === '4' && d.holdMinutes === '15');
  d.maxPerOrder = 'two';
  t('A9: a value that is not a number is an error', R.validateRules(d).maxPerOrder === 'Enter a whole number.');
  d.maxPerOrder = '2'; d.holdMinutes = '40';
  t('A9: the longest hold cannot be shorter than the hold time', R.validateRules(d).holdMaxMinutes === 'This cannot be shorter than the cart hold time.');
  d.holdMinutes = '5'; d.homeStartQty = '3';
  t('A9: the home starting quantity cannot pass the limit', !!R.validateRules(d).homeStartQty);
  d.homeStartQty = '1'; d.bands[0].trade = '70';
  t('A9: a trade price above retail is an error', R.validateRules(d)['bands.0.trade'] === 'The trade price cannot be more than retail.');
  d.bands[0].trade = '45';
  t('A9: saving returns one change per value', R.saveRules(s, d).length === 2 && s.settings.maxPerOrder === 2 && s.settings.holdMinutes === 5);
  // S20: limit 2 and hold 5 minutes take effect at once.
  const key = 'guest';
  const three = avail(s, 3);
  t('S20: with the limit at 2, adding 3 tyres is blocked', addToCart(s, key, three, now).ok === false && limitCheck(s, key, 3).max === 2);
  const r2 = addToCart(s, key, three.slice(0, 2), now);
  t('S20: 2 tyres can be added', r2.ok === true);
  t('S20: the hold now lasts 5 minutes', r2.cart.holdUntil - now === 5 * MIN, (r2.cart.holdUntil - now) / MIN);
  s = buildSeed(); d = R.draftFrom(s.settings);
  d.bands[1].retail = '52';
  const diff = R.rulesDiff(s.settings, d);
  t('A9: a price change is written for the audit log as Pricing', diff[0].where === 'Pricing' && diff[0].what === 'Changed retail price, 5.0 to 6.9 mm' && diff[0].detail === 'Retail $49.00 → $52.00');
  R.saveRules(s, d);
  const t6 = s.tyres.find((x) => x.status === 'available' && x.tread >= 5 && x.tread < 7 && !x.priceOverride && !x.background && x.grade !== 'New');
  t('A9: a new price band applies to the shop price', !t6 || priceOf(s, t6) === 52, t6 && priceOf(s, t6));
  d = R.draftFrom(s.settings); d.afterpay = false;
  t('A9: a switch is described as on → off', R.rulesDiff(s.settings, d)[0].detail === 'on → off');

  // ---------- A8 catalogue ----------
  s = buildSeed();
  t('A8: sizes are normalised', C.normSize('205 55 r16') === '205/55R16' && C.normSize('20555') === null && C.normSize('2055516') === '205/55R16');
  t('A8: a duplicate SKU is refused', C.skuErrors(s, { brand: 'Continental', model: 'EcoContact 6', size: '195/65R15', rating: '91H', pattern: 'Asymmetric' }).model === 'This SKU is already in the master list.');
  const before = C.catalogueTiles(s).brands;
  const m = C.addSku(s, { brand: 'Nexen', model: 'N Blue HD Plus', size: '195/65R15', rating: '91H', pattern: 'Asymmetric' }, now);
  t('A8: a new SKU is added with a placeholder image', !!m && m.imageStatus === 'placeholder' && s.catalogue.includes(m));
  t('A8: a new brand is added to the Brands master list', s.masterLists.brands.some((b) => b.name === 'Nexen') && C.catalogueTiles(s).brands === before + 1);
  const imp = C.importCsv(s, C.SAMPLE_CSV, now);
  t('A8: the sample CSV imports its rows', imp.added.length + imp.skipped.length === 4, `${imp.added.length}+${imp.skipped.length}`);

  // ---------- A11 users ----------
  s = buildSeed();
  const tiles = U.userTiles(s);
  t('A11: the tiles match the board (6 users, 3 today, two-step 4 of 5, 6 of 7 roles)', tiles.staff === 6 && tiles.active === 5 && tiles.invited === 1 && tiles.today === 3 && tiles.twoStepOn === 4 && tiles.twoStepOf === 5 && tiles.rolesInUse === 6 && tiles.roles === 7, JSON.stringify(tiles));
  t('A11: Mere Tane can use the driver app; Kiri Wiremu cannot', U.userFlags(s, s.staff.find((u) => u.id === 'mere')).driverApp === true && U.userFlags(s, s.staff.find((u) => u.id === 'kiri')).driverApp === false);
  t('A11: the filter counts match the board', JSON.stringify(U.userCounts(s)) === JSON.stringify({ all: 6, Active: 5, Invited: 1, Disabled: 0 }));
  t('A11: an invite needs a name and a valid email', Object.keys(U.inviteErrors(s, { name: '', email: 'nope', role: 'Warehouse' })).join() === 'name,email');
  t('A11: an email already in use is refused', U.inviteErrors(s, { name: 'X', email: 'MERE@tyrewow.example', role: 'Warehouse' }).email === 'Someone with this email is already a user.');
  const inv = U.inviteUser(s, { name: 'Ana Smith', email: 'ana@tyrewow.example', role: 'Warehouse' });
  t('A11: inviting adds an Invited user and an email', inv.user.status === 'Invited' && inv.user.initials === 'AS' && inv.message.to === 'ana@tyrewow.example' && s.staff.length === 7);
  t('A11: the only Owner cannot lose the Owner role', !!U.updateUser(s, 'rjohn', { role: 'Operations', twoStep: true, driverApp: true, dailyEmails: true }).error);
  const up = U.updateUser(s, 'kiri', { role: 'Operations', twoStep: false, driverApp: true, dailyEmails: true });
  t('A11: changes are listed for the audit log', up.changes.join('; ') === 'Role: Warehouse → Operations; Two-step sign-in off; Driver app on', up.changes && up.changes.join('; '));
  t('A11: the driver app switch decides access', canUseDriverApp(s, s.staff.find((u) => u.id === 'kiri')) === true);
  t('A11: you cannot disable yourself', U.setDisabled(s, 'rjohn', true, 'rjohn').error === 'You cannot disable yourself.');
  U.setDisabled(s, 'tama', true, 'rjohn');
  t('A11: a disabled user cannot use the driver app', s.staff.find((u) => u.id === 'tama').status === 'Disabled' && !canUseDriverApp(s, s.staff.find((u) => u.id === 'tama')));
  U.setDisabled(s, 'tama', false, 'rjohn');
  t('A11: enabling restores Active', s.staff.find((u) => u.id === 'tama').status === 'Active');

  // ---------- A12 roles ----------
  s = buildSeed();
  const wh = U.roleOf(s, 'Warehouse');
  let rd = U.roleDraft(wh);
  t('A12: the Warehouse matrix matches the board', rd.perms.today === 'V' && rd.perms.orders === 'VE' && rd.perms.inventory === 'VCEX' && rd.perms.receiving === 'VCE' && rd.perms.trade === '' && rd.perms.master === 'V');
  U.togglePerm(rd, 'trade', 'E');
  t('A12: any action turns View on', rd.perms.trade === 'VE');
  U.togglePerm(rd, 'trade', 'V');
  t('A12: turning View off clears the row', rd.perms.trade === '');
  U.togglePerm(rd, 'reports', 'V'); rd.data.money = true;
  const sr = U.saveRole(s, 'Warehouse', rd);
  t('A12: saving lists the changes', sr.changes.join('; ') === 'Reports: View on; Can see prices, margins and payouts: on', sr.changes && sr.changes.join('; '));
  t('A12: the change applies to the role at once', wh.perms.reports === 'V');
  t('A12: the Owner role is locked', !!U.saveRole(s, 'Owner', U.roleDraft(U.roleOf(s, 'Owner'))).error);
  t('A12: a new role needs a unique name', U.newRoleErrors(s, { name: 'warehouse' }).name === 'A role with this name already exists.');
  const nr = U.createRole(s, { name: 'Packer', copyFrom: 'Warehouse' });
  t('A12: a new role can start as a copy', nr.role.perms.inventory === 'VCEX' && s.roles.length === 8 && MODULES.every((k) => k in nr.role.perms));

  // ---------- A13, A14 master data ----------
  s = buildSeed();
  const counts = Object.fromEntries(M.MASTER_DEFS.map((x) => [x.id, M.listCount(s, x.id)]));
  t('A13: counts follow the boards where the demo holds the list', counts['reject-reasons'] === 9 && counts.sizes === 412 && counts['tyre-statuses'] === 15 && counts['storage-locations'] === 31 && counts['sourcing-points'] === 31 && counts['payout-rules'] === 12 && counts.grades === 5, JSON.stringify(counts));
  t('A13: every tile opens a list or its own screen', M.MASTER_DEFS.every((x) => x.href || M.defOf(x.id)));
  t('A14: a locked list cannot be changed', !!M.addItem(s, 'grades', 'D', now).error && !!M.setActive(s, 'tyre-statuses', 0, false).error);
  t('A14: a name already on the list is refused', M.addItem(s, 'reject-reasons', 'cracking or dry rot', now).error === 'This is already on the list.');
  M.addItem(s, 'reject-reasons', 'Run-flat damage', now);
  t('A14: a new reason can be picked at once (A3, driver app)', rejectReasons(s).includes('Run-flat damage'));
  M.setActive(s, 'reject-reasons', 0, false);
  t('A14: a reason turned off is not offered', !rejectReasons(s).includes('Sidewall damage or bulge') && s.masterLists['reject-reasons'][0].name === 'Sidewall damage or bulge');
  const rn = M.renameItem(s, 'reject-reasons', 3, 'Too old (made before the oldest year)');
  t('A14: renaming keeps the row', rn.from === 'Too old (year made)' && rejectReasons(s).includes('Too old (made before the oldest year)'));
  M.moveItem(s, 'reject-reasons', 1, 0);
  t('A14: reordering changes the order offered', rejectReasons(s)[0] === 'Uneven or one-sided wear');
  M.setActive(s, 'return-reasons', 4, false);
  t('A14: return reasons are the C8 choices', problemChoices(s).length === 4 && !problemChoices(s).includes('Something else'));
  const shopsBefore = fittingShops(s, { limit: 99 }).length;
  const ix = s.shops.findIndex((x) => x.active !== false);
  M.setActive(s, 'installer-shops', ix, false);
  t('A14: turning an installer shop off takes it out of checkout', fittingShops(s, { limit: 99 }).length === shopsBefore - 1, `${shopsBefore} → ${fittingShops(s, { limit: 99 }).length}`);
  M.setActive(s, 'delivery-options', 1, false);
  t('A14: delivery to a private address is the A9 switch', s.settings.privateDelivery === false);
  const pv = M.previewImport(s, 'couriers', 'Name,Active\nTrade van,No\nNew Courier Ltd,Yes\n,Yes\nNew Courier Ltd,Yes');
  t('A14: an import preview lists changes and errors row by row', pv.add.length === 1 && pv.turnOff.length === 1 && pv.errors.length === 2 && pv.errors[0].line === 4, JSON.stringify(pv));
  t('A14: an import with errors is not applied', M.applyImport(s, 'couriers', pv, now) === null);
  const pv2 = M.previewImport(s, 'couriers', 'New Courier Ltd\nTrade van,no');
  const ap = M.applyImport(s, 'couriers', pv2, now);
  t('A14: a clean import is applied', ap.added === 1 && ap.off === 1 && M.listCount(s, 'couriers') === 4);
  t('A14: the export has a header and one row per item', M.exportCsv(s, 'couriers').trim().split('\n').length === 5);
  t('A14: recent changes come from the audit log', M.recentChanges(s, 'reject-reasons')[0].text === 'Added "Cracking or dry rot"');

  // ---------- A15 settings and templates ----------
  s = buildSeed();
  let sd = S.settingsDraft(s);
  t('A15: Low stock in a size is off, as on the board', sd.templates['low-stock'].on === false && message(s, 'low-stock', 'x', {}) === null);
  sd.templates['order-dispatched'].text = 'Hi {customer_name}, see {nope}';
  t('A15: a detail the message cannot use is an error', S.templateErrors('order-dispatched', sd.templates['order-dispatched']).text === '{nope} is not a detail this message can use.');
  sd.templates['order-dispatched'].text = 'Kia ora {customer_name}, your tyres are on the way to {shop_name}.';
  sd.templates['fitted'].on = false;
  sd.business.gstNumber = '123-456-789';
  const ch = S.saveSettings(s, sd);
  t('A15: saving lists each change', ch.length === 3, ch && ch.map((x) => x.what).join('; '));
  t('A15: the next message uses the new wording', message(s, 'order-dispatched', 'sam', { customer_name: 'Sam', shop_name: 'Mt Albert Tyre & Auto' }).text === 'Kia ora Sam, your tyres are on the way to Mt Albert Tyre & Auto.');
  t('A15: a message switched off is not sent', message(s, 'fitted', 'sam', {}) === null);
  t('A15: business details are saved for the tax invoice', S.business(s).gstNumber === '123-456-789' && S.business(s).address === '[address]');
  const tm = S.testMessage(s.templates.find((x) => x.id === 'order-dispatched'), S.settingsDraft(s).templates['order-dispatched'], 'john@tyrewow.example');
  t('A15: a test message fills the sample details', tm.text.startsWith('Kia ora Sam') && tm.subject.startsWith('Test: '));

  // ---------- A16 audit log ----------
  s = buildSeed();
  t('A16: the board entries show for the last 7 days', A.auditRows(s, { now }).length === 13);
  t('A16: All time includes the older entries', A.auditRows(s, { now, date: 'all' }).length === 15);
  t('A16: the areas filter', A.auditRows(s, { now, cat: 'prices' }).length === 3 && A.auditRows(s, { now, cat: 'signins' }).length === 1 && A.auditRows(s, { now, cat: 'master' }).length === 1);
  t('A16: the user filter', A.auditRows(s, { now, who: 'R. John' }).length === 4 && A.auditRows(s, { now, who: 'portals' }).length === 2);
  t('A16: search finds a serial in the detail', A.auditRows(s, { now, q: 'TW-000843' }).length === 1);
  s.audit.unshift({ id: 'AU-x', at: now, who: 'Demo', portal: 'demo', where: 'Control page', what: 'Demo data reset', demo: true });
  t('A16: demo tool entries are hidden unless asked for', A.auditRows(s, { now }).length === 13 && A.auditRows(s, { now, demo: true }).length === 14);
  t('A16: the CSV has a header and a row per entry', A.auditCsv(A.auditRows(s, { now }), String).trim().split('\n').length === 14);

  // ---------- A17 reports ----------
  s = buildSeed();
  const rep = P.reportFor(s, '30', now);
  t('A17: the 30-day tiles match the board', rep.tiles.sales === 9860 && rep.tiles.sold === 212 && rep.tiles.stock === 386 && rep.tiles.kept === 88);
  t('A17: grade shares add up to 100%', rep.grades.reduce((a, g) => a + g.share, 0) === 100);
  t('A17: Albany stock shows as hidden after a late stock check', rep.providers.find((p) => p.id === 'albany').hidden === true && rep.providers.find((p) => p.id === 'penrose').hidden === false);
  s.settings.maxPerOrder = 2; s.settings.holdMinutes = 5;
  const h = P.reportFor(s, '30', now).health;
  t('A17: ordering health follows the A9 rules', h[0][2] === 'Tyres went back on sale after 5 minutes' && h[4][0] === 'Orders hitting the 2-tyre limit' && h[4][2] === 'Retail customers who tried to add a 3rd');
  t('A17: the CSV export holds every table', P.reportCsv(rep, 'Last 30 days').includes('Sourcing by retailer') === false && P.reportCsv(rep, 'Last 30 days').includes('Retailer,Tyres taken,Kept %,Incentive due'));
}
