// Added 21 Dec 2026: every automatic email and text (A15 templates, the designs in js/ui/email.js and the reference
// page E1), the driver app sign-in and the "Where are you?" search. Each block starts from a fresh seed.
import { buildSeed, CLOCK_START } from '../data/seed.js';
import { TEMPLATES, message } from '../data/templates.js';
import { TEMPLATE_DETAILS } from '../logic/settings.js';
import { addToCart } from '../logic/cart.js';
import { createOrderFromCart, advanceOrder } from '../logic/orders.js';
import { claimMessages, createClaim } from '../logic/claims.js';
import { notFoundMessage, stockCheckDue } from '../logic/providers.js';
import { submitApplication } from '../logic/trade.js';
import { tick, stockCheckMessages, reinspectionMessages } from '../logic/tick.js';
import * as D from '../logic/driver.js';
import { DAY } from '../logic/time.js';
import { DESIGN, emailCard, textCard, sampleMessage } from '../ui/email.js';

const now = CLOCK_START;
const CONTACT = { first: 'Sam', last: 'Taylor', email: 'sam.taylor@example.co.nz', mobile: '021 000 0000' };
const details = (delivery) => ({ customerId: 'sam', contact: CONTACT, delivery, payment: { method: 'card', status: 'Paid' } });
const ids = (msgs) => msgs.map((m) => m.template);
const PROVIDER_NAMES = ['Mt Roskill Tyres', 'Penrose Tyre Centre', 'Albany Auto Group', 'Henderson Auto'];

