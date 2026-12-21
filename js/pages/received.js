// T2 Application received: thanks the applicant and shows both emails that are sent automatically, the one
// sent now and the one sent when Tyrewow approves the account on A6. Without ?id= it shows the board's sample.
import { boot } from '../boot.js';
import { getState, subscribe } from '../store.js';
import { esc, patch } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url, asset } from '../paths.js';

boot();
const root = document.getElementById('page-root');
const id = new URLSearchParams(location.search).get('id');
const SAMPLE = { business: 'Mt Roskill Tyres Ltd', trading: 'Mt Roskill Tyres', contact: { name: 'Alex Morgan', email: 'alex@example.co.nz' }, status: 'Pending' };
const logo = `<img src="${asset('logo-tyrewow.png')}" alt="Tyrewow, certified used tyres" width="122" height="40" style="height:40px;width:auto;display:block;align-self:flex-start">`;

function render() {
  const s = getState();
  const app = (id && s.applications.find((a) => a.id === id)) || SAMPLE;
  const first = app.contact.name.split(' ')[0];
  const short = app.trading || app.business.replace(/\s+(Ltd|Limited)$/i, '');
  const head = (subject) => `<div class="mail-h"><div><strong>From:</strong> Tyrewow &lt;trade@[domain]&gt;</div><div><strong>To:</strong> ${esc(app.contact.email)}</div><div><strong>Subject:</strong> ${esc(subject)}</div></div>`;
  const state = app.status === 'Approved' ? `<span class="badge b-green">${icon('check', 14)}Sent: the account is approved</span>` : app.status === 'Declined' ? '<span class="badge b-grey">Not sent: the application was declined</span>' : '<span class="badge b-grey">Sent when we approve the account</span>';
  const signIn = url('trade/index.html' + (app.status === 'Approved' && app.accountId ? '?signin=' + encodeURIComponent(app.accountId) : ''));
  patch(root, `<div class="t2-head"><span class="ico-l">${icon('clock', 34)}</span>
      <h1 class="d">Application received</h1>
      <p>Thanks, ${esc(first)}. We will review ${esc(short)} and email you at ${esc(app.contact.email)}, usually within [1 to 2 working days].</p></div>
    <div class="lbl" style="text-align:center;margin-top:34px">Emails sent automatically</div>
    <div class="mails">
      <article class="card mail" aria-label="Email: We have received your trade application">${head('We have received your trade application')}
        <div class="mail-b">${logo}<h2 class="d">Thanks for applying</h2>
          <p>Hi ${esc(first)}, we have your application for <strong>${esc(app.business)}</strong>. A member of our team will review it and reply within [1 to 2 working days].</p>
          <p>Until then you can browse tyres at retail prices.</p>
          <a class="btn btn-primary btn-sm" style="align-self:flex-start" href="${url('site/index.html')}">Browse tyres</a></div></article>
      <article class="card mail" aria-label="Email: Your Tyrewow trade account is approved">${head('Your Tyrewow trade account is approved')}
        <div class="mail-b">${logo}<h2 class="d">You are approved</h2>
          <p>Hi ${esc(first)}, <strong>${esc(short)}</strong> now has a Tyrewow trade account. Sign in to see trade prices and Deals.</p>
          <ul>${['Trade prices', 'Deals', 'Installer partner jobs (if you chose to fit for customers)', 'Provider portal (if you chose to provide tyres). We will call to agree terms and book a visit to list your tyres.'].map((x) => `<li>${icon('check', 18)}<span>${esc(x)}</span></li>`).join('')}</ul>
          <a class="btn btn-primary btn-sm" style="align-self:flex-start" href="${signIn}">Sign in to my trade account</a>
          ${id ? `<div data-demo-only style="margin-top:4px">${state}</div>` : ''}</div></article>
    </div>
    <div class="tip admin-note">${icon('info', 18)}<span><strong>For the admin:</strong> the application lands in Admin, Trade accounts. One click approves it and sets the roles: Buyer (price tier and Deals), Installer and Provider (provider terms, site and payout rule). Screen A6.${id ? ` <a href="${url('admin/trade-accounts.html?application=' + encodeURIComponent(app.id))}" data-demo-only>Open it on A6</a>` : ''}</span></div>`);
}
render();
subscribe(render);
