// Designed emails and texts (added 21 Dec 2026 at the client's request). Every automatic message in the Outbox,
// on the "Emails and texts" reference page and in A15's Preview is drawn here, in the style of the T2 board's
// email previews: who it is from and to, the logo, a heading, the A15 wording as written, then what the message
// is about (the order and where it has got to, the tyres to set aside, the code) and one button.
// Customer and trade emails never show grades, providers, bays or payouts; provider emails never show customers.
import { url, asset } from '../paths.js';
import { esc } from './dom.js';
import { icon } from './icons.js';
import { money, dayMed, dayShort, plural } from './format.js';
import { orderById, orderTotals, orderReadyFrom, shopArrival } from '../logic/orders.js';
import { TEMPLATES, fill } from '../data/templates.js';
import { SAMPLE_VALUES } from '../logic/settings.js';
import { openModal } from './modal.js';

export const AUDIENCES = [['customer', 'Customers'], ['trade', 'Trade buyers and applicants'], ['installer', 'Installer shops'], ['provider', 'Providers'], ['staff', 'Tyrewow staff']];

const ORDERS = ['View my order', 'site/account/orders.html'];
const TODAY = ['Open Today', 'admin/index.html'];
const PORTAL = (label) => [label, 'trade/provider.html'];
/** How each message looks: who it is for, the sender, the heading, the step it marks on an order and its button. */
export const DESIGN = {
  'order-confirmed': { aud: 'customer', from: 'orders', title: 'Thanks for your order', stage: 0, cta: ORDERS },
  'order-dispatched': { aud: 'customer', from: 'orders', title: 'Your tyres are on their way', stage: 1, cta: ['Track my order', 'site/account/orders.html'] },
  'delivered-to-shop': { aud: 'customer', from: 'orders', title: 'Your tyres are at the shop', stage: 2, cta: ORDERS },
  fitted: { aud: 'customer', from: 'orders', title: 'Your tyres are fitted', stage: 4, cta: ['Shop tyres', 'site/index.html'] },
  'order-delivered': { aud: 'customer', from: 'orders', title: 'Your tyres are delivered', stage: 2, cta: ORDERS },
  'claim-received': { aud: 'customer', from: 'orders', title: 'We have your report', cta: ORDERS },
  'claim-update': { aud: 'customer', from: 'orders', title: 'Update on your claim', cta: ORDERS },
  'trade-received': { aud: 'trade', from: 'trade', title: 'Thanks for applying', cta: ['Browse tyres', 'site/index.html'] },
  'trade-approved': { aud: 'trade', from: 'trade', title: 'You are approved', cta: ['Sign in to my trade account', 'trade/index.html'] },
  'trade-order-placed': { aud: 'trade', from: 'trade', title: 'Order confirmed', cta: ['View order and invoice', 'trade/orders.html'] },
  'fitting-job': { aud: 'installer', from: 'trade', title: 'New fitting job', cta: ['Open fitting jobs', 'trade/fitting-jobs.html'] },
  'set-aside': { aud: 'provider', from: 'providers', title: 'Sold: please set aside', cta: PORTAL('Set aside in my portal') },
  'stock-check': { aud: 'provider', from: 'providers', title: 'Please confirm your stock', cta: PORTAL('Confirm my stock') },
  'collection-booked': { aud: 'provider', from: 'providers', title: 'Collection booked', cta: PORTAL('See my stock') },
  statement: { aud: 'provider', from: 'providers', title: 'Your monthly statement', cta: PORTAL('See my payouts') },
  'not-set-aside': { aud: 'staff', from: 'alerts', title: 'Not set aside in time', cta: TODAY },
  'tyre-not-found': { aud: 'staff', from: 'alerts', title: 'Tyre not found at a provider', cta: TODAY },
  'stock-check-overdue': { aud: 'staff', from: 'alerts', title: 'Stock check overdue', cta: TODAY },
  'reinspection-due': { aud: 'staff', from: 'alerts', title: 'Due for re-inspection', cta: TODAY },
  'low-stock': { aud: 'staff', from: 'alerts', title: 'Sizes running low', cta: ['Open Inventory', 'admin/inventory.html'] },
  'trade-application-new': { aud: 'staff', from: 'alerts', title: 'New trade application', cta: ['Review in Trade accounts', 'admin/trade-accounts.html'] },
  'claim-new': { aud: 'staff', from: 'alerts', title: 'New claim', cta: ['Open Returns', 'admin/returns.html'] },
  'sign-in-code': { aud: 'staff', from: 'no-reply', title: 'Your sign-in code', code: true }
};
const FOOT = {
  customer: 'You are getting this email because you ordered from Tyrewow.',
  trade: 'You are getting this email because your business has, or applied for, a Tyrewow trade account.',
  installer: 'You are getting this because your shop is a Tyrewow installer partner.',
  provider: 'You are getting this because you keep tyres for Tyrewow. Choose which messages you get in your portal.',
  staff: 'Staff alert from Tyrewow. Owner and Operations get these; change who in Roles and permissions.'
};