export default function (t) {
  // ---------- Templates ----------
  let s = buildSeed();
  t('There are 23 automatic messages: the A15 board\'s 13 first, then 10 added', TEMPLATES.length === 23 && TEMPLATES.slice(0, 13).every((x) => !x.added) && TEMPLATES.slice(13).every((x) => x.added));
  t('Every message has a design (heading, audience)', TEMPLATES.every((x) => DESIGN[x.id] && DESIGN[x.id].title && DESIGN[x.id].aud), TEMPLATES.filter((x) => !DESIGN[x.id]).map((x) => x.id).join(', '));
  const unknown = TEMPLATES.flatMap((x) => ((x.subject + ' ' + x.text).match(/\{(\w+)\}/g) || []).map((k) => k.slice(1, -1)).filter((k) => !(TEMPLATE_DETAILS[x.id] || []).includes(k)).map((k) => x.id + ':' + k));
  t('Every detail a message uses is one A15 lets it insert', !unknown.length, unknown.join(', '));
  t('Nothing is called "DOT" in any message', TEMPLATES.every((x) => !/\bDOT\b/.test(x.subject + x.text)));
  const off = Object.assign(buildSeed(), {}); off.templates.find((x) => x.id === 'fitted').on = false; off.templates.find((x) => x.id === 'sign-in-code').on = false;
  t('A message that is switched off is not sent', message(off, 'fitted', 'a@b.nz', {}) === null);
  t('The sign-in code is always sent, even if switched off', !!message(off, 'sign-in-code', '021', { code: '123456' }));
  const m1 = message(s, 'stock-check', 'Mt Roskill Tyres', { due: 'Fri 14 Nov' }, { channel: 'Text', ref: { provider: 'mt-roskill' } });
  t('A message keeps its details and what it is about, and can go on one channel', m1.channel === 'Text' && m1.vals.due === 'Fri 14 Nov' && m1.ref.provider === 'mt-roskill');

  // ---------- Orders ----------
  s = buildSeed();
  addToCart(s, 'guest', ['TW-001041', 'TW-001042'], now, null);
  let r = createOrderFromCart(s, 'guest', details({ type: 'shop', shopId: 'mt-albert' }), now);
  t('A customer order fitted at a shop: "Order confirmed" to the customer and "New fitting job" to the shop', ids(r.messages).join() === 'order-confirmed,fitting-job', ids(r.messages).join());
  const fj = r.messages[1];
  t('"New fitting job" goes to the shop and names the arrival date, never a provider', fj.to !== CONTACT.email && /arrive from/.test(fj.text) && !PROVIDER_NAMES.some((n) => fj.text.includes(n)), fj.to + ' / ' + fj.text);
  let msgs = advanceOrder(s, r.order.id, 'Dispatched', now);
  t('Dispatched: the customer and the installer shop are both told', ids(msgs).join() === 'order-dispatched,order-dispatched' && msgs[0].to === CONTACT.email && msgs[1].ref.aud === 'installer');
  s = buildSeed();
  addToCart(s, 'guest', ['TW-001041'], now, null);
  r = createOrderFromCart(s, 'guest', details({ type: 'address', address: { street: '12 Example Street', suburb: 'Ponsonby', city: 'Auckland', postcode: '1011' } }), now);
  t('An order to an address sends no fitting job', ids(r.messages).join() === 'order-confirmed');
  msgs = advanceOrder(s, r.order.id, 'Delivered', now);
  t('Delivered to an address: "Delivered to your address" with the address', ids(msgs).join() === 'order-delivered' && msgs[0].text.includes('12 Example Street, Ponsonby, Auckland'), msgs[0] && msgs[0].text);
  s = buildSeed();
  addToCart(s, 'trade:mt-roskill-tyres', ['TW-001041', 'TW-001042'], now, null);
  r = createOrderFromCart(s, 'trade:mt-roskill-tyres', { contact: { first: 'Alex', email: 'alex@example.co.nz' }, delivery: { type: 'trade', shopId: 'mt-roskill-shop' }, payment: { method: 'card' } }, now);
  t('A trade order sends "Trade order placed", not the customer confirmation', ids(r.messages).join() === 'trade-order-placed' && r.messages[0].text.includes('Mt Roskill Tyres'), ids(r.messages).join());
  s = buildSeed();
  addToCart(s, 'guest', ['TW-000856'], now, null);
  r = createOrderFromCart(s, 'guest', details({ type: 'shop', shopId: 'mt-albert' }), now);
  const sa = r.messages.find((m) => m.template === 'set-aside');
  t('A provider tyre: "Please set aside" lists the tyre and never the customer', sa && sa.ref.serials.join() === 'TW-000856' && !sa.text.includes('Sam') && !sa.text.includes(CONTACT.email));

  // ---------- Claims, not found, applications ----------
  s = buildSeed();
  const c = createClaim(s, { orderId: 'TW-10476', serial: 'TW-000822', customerId: 'sam', problem: 'Vibration or wobble' }, now);
  msgs = claimMessages(s, c);
  t('A new claim: "Problem reported" to the customer and "New claim" to staff', ids(msgs).join() === 'claim-received,claim-new' && msgs[0].to === 'sam.taylor@example.co.nz' && msgs[1].text.includes('Vibration or wobble'), ids(msgs).join());
  t('"Problem reported" names the tyre by model, never by provider', !PROVIDER_NAMES.some((n) => msgs[0].text.includes(n)));
  const nf = notFoundMessage(s, 'TW-000842');
  t('"Cannot find it" sends "Tyre not found" to staff with the provider and order', nf.template === 'tyre-not-found' && nf.text.includes('Mt Roskill Tyres') && nf.text.includes('TW-10479'), nf && nf.text);
  const app = submitApplication(s, { business: 'Kingsland Tyres Ltd', trading: 'Kingsland Tyres', nzbn: '9429 1111 22222', gst: '123-456-789', street: '1 Example Road, Kingsland, Auckland 1021', name: 'Robin Lee', role: 'Owner', phone: '09 111 2222', email: 'robin@example.co.nz', password: 'long-enough-pass', roles: ['Buyer', 'Installer'], terms: true }, now);
  t('A trade application: "received" to the applicant and "New trade application" to staff', app && ids(app.messages).join() === 'trade-received,trade-application-new' && app.messages[1].text.includes('Buyer, Installer'));

  // ---------- Timed alerts ----------
  s = buildSeed();
  t('The demo starts with an empty Outbox: alerts already due count as sent', stockCheckMessages(s, now).length === 0 && reinspectionMessages(s, now).length === 0 && tick(s, now).messages.length === 0);
  const p = s.providers.find((x) => x.id === 'mt-roskill');
  const due = stockCheckDue(s, p);
  const mine = (list) => list.filter((m) => m.ref && m.ref.provider === 'mt-roskill');
  let out = mine(stockCheckMessages(s, due - 2 * DAY + 1000));
  t('2 days before a stock check is due, the provider gets "Stock check due"', ids(out).join() === 'stock-check' && out[0].to === p.name, ids(out).join());
  t('…only once', mine(stockCheckMessages(s, due - DAY)).length === 0);
  out = mine(stockCheckMessages(s, due + 1000));
  t('When it is late: the provider again, and "Stock check overdue" to staff', ids(out).join() === 'stock-check,stock-check-overdue', ids(out).join());
  t('…once per check period', mine(stockCheckMessages(s, due + DAY)).length === 0);
  s = buildSeed();
  const listed = s.tyres.find((x) => x.location === 'site' && x.status === 'available' && x.listedAt && !x.reinspectAlerted);
  out = listed ? reinspectionMessages(s, listed.listedAt + (s.settings.reinspectDays + 1) * DAY) : [];
  t('Tyres listed past the re-inspection age: one "Due for re-inspection" per provider, once', out.length >= 1 && out.every((m) => m.template === 'reinspection-due') && reinspectionMessages(s, listed.listedAt + (s.settings.reinspectDays + 2) * DAY).length === 0, out.length);

  // ---------- Designs ----------
  s = buildSeed();
  const samples = s.templates.map((x) => sampleMessage(s, x));
  const customerHtml = samples.filter((m) => DESIGN[m.template].aud === 'customer').map((m) => emailCard(s, m)).join(' ');
  t('Customer emails show no grades, providers, bays, payouts or "DOT"', !/\bgrade[sd]?\b|\bA\+\+|\bBay \d|\bRack [A-Z]?\d|payout|\bDOT\b|Albany Auto Group|Mt Roskill Tyres|Henderson Auto\b/i.test(customerHtml.replace(/<[^>]+>/g, ' ')));
  const providerHtml = samples.filter((m) => DESIGN[m.template].aud === 'provider').map((m) => emailCard(s, m)).join(' ');
  t('Provider emails show no customer names or emails', !/Jordan|Sam Taylor|@example\.co\.nz/.test(providerHtml.replace(/<[^>]+>/g, ' ')));
  const conf = emailCard(s, samples.find((m) => m.template === 'order-confirmed'));
  t('An order email shows the order, where it is going and the order tracker', conf.includes('TW-10479') && conf.includes('Henderson Wheel Works') && conf.includes('em-track'));
  t('Every sample email draws without errors and has its heading', samples.every((m) => emailCard(s, m).includes(DESIGN[m.template].title)));
  t('A text starts with "Tyrewow:"', textCard({ to: '021', text: 'Hi Sam' }).includes('Tyrewow: Hi Sam'));

  // ---------- Driver app sign-in and search ----------
  s = buildSeed();
  t('Sign-in: email and password are needed', (() => { const x = D.driverSignIn(s, '', ''); return !x.ok && x.errors.email && x.errors.password; })());
  t('Sign-in: an unknown email is refused', D.driverSignIn(s, 'nobody@example.co.nz', 'x').errors.email === 'No Tyrewow staff account uses this email.');
  t('Sign-in: a Warehouse account cannot use the driver app', /cannot use the driver app/.test(D.driverSignIn(s, 'kiri@tyrewow.example', 'x').errors.email || ''));
  const tama = D.driverSignIn(s, ' TAMA@tyrewow.example ', 'any');
  t('Sign-in: Tama (Driver) signs in, ignoring case and spaces, with no code', tama.ok && tama.user.id === 'tama' && tama.twoStep === false);
  const mere = D.driverSignIn(s, 'mere@tyrewow.example', 'any');
  t('Sign-in: Mere has two-step on, so a code is needed', mere.ok && mere.twoStep === true && D.codeDestination(mere.user).channel === 'Text' && D.codeDestination(mere.user).shown === '021 ••• 0000');
  t('Sign-in code: 6 numbers, and the right ones', D.checkSignInCode('482913', '') === 'Enter the 6-digit code.' && D.checkSignInCode('482913', '4829') === 'The code is 6 numbers.' && !!D.checkSignInCode('482913', '111111') && D.checkSignInCode('482913', '482 913') === '');
  s.staff.find((u) => u.id === 'tama').status = 'Disabled';
  t('Sign-in: a turned-off account is refused', /turned off/.test(D.driverSignIn(s, 'tama@tyrewow.example', 'x').errors.email || ''));
  s = buildSeed();
  t('Where are you?: the round has more than 15 shops', D.sitesFor(s).length >= 15, D.sitesFor(s).length);
  t('Search by name', D.searchSites(s, 'botany').map((x) => x.id).join() === 'botany-tyre-centre');
  t('Search by suburb and kind, any case, every word', D.searchSites(s, 'MT retailer').every((x) => /mt/i.test(x.name + x.area) && x.kind.includes('Retailer')) && D.searchSites(s, 'mt retailer').length >= 1);
  t('An empty search lists every shop, last used first', D.searchSites(s, '  ').length === D.sitesFor(s).length && D.searchSites(s, '')[0].id === s.lastSite);
  t('No match gives an empty list', D.searchSites(s, 'zzzz').length === 0);
}
