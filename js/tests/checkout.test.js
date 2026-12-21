// Checkout, payment, accounts and claims (BRIEF.md "Business logic 5 and 6"; requirements 15 and 18 Dec).
import { buildSeed, CLOCK_START } from '../data/seed.js';
import { addToCart, cartOf, confirmSpec, specConfirmed, removeFromCart, expireNow, reHoldReplacing, moveCart } from '../logic/cart.js';
import { validateCheckout, fittingShops, findArea, isNZMobile, isPOBox, isCardNumber, cardExpiryError, beginPayment, settlePayment, orderDetails, cartReadyFrom } from '../logic/checkout.js';
import { accountErrors, createAccount, signIn, claimGuestOrder, ordersFor } from '../logic/accounts.js';
import { createClaim, reportableOrders } from '../logic/claims.js';
import { customerSteps, confirmationSteps } from '../logic/orders.js';
import { dayShort } from '../ui/format.js';
import { MINUTE } from '../logic/time.js';

const CONT = 'continental-ecocontact6-195-65r15';
const T0 = CLOCK_START; // Tue 11 Nov, 10:30 am
const GOOD = {
  first: 'Sam', last: 'Taylor', email: 'sam.taylor@example.co.nz', mobile: '021 000 0000',
  dl: 'shop', shopId: 'mt-albert', street: '', suburb: '', city: '', postcode: '',
  pm: 'card', cardNo: '4242 4242 4242 4242', cardExp: '12 / 28', cardCvc: '123', cardName: 'Sam Taylor', same: true,
  bstreet: '12 Example Street', bsuburb: 'Mt Roskill', bcity: 'Auckland', bpostcode: '1041'
};
const ADDR = Object.assign({}, GOOD, { dl: 'addr', street: '12 Example Street', suburb: 'Mt Roskill', city: 'Auckland', postcode: '1041' });

function cartOf2(s, key = 'guest') {
  addToCart(s, key, ['TW-001041', 'TW-001042'], T0, CONT);
  return cartOf(s, key);
}
function pay(s, key, outcome, f = GOOD, at = T0 + MINUTE) {
  s.nextPayment = outcome;
  beginPayment(s, key, orderDetails(s, f, null), at);
  return settlePayment(s, key, at + 11000);
}