export const designOf = (msg) => {
  const d = DESIGN[msg.template] || { aud: 'staff', from: 'alerts', title: msg.subject };
  return msg.ref && msg.ref.aud ? Object.assign({}, d, { aud: msg.ref.aud }, msg.ref.aud === 'installer' ? { cta: DESIGN['fitting-job'].cta } : {}) : d;
};
export const hasEmail = (msg) => /email/i.test(msg.channel || '');
export const hasText = (msg) => /text/i.test(msg.channel || '');

// ---------- What the message is about ----------
function modelLines(state, o) {
  const by = {};
  o.lines.forEach((l) => {
    const t = state.tyres.find((x) => x.serial === l.serial);
    const m = t && state.catalogue.find((x) => x.id === t.modelId);
    const k = m ? m.id : l.serial;
    (by[k] = by[k] || { name: m ? `${m.brand} ${m.model}` : 'Tyre', size: m ? `${m.size} ${m.rating || ''}`.trim() : '', n: 0 }).n++;
  });
  return Object.values(by);
}
function orderBox(state, msg, d) {
  const o = msg.ref && msg.ref.order ? orderById(state, msg.ref.order) : null;
  if (!o) return '';
  const shop = o.delivery && o.delivery.type === 'shop' ? state.shops.find((x) => x.id === o.delivery.shopId) : null;
  const ready = orderReadyFrom(state, o);
  const lines = o.lines.length ? modelLines(state, o) : ((o.fill && o.fill.models) || []).map(([mid, n]) => { const m = state.catalogue.find((x) => x.id === mid); return { name: m ? `${m.brand} ${m.model}` : 'Tyre', size: m ? `${m.size} ${m.rating || ''}`.trim() : '', n }; });
  const n = o.lines.length || (o.fill ? o.fill.count : 0);
  const tot = o.lines.length ? orderTotals(state, o) : o.fill ? { total: Math.round(o.fill.net * 115) / 100 } : null;
  const rows = [
    ...lines.map((l) => `<div class="em-line"><span>${l.n} × ${esc(l.name)} <span class="em-mut">${esc(l.size)}</span></span></div>`),
    !lines.length && n ? `<div class="em-line"><span>${plural(n, 'tyre')}</span></div>` : ''
  ].join('');
  const facts = [
    ['Order', o.id],
    ['Ready from', dayMed(ready)],
    shop ? [d.aud === 'installer' ? 'Arrives at your shop' : 'Fitting at', d.aud === 'installer' ? dayMed(shopArrival(ready)) : `${shop.name}, ${shop.address}`] : null,
    !shop && o.delivery && o.delivery.type === 'address' ? ['Delivered to', addressText(o.delivery.address) || (msg.vals || {}).address] : null,
    o.delivery && o.delivery.type === 'trade' ? ['Delivered to', o.delivery.address || 'your shop'] : null,
    d.aud === 'installer' ? null : tot ? ['Total paid', `${money(tot.total)} incl. GST`] : null
  ].filter((f) => f && f[1]);
  return `<div class="em-box">${rows}<dl class="em-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>`;
}
export const addressText = (a) => (a ? [a.unit && a.street ? `${a.unit}/${a.street}` : a.street, a.suburb, a.city, a.postcode].filter(Boolean).join(', ') : '');

