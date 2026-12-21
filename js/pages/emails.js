// E1 "Emails and texts" (reference page, added 21 Dec 2026 at the client's request): every automatic message,
// who gets it, when it is sent, and how it looks, with sample details from the demo data. The wording is the live
// A15 wording, so an edit there shows here at once; switched-off messages say so. "How it works" walks through
// each journey and the messages each step sends.
import { boot } from '../boot.js';
import { getState, subscribe } from '../store.js';
import { url } from '../paths.js';
import { esc, patch } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { dayTime } from '../ui/format.js';
import { messageView, sampleMessage, AUDIENCES, DESIGN } from '../ui/email.js';

boot();
const root = document.getElementById('ref');

// ---------- How it works: each journey, step by step, with the messages each step sends ----------
const JOURNEYS = [
  { title: 'A customer order, fitted at a shop', sub: 'Most orders. Screens C10, C6, C7, T6, T7, A5.', steps: [
    ['Paid at checkout', 'The order is placed and paid (C10). Provider tyres are reserved at once.', ['order-confirmed', 'fitting-job', 'set-aside']],
    ['Provider sets the tyre aside', 'Within 4 working hours (A9). If they do not, or cannot find it, staff are told.', ['not-set-aside', 'tyre-not-found']],
    ['Collection planned', 'The tyre goes on the next run (Tuesday or Thursday).', ['collection-booked']],
    ['Dispatched', 'Packed at the base and sent to the installer shop (A5).', ['order-dispatched']],
    ['Delivered to the shop', 'The shop marks it received (T7).', ['delivered-to-shop']],
    ['Fitted', 'The shop marks it fitted (T7). The order is complete.', ['fitted']]
  ] },
  { title: 'A customer order, delivered to an address', sub: 'When private delivery is on (A9, A15).', steps: [
    ['Paid at checkout', 'The order is placed and paid (C10).', ['order-confirmed']],
    ['Dispatched', 'Sent by courier (A5).', ['order-dispatched']],
    ['Delivered', 'The courier confirms delivery.', ['order-delivered']]
  ] },
  { title: 'A problem with a tyre', sub: 'Screens C8, A10.', steps: [
    ['Customer reports a problem', 'From My orders (C8), with photos.', ['claim-received', 'claim-new']],
    ['Claim decided', 'Approved, refunded or declined on Returns and claims (A10). Every change of status.', ['claim-update']]
  ] },
  { title: 'Trade accounts', sub: 'Screens T1, T2, A6, T4, T9.', steps: [
    ['Business applies', 'The trade application (T1).', ['trade-received', 'trade-application-new']],
    ['Account approved', 'One click on Trade accounts (A6) sets the roles.', ['trade-approved']],
    ['Trade order paid', 'Trade checkout (T4). The tax invoice is in their orders (T9).', ['trade-order-placed']]
  ] },
  { title: 'Providers and their stock', sub: 'Screens T6, A1, A7.', steps: [
    ['A provider tyre sells', 'No customer details, ever.', ['set-aside']],
    ['Stock check coming up', '2 days before the check is due (every 14 days, A9).', ['stock-check']],
    ['Stock check missed', 'The tyres leave the shop until confirmed. The provider is reminded again and staff are told.', ['stock-check', 'stock-check-overdue']],
    ['Listed for a long time', 'Tyres listed longer than the re-inspection age (90 days, A9).', ['reinspection-due']],
    ['Month end', 'The statement is approved, then the payout is marked paid (A7).', ['statement']]
  ] },
  { title: 'Staff', sub: 'Admin and the driver app.', steps: [
    ['Signing in', 'Staff with two-step sign-in get a code (A11). It cannot be switched off.', ['sign-in-code']],
    ['Low stock', 'Daily, when a size runs under the limit. Off, as on the A15 board.', ['low-stock']]
  ] }
];