export default function (t) {
  // Validation
  let s = buildSeed();
  t('A complete checkout form has no errors', Object.keys(validateCheckout(s, GOOD, T0)).length === 0, JSON.stringify(validateCheckout(s, GOOD, T0)));
  const empty = validateCheckout(s, { dl: 'addr', pm: 'card', same: true }, T0);
  t('Required fields: name, email, mobile, address and card fields', ['first', 'last', 'email', 'mobile', 'street', 'suburb', 'city', 'postcode', 'cardNo', 'cardExp', 'cardCvc', 'cardName'].every((k) => empty[k]), Object.keys(empty).join(','));
  t('Email format is checked', validateCheckout(s, Object.assign({}, GOOD, { email: 'sam@example' }), T0).email === 'Enter an email address like name@example.co.nz.');
  t('NZ mobile: 021 000 0000 and +64 21 000 0000 pass', isNZMobile('021 000 0000') && isNZMobile('+64 21 000 0000'));
  t('NZ mobile: a landline (09 000 0000) is refused', !isNZMobile('09 000 0000'));
  t('Postcode must be 4 digits', validateCheckout(s, Object.assign({}, ADDR, { postcode: '104' }), T0).postcode === 'Enter a 4-digit postcode.');
  t('No PO Box for address delivery', isPOBox('PO Box 1234') && isPOBox('P.O. Box 9') && !isPOBox('12 Boxwood Street')
    && /PO Box/.test(validateCheckout(s, Object.assign({}, ADDR, { street: 'PO Box 1234' }), T0).street || ''));
  t('A PO Box is fine as a billing address', !validateCheckout(s, Object.assign({}, GOOD, { bstreet: 'PO Box 1234' }), T0).bstreet);
  t('A fitting shop needs a billing address (no delivery address to copy)', validateCheckout(s, Object.assign({}, GOOD, { bstreet: '' }), T0).bstreet);
  t('Address delivery with "same as delivery" needs no billing address', !validateCheckout(s, Object.assign({}, ADDR, { bstreet: '' }), T0).bstreet);
  t('Card number: the sample 4242 4242 4242 4242 passes, a mistyped one fails', isCardNumber('4242 4242 4242 4242') && !isCardNumber('4242 4242 4242 4241'));
  t('Card expiry: 10 / 26 has expired on the demo date (Nov 2026)', cardExpiryError('10 / 26', T0) !== '' && cardExpiryError('11 / 26', T0) === '');
  s.settings.privateDelivery = false;
  t('With private delivery off, "To your address" cannot be chosen', !!validateCheckout(s, ADDR, T0).dl);
  s.settings.afterpay = false;
  t('With Afterpay off, it cannot be chosen', !!validateCheckout(s, Object.assign({}, GOOD, { pm: 'ap' }), T0).pm);

  // Fitting shops
  s = buildSeed();
  const ready = cartReadyFrom(s, 'guest', T0);
  const list = fittingShops(s, { ready });
  t('Shop list from Mt Roskill: board distances, nearest first, paused Manukau left out', list.map((x) => x.shop.name + ' ' + x.km).join(', ') === 'Mt Albert Tyre & Auto 3.2, Mt Roskill Tyres 5.4, Penrose Tyre Centre 8.9, Henderson Wheel Works 14.1', list.map((x) => x.shop.name + ' ' + x.km).join(', '));
  t('Next free fitting follows Ready from: Thu 13 Nov at Mt Albert, Fri 14 Nov at Penrose, Mon 17 Nov at Henderson',
    [list[0], list[2], list[3]].map((x) => dayShort(x.next)).join(', ') === 'Thu 13 Nov, Fri 14 Nov, Mon 17 Nov', list.map((x) => dayShort(x.next)).join(', '));
  const hen = fittingShops(s, { area: '0612' });
  t('Searching postcode 0612 (Henderson) puts Henderson Wheel Works first', hen[0].shop.id === 'henderson-ww', hen.map((x) => x.shop.name + ' ' + x.km).join(', '));
  t('An unknown suburb gives no list (the page says so)', fittingShops(s, { area: 'Atlantis' }) === null && findArea('mt alb').name === 'Mt Albert');
  addToCart(s, 'guest', ['TW-000856'], T0, null); // a tyre kept at Mt Roskill Tyres (provider site)
  t('A tyre at a provider site moves Ready from to the collection run day (Thu 13 Nov)', dayShort(cartReadyFrom(s, 'guest', T0)) === 'Thu 13 Nov', dayShort(cartReadyFrom(s, 'guest', T0)));

  // Specification confirmation (C3b)
  s = buildSeed();
  cartOf2(s);
  t('Before C3b the specification is not confirmed', !specConfirmed(s, 'guest'));
  confirmSpec(s, 'guest', T0);
  t('C3b stores the confirmation with the serials', specConfirmed(s, 'guest') && cartOf(s, 'guest').spec.serials.join() === 'TW-001041,TW-001042');
  removeFromCart(s, 'guest', ['TW-001042']);
  t('Any change to the tyres clears the confirmation', !specConfirmed(s, 'guest'));

  // Payment outcomes
  s = buildSeed();
  cartOf2(s); confirmSpec(s, 'guest', T0);
  s.nextPayment = 'declined';
  beginPayment(s, 'guest', orderDetails(s, GOOD, null), T0 + MINUTE);
  t('Pay moves the tyres to Payment pending', ['TW-001041', 'TW-001042'].every((x) => s.tyres.find((y) => y.serial === x).status === 'payment-pending'));
  t('The next payment returns to success once used', s.nextPayment === 'success');
  t('Nothing happens before the bank answers', settlePayment(s, 'guest', T0 + MINUTE + 500) === null);
  let r = settlePayment(s, 'guest', T0 + MINUTE + 2000);
  t('Declined: an error, and the tyres stay held', r.status === 'declined' && !r.released && r.left === 2 && s.tyres.find((y) => y.serial === 'TW-001041').status === 'held', JSON.stringify(r));
  r = pay(s, 'guest', 'declined');
  r = pay(s, 'guest', 'declined');
  t('After 3 declines the tyres are released', r.released === true && !cartOf(s, 'guest') && s.tyres.find((y) => y.serial === 'TW-001041').status === 'available', JSON.stringify(r));

  s = buildSeed();
  cartOf2(s); confirmSpec(s, 'guest', T0);
  r = pay(s, 'guest', 'afterpay-cancelled', Object.assign({}, GOOD, { pm: 'ap' }));
  t('Afterpay cancelled: the tyres stay held and it is not a failed payment', r.status === 'cancelled' && cartOf(s, 'guest').status === 'held' && !cartOf(s, 'guest').failures);
  s.nextPayment = '3ds';
  beginPayment(s, 'guest', orderDetails(s, GOOD, null), T0 + 2 * MINUTE);
  t('3-D Secure: still waiting after 5 seconds', settlePayment(s, 'guest', T0 + 2 * MINUTE + 5000) === null);
  r = settlePayment(s, 'guest', T0 + 2 * MINUTE + 10000);
  t('3-D Secure: paid after 10 seconds', r && r.status === 'paid');
  const o = r.order;
  t('Success creates the order with its Ready from date (Wed 12 Nov, base tyres)', dayShort(o.readyFrom) === 'Wed 12 Nov', dayShort(o.readyFrom));
  t('The order keeps the specification confirmation with the serials', o.spec && o.spec.serials.join() === 'TW-001041,TW-001042' && o.specConfirmedAt === T0);
  t('The cart is emptied and the tyres are sold', !cartOf(s, 'guest') && s.tyres.find((y) => y.serial === 'TW-001041').status === 'sold');
  t('The confirmation email goes to the address given at checkout', r.messages.some((m) => m.template === 'order-confirmed' && m.to === 'sam.taylor@example.co.nz' && /ready from Wed 12 Nov/.test(m.text)), JSON.stringify(r.messages));
  t('The card number is not kept, only its last 4 digits', !JSON.stringify(o).includes('4242 4242') && o.payment.last4 === '4242');
  const steps = customerSteps(s, o);
  t('Customer steps: placed and paid, then "Ready from Wednesday 12 Nov"', steps[0].done && steps[1].sub.startsWith('Ready from Wednesday 12 Nov'), steps[1].sub);

  // Hold runs out during checkout (S8)
  s = buildSeed();
  cartOf2(s);
  expireNow(s, 'guest', T0 + MINUTE);
  s.tyres.find((y) => y.serial === 'TW-001042').status = 'sold'; // sold to someone else while the hold had run out
  const rep = reHoldReplacing(s, 'guest', T0 + 2 * MINUTE);
  t('Re-hold keeps the tyre still on sale and replaces the sold one with the next best match (7.0 mm)', rep.length === 1 && rep[0].gone.serial === 'TW-001042' && rep[0].by && rep[0].by.serial === 'TW-001043'
    && cartOf(s, 'guest').serials.join() === 'TW-001041,TW-001043' && cartOf(s, 'guest').status === 'held', JSON.stringify(rep.map((x) => [x.gone.serial, x.by && x.by.serial])));
  t('Pay is refused while the hold has run out', (() => { const s2 = buildSeed(); cartOf2(s2); expireNow(s2, 'guest', T0 + MINUTE); return beginPayment(s2, 'guest', orderDetails(s2, GOOD, null), T0 + MINUTE) === null; })());

  // Accounts
  s = buildSeed();
  t('Create an account: password of at least 10 characters', accountErrors(s, { first: 'A', last: 'B', email: 'a@example.co.nz', password: 'short' }).password);
  t('Create an account: an email already in use is refused', /already exists/.test(accountErrors(s, { first: 'A', last: 'B', email: 'Sam.Taylor@example.co.nz', password: '0123456789' }).email || ''));
  cartOf2(s);
  signIn(s, 'sam', T0 + MINUTE);
  t('Signing in brings the guest cart along', s.persons.site === 'sam' && !cartOf(s, 'guest') && cartOf(s, 'sam').serials.length === 2 && s.tyres.find((y) => y.serial === 'TW-001041').holdId === 'sam');
  s = buildSeed();
  addToCart(s, 'sam', ['TW-001041', 'TW-001042', 'TW-001043'], T0, CONT);
  addToCart(s, 'guest', ['TW-001044', 'TW-001045'], T0, CONT);
  const mv = moveCart(s, 'guest', 'sam', T0 + MINUTE);
  t('Joining carts keeps the 4-tyre limit; the extra tyre goes back on sale', cartOf(s, 'sam').serials.length === 4 && mv.released.join() === 'TW-001045' && s.tyres.find((y) => y.serial === 'TW-001045').status === 'available');
  s = buildSeed();
  cartOf2(s); confirmSpec(s, 'guest', T0);
  r = pay(s, 'guest', 'success');
  const acc = createAccount(s, { first: 'Ana', last: 'Smith', email: 'ana@example.co.nz' });
  claimGuestOrder(s, r.order.id, acc.id);
  t('A guest order placed with Sam\'s email shows in Sam\'s orders', (() => { const s2 = buildSeed(); cartOf2(s2); confirmSpec(s2, 'guest', T0); const r2 = pay(s2, 'guest', 'success'); return ordersFor(s2, 'sam')[0].id === r2.order.id; })());
  const cs = confirmationSteps(s, r.order);
  t('C6 steps for a shop order: Ready from Wednesday 12 Nov, estimated at the shop Thursday 13 Nov', cs[0].sub === 'Ready from Wednesday 12 Nov. Your two tyres are checked and packed.' && cs[1].label === 'Delivered to Mt Albert Tyre & Auto' && cs[1].sub.startsWith('Estimated Thursday 13 Nov') && cs[0].now, cs.map((x) => x.sub).join(' / '));
  t('C6 "Create account" adds the guest order to the new account', s.orders.find((x) => x.id === r.order.id).customerId === acc.id && acc.id === 'ana');

  // Claims (C8)
  s = buildSeed();
  t('C8 lists Sam\'s orders, newest first', reportableOrders(s, 'sam').map((x) => x.id).join(',') === 'TW-10476,TW-10482,TW-10311,TW-10020', reportableOrders(s, 'sam').map((x) => x.id).join(','));
  const cl = createClaim(s, { orderId: 'TW-10311', serial: 'TW-000804', customerId: 'sam', problem: 'The tyre is faulty or damaged', text: 'Bulge', photos: 1 }, T0);
  t('A report creates a New claim for A10 (a second claim on the same order gets its own number)', cl.status === 'New' && cl.id === 'CL-10311-2' && s.claims[0] === cl, cl.id);
}
