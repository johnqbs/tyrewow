// A tiny browser test runner: each test file exports a function that receives t(name, ok, detail).
import seed from './seed.test.js';
import logic from './logic.test.js';
import shop from './shop.test.js';
import checkout from './checkout.test.js';
import scan from './scan.test.js';
import ops from './ops.test.js';
import partners from './partners.test.js';
import trade from './trade.test.js';
import admin from './admin.test.js';
import demo from './demo.test.js';
import messages from './messages.test.js';

const files = [['Seed data', seed], ['Rules', logic], ['Shop listing and search', shop], ['Checkout, payment, accounts and claims', checkout], ['Operations and the driver app', ops], ['Partners, fitting jobs and trade accounts', partners], ['Trade buying', trade], ['Settings and the rest of admin', admin], ['Scenarios and demo tools', demo], ['Emails, texts and driver sign-in', messages], ['Never shown outside the admin', scan]];
const out = document.getElementById('results');
const summary = document.getElementById('summary');
// Wrapped in an async function: the prototype also runs as one plain script (js/bundle.js), which has no top-level await.
(async () => {
  let pass = 0, fail = 0;
  for (const [group, fn] of files) {
    const t = (name, ok, detail = '') => {
      ok ? pass++ : fail++;
      const li = document.createElement('li');
      li.className = ok ? 'pass' : 'fail';
      li.textContent = `${ok ? 'PASS' : 'FAIL'} · ${group}: ${name}${!ok && detail !== '' ? ' (got ' + detail + ')' : ''}`;
      out.appendChild(li);
      summary.textContent = `Running… ${pass} passed, ${fail} failed`;
    };
    try { await fn(t); } catch (e) { t('runs without errors', false, e.message); }
  }
  summary.textContent = `${pass} passed, ${fail} failed`;
  summary.className = fail ? 'fail' : 'pass';
  document.body.dataset.done = 'true';
})();
