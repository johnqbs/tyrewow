// T9 Trade order placed: the order number and reference, the tyres at trade prices, what happens next, and the
// tax invoice ("&invoice=1" shows it, ready to print or save as PDF; opening it clears "Needs invoice" on T5).
import { boot } from '../boot.js';
import { getState, subscribe, write, now, actor } from '../store.js';
import * as T from '../logic/trade.js';
import { startOfDay } from '../logic/time.js';
import { esc, patch } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { money, plural, dateShort, dayMed } from '../ui/format.js';
import { stockImage } from '../ui/tyre-art.js';
import { invoiceMarkup } from '../ui/invoice.js';
import { shopArrival } from '../logic/orders.js';

const params = new URLSearchParams(location.search);
const id = params.get('id');
const showInvoice = params.get('invoice') === '1';
if (showInvoice) document.body.dataset.screen = 'T9 invoice';
boot();
const root = document.getElementById('page-root');

function mine(s) {
  const a = T.accountById(s, s.persons.trade);
  const o = id && s.orders.find((x) => x.id === id && x.kind === 'trade');
  return { a, o: o && a && o.tradeId === a.id ? o : null };
}

function billedTo(s, a) {
  return [a.legal || a.name, a.address || '', a.nzbn ? `NZBN ${a.nzbn}` : '', a.contact && a.contact.email ? a.contact.email : ''].filter(Boolean);
}

if (showInvoice) {
  const s = getState();
  const { a, o } = mine(s);
  if (o && !o.invoiceAt) write((st) => { T.markInvoiced(st, o.id, now()); return { audit: { portal: 'trade', who: actor('trade'), where: 'Tax invoice', what: `Downloaded the tax invoice for ${o.id}` } }; });
  if (!o) patch(root, notFound());
  else {
    patch(root, `<div class="inv-wrap"><div class="inv-bar"><a class="back-link" href="${url('trade/orders.html?id=' + encodeURIComponent(o.id))}">${icon('back', 16)}Back to Orders and invoices</a>
      <button type="button" class="btn btn-primary btn-sm" id="print">${icon('print', 16)}Print or save as PDF</button></div>
      ${invoiceMarkup(getState(), o, billedTo(s, a))}</div>`);
    document.getElementById('print').addEventListener('click', () => window.print());
  }
} else {
  render();
  subscribe(render);
}

function notFound() {
  return `<h1 class="d tr-h1">Trade order</h1><div class="card pad mt18" style="max-width:620px"><p style="margin:0 0 14px">We could not find this order in your trade account. Check you are signed in as the account that placed it.</p>
    <a class="btn btn-primary" href="${url('trade/orders.html')}">Orders and invoices</a></div>`;
}

function steps(s, a, o) {
  const st = T.tradeStatus(s, o);
  const ready = T.tradeStatus(s, o).ready || null;
  const readyDay = ready || (o.readyFrom ? o.readyFrom : null);
  const placed = startOfDay(o.placedAt) === startOfDay(now()) ? `Today, ${dateShort(o.placedAt)}.` : `${dayMed(o.placedAt)}.`;
  const to = o.delivery && o.delivery.other ? o.delivery.address : a.name;
  const k = st.key;
  return [
    { label: 'Order placed and paid', sub: placed, done: true },
    { label: 'We pick and pack your tyres', sub: readyDay ? `Ready from ${dayMed(readyDay)}. Each tyre is checked against its record.` : 'Each tyre is checked against its record.', done: k === 'dispatched' || k === 'delivered', now: k === 'preparing' },
    { label: `Dispatched to ${to}`, sub: readyDay ? `Delivered ${dayMed(shopArrival(readyDay))}. We will email you.` : 'We will email you.', done: k === 'delivered', now: k === 'dispatched' },
    { label: 'Delivered', sub: 'Shown as Delivered in Orders and invoices.', done: k === 'delivered' }
  ];
}

function render() {
  const s = getState();
  const { a, o } = mine(s);
  if (!o) { patch(root, notFound()); return; }
  const m = T.orderMoney(s, o);
  const lines = o.lines.filter((l) => !l.refunded);
  const email = (o.contact && o.contact.email) || (a.contact && a.contact.email) || '';
  const other = o.delivery && o.delivery.other;
  patch(root, `<div class="t9-head"><span class="ok">${icon('check', 38)}</span>
      <h1 class="d">Trade order placed</h1>
      <p>Order <strong>${esc(o.id)}</strong>${o.reference ? ` · your reference <strong>${esc(o.reference)}</strong>` : ''}. The tax invoice has been emailed to ${esc(email)}.</p></div>
    <div class="t9-acts"><a class="btn btn-primary" href="${url(`trade/order-placed.html?id=${encodeURIComponent(o.id)}&invoice=1`)}">${icon('download', 18)}Download tax invoice</a>
      <a class="btn btn-ghost" href="${url('trade/orders.html?id=' + encodeURIComponent(o.id))}">${icon('truck', 18)}Track this order</a>
      <a class="btn btn-ghost" href="${url('trade/shop.html')}">${icon('back', 18)}Back to Trade shop</a></div>
    <div class="t9"><section class="card pad l" aria-labelledby="h-yt"><h2 class="d" id="h-yt">Your tyres (${lines.length})</h2>
        ${lines.map((l) => { const t = s.tyres.find((x) => x.serial === l.serial); const md = T.modelById(s, t.modelId);
          return `<div class="yline"><div class="timg s48">${stockImage(34)}</div><div class="i"><div class="nm">${esc(md.brand)} ${esc(md.model)}</div>
            <div class="s">${esc(T.sizeOf(md))} · tread ${t.tread == null ? 'new' : Number(t.tread).toFixed(1) + ' mm'} · Made ${esc(t.year)}</div></div>
            <div class="p">${money(l.price)} <span class="gst">+ GST</span></div></div>`; }).join('')}
        <div class="sums"><div class="r"><span class="muted">Tyres (excl. GST)</span><span>${money(m.net)}</span></div>
          <div class="r"><span class="muted">GST (${Math.round(s.settings.gstRate * 100)}%)</span><span>${money(m.gst)}</span></div>
          <div class="r"><span class="muted">${other ? 'Delivery' : 'Delivery to your shop'}</span><span>[TBC]</span></div></div>
        <div class="paid"><span><strong>Paid by card</strong> <span class="muted" style="font-size:13px">incl. GST</span></span><span class="d">${money(m.total)}</span></div></section>
      <div class="r"><section class="card pad" aria-labelledby="h-next"><h2 class="d" id="h-next">What happens next</h2>
          <div class="tl" style="margin-top:18px">${steps(s, a, o).map((x) => `<div class="it${x.done ? ' done' : x.now ? ' now' : ''}"><span class="dt">${x.done ? icon('check', 13, 'style="color:#FFFFFF"') : ''}</span>
            <div class="it-t">${esc(x.label)}</div><div class="it-s">${esc(x.sub)}</div></div>`).join('')}</div></section>
        <div class="tip">${icon('info', 18)}<span>Fitting for your own customers? Tyres you buy are yours to fit. Jobs for Tyrewow customers appear in Fitting jobs (screen T7).</span></div></div></div>`);
}
