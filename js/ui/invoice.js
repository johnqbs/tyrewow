// A printable tax invoice for an order, shared by My orders (C7) and, from milestone 7, the trade portal (T5, T9).
// No board draws it: it follows NZ tax invoice content (supplier, GST number, date, items, GST) and keeps the
// business details (A15) as placeholders until the client confirms them.
import { esc } from './dom.js';
import { asset } from '../paths.js';
import { money, dateFull } from './format.js';
import { orderTotals } from '../logic/orders.js';
import { madeYear } from './tyre-art.js';
import { business } from '../logic/settings.js';

export function invoiceMarkup(state, order, billedTo, { reference = order.reference } = {}) {
  const tot = orderTotals(state, order);
  const biz = business(state); // A15 Business details
  const rows = order.lines.map((l) => {
    const t = state.tyres.find((x) => x.serial === l.serial);
    const m = state.catalogue.find((x) => x.id === t.modelId);
    return `<tr><td>${esc(m.brand)} ${esc(m.model)}, ${esc(m.size)} ${esc(m.rating)}<div class="mini">${m.isNew ? 'New tyre' : 'Used tyre'} · Tyre ${esc(t.serial.replace(/^TW-0*/, ''))}</div></td>
      <td>${t.tread == null ? 'New' : t.tread.toFixed(1) + ' mm'}</td><td>${esc(madeYear(t.year))}</td><td class="r">${money(l.price)}</td></tr>`;
  }).join('');
  const paid = order.payment.method === 'card' ? `Paid by card${order.payment.last4 ? ' ending ' + esc(order.payment.last4) : ''}` : order.payment.method === 'afterpay' ? 'Paid with Afterpay' : 'On account';
  return `<article class="card inv" aria-labelledby="inv-h">
    <header class="inv-top">
      <div><img src="${asset('logo-tyrewow.png')}" alt="Tyrewow, certified used tyres" width="157" height="52" style="height:52px;width:auto"><div class="inv-from">${esc(biz.tradingName)} · ${esc(biz.address)}<br>GST number ${esc(biz.gstNumber)}</div></div>
      <div class="inv-meta"><h1 class="d" id="inv-h">Tax invoice</h1><div>Invoice <strong>${esc(order.id)}</strong></div><div>Date ${esc(dateFull(order.placedAt))}</div>${reference ? `<div>Your reference <strong>${esc(reference)}</strong></div>` : ''}</div>
    </header>
    <div class="inv-to"><div class="lbl">Billed to</div>${billedTo.map((x) => `<div>${esc(x)}</div>`).join('')}</div>
    <div class="hscroll"><table class="t inv-t"><thead><tr><th scope="col">Tyre</th><th scope="col">Tread depth</th><th scope="col">Made</th><th scope="col" class="r">Price (excl. GST)</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="inv-sum">
      <div class="sumrow"><span>Tyres (excl. GST)</span><span>${money(tot.net)}</span></div>
      <div class="sumrow"><span>GST (${Math.round(state.settings.gstRate * 100)}%)</span><span>${money(tot.gst)}</span></div>
      <div class="sumrow inv-total"><span>Total incl. GST</span><span>${money(tot.total)}</span></div>
      <div class="mini">${paid} on ${esc(dateFull(order.placedAt))}.</div>
    </div>
  </article>`;
}
