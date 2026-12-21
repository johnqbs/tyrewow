// "Never shown outside the admin" (BRIEF.md "Business logic 11"): loads every customer page and the trade
// buyer pages in a hidden frame and scans the text for grades, providers, bays, payouts and "DOT".
import { getState, setPerson } from '../store.js';

const CUSTOMER = ['site/index.html', 'site/about.html', 'site/tyre.html?model=continental-ecocontact6-195-65r15&qty=2', 'site/tyre.html?model=michelin-primacy4-195-65r15&qty=4',
  'site/cart.html', 'site/checkout.html', 'site/order-confirmed.html?id=TW-10479', 'site/sign-in.html', 'site/account/orders.html', 'site/account/report.html?order=TW-10479',
  'site/info/warranty.html', 'site/info/returns.html', 'site/info/delivery.html', 'site/info/contact.html', 'site/info/terms.html', 'site/info/privacy.html', 'site/info/sizing.html'];
// T1 and T2 explain the provider role to applicants in the boards' words ("monthly payouts", "payout rule").
const APPLY = ['trade/apply.html', 'trade/application-received.html'];
const TRADE = ['trade/index.html', 'trade/shop.html', 'trade/shop.html?deals=1', 'trade/checkout.html', 'trade/orders.html', 'trade/order-placed.html?id=TW-10485'];
const ALWAYS = [[/\bDOT\b/, 'DOT'], [/\bgrade[sd]?\b/i, 'grade'], [/\bA\+\+/, 'A++'], [/\bBay \d/, 'bay'], [/\bRack [A-Z]?\d/, 'rack'], [/payout/i, 'payout'], [/consignment/i, 'consignment'], [/Albany Auto Group/, 'provider name'], [/Henderson Auto\b(?! ?Group)/, 'provider name']];
const CUSTOMER_ONLY = [[/\bprovider/i, 'provider']];

function load(frame, src) {
  return new Promise((resolve) => {
    frame.onload = () => setTimeout(resolve, 900);
    frame.src = src;
  });
}

export default async function (t) {
  // A page opened straight from disk cannot read another page in a frame, so this scan needs the local server.
  if (location.protocol === 'file:') {
    t('Skipped here: open tests.html through a local server (see README) to scan the customer and trade pages', true);
    return;
  }
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:absolute;left:-9999px;width:1280px;height:900px';
  frame.title = 'Page scan';
  document.body.appendChild(frame);
  const keep = Object.assign({}, getState().persons);
  setPerson('site', 'jordan');
  setPerson('trade', 'auckland-wheel-tyre'); // a buyer-only account: the trade pages without the provider or installer parts
  for (const [pages, rules] of [[CUSTOMER, ALWAYS.concat(CUSTOMER_ONLY)], [APPLY, ALWAYS.filter(([, l]) => l !== 'payout')], [TRADE, ALWAYS]]) {
    for (const p of pages) {
      await load(frame, p);
      const text = frame.contentDocument.body.innerText.replace(/Demo[\s\S]*?Not part of the product[\s\S]*$/, '');
      const hits = rules.filter(([re]) => re.test(text)).map(([, label]) => label);
      t(`${p} shows no ${'grades, providers, bays, payouts or DOT'}`, !hits.length, hits.join(', '));
    }
  }
  Object.entries(keep).forEach(([k, v]) => setPerson(k, v));
  frame.remove();
}