// ---------- Page ----------
const chip = (s, id) => {
  const t = (s.templates || []).find((x) => x.id === id);
  if (!t) return '';
  return `<a class="mchip${t.on === false ? ' off' : ''}" href="#m-${esc(id)}"><span class="mchip-n">${esc(t.name)}</span><span class="mchip-to">${esc(t.to)} · ${esc(t.channel)}${t.on === false ? ' · Off' : ''}</span></a>`;
};
function journeys(s) {
  return JOURNEYS.map((j) => `<article class="jr"><h3 class="d">${esc(j.title)}</h3><p class="jr-sub">${esc(j.sub)}</p>
    <ol class="jr-steps">${j.steps.map(([when, sd, ids], i) => `<li><div class="jr-when"><span class="num">${i + 1}</span><div><strong>${esc(when)}</strong><span>${esc(sd)}</span></div></div>
      <div class="jr-msgs">${ids.map((id) => chip(s, id)).join('')}</div></li>`).join('')}</ol></article>`).join('');
}
function block(s, t) {
  const last = s.messages.find((m) => m.template === t.id);
  const sample = sampleMessage(s, t);
  return `<article class="mb" id="m-${esc(t.id)}" aria-labelledby="h-${esc(t.id)}">
    <div class="mb-head">
      <div class="mb-t"><h3 class="d" id="h-${esc(t.id)}">${esc(t.name)}</h3>
        <span class="badge ${t.on === false ? 'b-grey' : 'b-green'}">${t.on === false ? 'Off' : t.locked ? 'Always on' : 'On'}</span>
        ${t.added ? '<span class="badge b-blue">Added 21 Dec</span>' : ''}</div>
      <dl class="mb-facts"><div><dt>To</dt><dd>${esc(t.to)}</dd></div><div><dt>Sent by</dt><dd>${esc(t.channel)}</dd></div><div><dt>Sent when</dt><dd>${esc(t.when)}</dd></div>
        <div><dt>Last sent in this demo</dt><dd>${last ? `${esc(dayTime(last.at))} to ${esc(last.to)}` : 'Not yet'}</dd></div></dl>
      <a class="mb-edit" href="${url('admin/settings.html?section=templates&template=' + encodeURIComponent(t.id))}">${icon('pen', 16)}Change the wording or switch it off (A15)</a>
    </div>
    ${messageView(s, sample)}
  </article>`;
}
function render() {
  const s = getState();
  const tpls = s.templates || [];
  const byAud = AUDIENCES.map(([k, label]) => [k, label, tpls.filter((t) => (DESIGN[t.id] || { aud: 'staff' }).aud === k)]).filter(([, , l]) => l.length);
  const on = tpls.filter((t) => t.on !== false).length;
  const sent = s.messages.length;
  patch(root, `<div class="emp">
    <header class="emp-hero">
      <div class="emp-k">Tyrewow · emails and texts · 21 December 2026</div>
      <h1 class="d">Every email and text, and when it is sent</h1>
      <p>Tyrewow sends ${tpls.length} automatic messages: to customers, trade buyers, installer shops, providers and our own staff. Each one below shows who gets it, what triggers it and how it looks, with sample details from the demo. The wording is the live wording from Settings and templates (A15), so a change there shows here at once.</p>
      <div class="emp-stats">
        <div><strong>${tpls.length}</strong><span>automatic messages</span></div>
        <div><strong>${on}</strong><span>switched on</span></div>
        <div><strong>${tpls.filter((t) => t.added).length}</strong><span>added on 21 Dec, after the A15 board's 13</span></div>
        <div><strong>${sent}</strong><span>sent in this demo so far · <a href="${url('index.html#outbox-sec')}">Outbox</a></span></div>
      </div>
    </header>
    <nav class="emp-jump" aria-label="On this page"><a href="#how">How it works</a>${byAud.map(([k, label]) => `<a href="#aud-${k}">${esc(label)}</a>`).join('')}</nav>
    <section id="how" class="emp-sec" aria-labelledby="h-how"><h2 class="d" id="h-how">How it works</h2>
      <p class="emp-p">Each journey, step by step, and the messages each step sends. Tap a message to see it.</p>
      <div class="jr-grid">${journeys(s)}</div></section>
    ${byAud.map(([k, label, list]) => `<section id="aud-${k}" class="emp-sec" aria-labelledby="h-aud-${k}"><h2 class="d" id="h-aud-${k}">${esc(label)}</h2>
      ${k === 'customer' ? '<p class="emp-p">Customer emails never name where a tyre came from, its grade or a storage bay. The order tracker at the top of each order email shows where the order has got to.</p>'
        : k === 'provider' ? '<p class="emp-p">Provider messages never include customer details. Providers choose which ones they get in their portal (T6).</p>'
        : k === 'staff' ? '<p class="emp-p">Staff alerts go to the roles named, and also show on Today (A1).</p>' : ''}
      ${list.map((t) => block(s, t)).join('')}</section>`).join('')}
    <p class="emp-note">Nothing is really sent in this prototype: every message goes to the Outbox on the control page. Values in [brackets] are placeholders to confirm.</p>
  </div>`);
}
render();
subscribe(render);