/** The order's journey with this email's step lit: the customer sees where the order has got to. */
function tracker(state, msg, d) {
  if (d.stage == null || d.aud !== 'customer') return '';
  const o = msg.ref && msg.ref.order ? orderById(state, msg.ref.order) : null;
  const shop = o ? o.delivery && o.delivery.type === 'shop' : msg.template !== 'order-delivered';
  const steps = shop ? ['Paid', 'On its way', 'At the shop', 'Fitting booked', 'Fitted'] : ['Paid', 'On its way', 'Delivered'];
  const at = Math.min(d.stage, steps.length - 1);
  return `<ol class="em-track" aria-label="Where your order is">${steps.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"><span class="dot" aria-hidden="true">${i <= at ? icon('check', 12) : ''}</span><span>${esc(s)}</span></li>`).join('')}</ol>`;
}

function providerBox(state, msg) {
  const serials = (msg.ref && msg.ref.serials) || [];
  if (!serials.length) return '';
  const rows = serials.map((sn) => {
    const t = state.tyres.find((x) => x.serial === sn);
    const m = t && state.catalogue.find((x) => x.id === t.modelId);
    return `<div class="em-line"><span><strong>${esc(sn)}</strong> ${m ? esc(`${m.brand} ${m.model} ${m.size}`) : ''}</span>${t && t.bay ? `<span class="em-mut">${esc(t.bay)}</span>` : ''}</div>`;
  }).join('');
  const v = msg.vals || {};
  return `<div class="em-box">${rows}<dl class="em-facts">${[['Set aside by', v.deadline], ['We collect on', v.collection_day]].filter(([, x]) => x).map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl></div>`;
}

// Staff alerts and the rest: the details the message was filled with, labelled.
const LABELS = { order_no: 'Order', provider_name: 'Provider', serial: 'Tyre', deadline: 'Deadline', due: 'Last confirmed', count: 'Tyres', days: 'Listed longer than (days)',
  business_name: 'Business', roles: 'Roles asked for', claim_no: 'Claim', problem: 'Problem', customer_name: 'Customer', month: 'Month', status: 'Status',
  claim_status: 'Claim status', collection_day: 'Collection day', sizes: 'Sizes', address: 'Delivered to' };
const FACTS = { 'order-delivered': ['order_no', 'address'], 'not-set-aside': ['order_no', 'provider_name', 'serial', 'deadline'], 'tyre-not-found': ['order_no', 'provider_name', 'serial'],
  'stock-check-overdue': ['provider_name', 'due', 'count'], 'reinspection-due': ['provider_name', 'count', 'days'], 'trade-application-new': ['business_name', 'roles'],
  'claim-new': ['claim_no', 'order_no', 'serial', 'problem'], 'claim-update': ['order_no', 'claim_status'], 'claim-received': ['claim_no', 'order_no'],
  'collection-booked': ['count', 'collection_day'], statement: ['month', 'status'], 'low-stock': ['sizes'] };
function factsBox(msg) {
  const keys = FACTS[msg.template];
  const v = msg.vals || {};
  if (!keys) return '';
  const rows = keys.filter((k) => v[k] != null && v[k] !== '').map((k) => `<div><dt>${esc(LABELS[k] || k)}</dt><dd>${esc(v[k])}</dd></div>`);
  return rows.length ? `<div class="em-box"><dl class="em-facts">${rows.join('')}</dl></div>` : '';
}

// ---------- The email and the text ----------
/** One designed email. opts: { at: 'Tue 11 Nov, 9:40 am' } shows when it was sent. */
export function emailCard(state, msg, opts = {}) {
  const d = designOf(msg);
  const from = `Tyrewow &lt;${esc(d.from || 'hello')}@[domain]&gt;`;
  const body = d.code
    ? `<p>${esc(msg.text.replace(/^Tyrewow:\s*/, ''))}</p><div class="em-code" aria-label="Sign-in code">${esc((msg.vals || {}).code || '')}</div>`
    : `<p>${esc(msg.text)}</p>`;
  const box = d.aud === 'provider' && msg.ref && msg.ref.serials ? providerBox(state, msg) : (msg.ref && msg.ref.order && ['customer', 'trade', 'installer'].includes(d.aud) ? orderBox(state, msg, d) : '') || factsBox(msg);
  const cta = d.cta ? `<a class="btn btn-primary btn-sm em-cta" href="${url(d.cta[1])}">${esc(d.cta[0])}</a>` : '';
  return `<article class="card mail em" aria-label="Email: ${esc(msg.subject)}">
    <div class="mail-h"><div><strong>From:</strong> ${from}</div><div><strong>To:</strong> ${esc(msg.to)}</div><div><strong>Subject:</strong> ${esc(msg.subject)}</div>${opts.at ? `<div><strong>Sent:</strong> ${esc(opts.at)}</div>` : ''}</div>
    <div class="mail-b">
      <img class="em-logo" src="${asset('logo-tyrewow.png')}" alt="Tyrewow, certified used tyres" width="113" height="40">
      <h2 class="d">${esc(d.title)}</h2>
      ${tracker(state, msg, d)}
      ${body}
      ${box}
      ${cta}
      <div class="em-foot"><strong>Tyrewow</strong> · Certified Used Tyres · New Zealand Business<br>[0800 000 000] · [email address]<br>${esc(FOOT[d.aud] || FOOT.staff)}</div>
    </div></article>`;
}
/** The text message as it shows on a phone. */
export function textCard(msg, opts = {}) {
  const t = /^Tyrewow:/.test(msg.text) ? msg.text : 'Tyrewow: ' + msg.text;
  const to = msg.mobile || msg.to;
  return `<div class="em-sms" aria-label="Text message to ${esc(to)}">
    <div class="em-sms-h">${icon('phone', 16)}<span>Text to ${esc(to)}</span>${opts.at ? `<span class="em-mut">${esc(opts.at)}</span>` : ''}</div>
    <div class="em-bubble">${esc(t)}</div></div>`;
}
/** The email and, for "Email + text" messages, the text beside it. */
export function messageView(state, msg, opts = {}) {
  return `<div class="em-pair">${hasEmail(msg) ? emailCard(state, msg, opts) : ''}${hasText(msg) ? textCard(msg, opts) : ''}</div>`;
}
/** Opens a sent message (Outbox, demo bar) or a preview (A15) in a pop-up. */
export function showMessage(state, msg, opts = {}) {
  const t = TEMPLATES.find((x) => x.id === msg.template);
  return openModal({ title: msg.subject, sub: `${t ? t.name + ' · ' : ''}To ${msg.to} · ${msg.channel}`, body: messageView(state, msg, opts), wide: true,
    actions: [{ label: 'Close', cls: 'btn-primary' }] });
}

// ---------- Sample details from the demo data ----------
/** A sample of message template t with details from the demo data (E1 and A15's Preview). */
export function sampleMessage(s, t) {
  const o = orderById(s, 'TW-10479');
  const shop = s.shops.find((x) => x.id === 'henderson-ww') || {};
  const cust = s.customers.find((c) => c.id === 'jordan') || { first: 'Jordan', email: 'jordan.lee@example.co.nz' };
  const ready = o ? dayShort(orderReadyFrom(s, o)) : SAMPLE_VALUES.ready_from;
  const order = { order_no: 'TW-10479', customer_name: cust.first, shop_name: shop.name, shop_address: shop.address, ready_from: ready, tracking_link: '[tracking link]', estimated_delivery: o ? dayShort(shopArrival(orderReadyFrom(s, o))) : '' };
  const v = Object.assign({}, SAMPLE_VALUES);
  let to = 'Owner, Operations';
  let ref = null;
  const aud = (DESIGN[t.id] || {}).aud;
  if (['order-confirmed', 'order-dispatched', 'delivered-to-shop', 'fitted'].includes(t.id)) {
    Object.assign(v, order, { delivery_line: `We deliver them to ${shop.name}, who will contact you to book a fitting.` });
    to = cust.email; ref = { order: 'TW-10479' };
  } else if (t.id === 'order-delivered') {
    const c83 = s.customers.find((x) => x.id === 'alex-r') || { first: 'Alex', email: 'alex.r@example.co.nz' };
    Object.assign(v, { order_no: 'TW-10483', customer_name: c83.first }); to = c83.email; ref = { order: 'TW-10483' };
  } else if (t.id === 'fitting-job') {
    Object.assign(v, order, { count: '4 tyres', ready_from: order.estimated_delivery || ready }); to = shop.name; ref = { order: 'TW-10479', aud: 'installer' };
  } else if (['claim-received', 'claim-new', 'claim-update'].includes(t.id)) {
    const c = s.claims.find((x) => x.id === 'CL-10311') || s.claims[0];
    const tyre = c && s.tyres.find((x) => x.serial === c.serial);
    const m = tyre && s.catalogue.find((x) => x.id === tyre.modelId);
    Object.assign(v, { customer_name: t.id === 'claim-new' ? 'Sam Taylor' : 'Sam', order_no: c ? c.orderId : v.order_no, claim_no: c ? c.id : v.claim_no, serial: c ? c.serial : v.serial,
      problem: c ? c.reason : v.problem, tyre: m ? `${m.brand} ${m.model} ${m.size} (${c.serial})` : v.tyre });
    to = t.id === 'claim-new' ? 'Owner, Support' : 'sam.taylor@example.co.nz';
  } else if (t.id === 'trade-order-placed') {
    Object.assign(v, { order_no: 'TW-10485', count: '4 tyres', ready_from: ready }); to = 'alex@example.co.nz'; ref = { order: 'TW-10485' };
  } else if (['trade-received', 'trade-approved'].includes(t.id)) to = 'alex@example.co.nz';
  else if (t.id === 'set-aside' || t.id === 'collection-booked') { to = 'Mt Roskill Tyres'; ref = { provider: 'mt-roskill', serials: ['TW-000842', 'TW-000843'] }; }
  else if (aud === 'provider') to = 'Mt Roskill Tyres';
  else if (t.id === 'tyre-not-found') { Object.assign(v, { provider_name: 'Mt Roskill Tyres', serial: 'TW-000842', order_no: 'TW-10479' }); ref = { order: 'TW-10479', serials: ['TW-000842'] }; }
  else if (t.id === 'stock-check-overdue') Object.assign(v, { provider_name: 'Albany Auto Group', due: 'Thu 23 Oct', count: '3 tyres' });
  else if (t.id === 'reinspection-due') Object.assign(v, { provider_name: 'Penrose Tyre Centre', count: '2 tyres', days: String(s.settings.reinspectDays) });
  else if (t.id === 'sign-in-code') to = '021 000 0000';
  const mobile = aud === 'customer' ? (ref && ref.order === 'TW-10483' ? '021 000 0005' : cust.mobile) : aud === 'provider' ? '021 000 0002' : aud === 'installer' ? '021 000 0003' : t.id === 'sign-in-code' ? '021 000 0000' : '';
  return { template: t.id, to, channel: t.channel, subject: fill(t.subject, v), text: fill(t.text, v), vals: v, ref, mobile };
}
