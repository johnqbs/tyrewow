// T5 Orders and invoices: this month's spend, tyres and saving against retail, every trade order with its status
// (Preparing with Ready from, Dispatched, Delivered; never provider details), a tax invoice per order, CSV export
// and "Reorder". On phones each order is a card. "?id=" highlights an order.
import { boot } from '../boot.js';
import { getState, subscribe, write, now, actor } from '../store.js';
import * as T from '../logic/trade.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { money, plural, dateFull, dayShort } from '../ui/format.js';
import { downloadText } from '../ui/download.js';
import { toast } from '../ui/toast.js';

boot();
const root = document.getElementById('page-root');
const sel = new URLSearchParams(location.search).get('id');
let filter = session.get('t5-filter', 'all');
const audit = (what) => ({ portal: 'trade', who: actor('trade'), where: 'Orders and invoices', what });
const tile = (ico, label, value, sub) => `<div class="card pad t3-tile"><span class="ti">${icon(ico, 20)}</span><div><div class="lbl">${esc(label)}</div><div class="d tv">${esc(value)}</div><div class="ts">${esc(sub)}</div></div></div>`;

function render() {
  const s = getState();
  const a = T.accountById(s, s.persons.trade);
  if (!a || !a.roles.includes('Buyer')) {
    patch(root, `<h1 class="d tr-h1">Orders and invoices</h1><div class="note mt18">${icon('info', 18)}<span>${a ? `${esc(a.name)} does not buy from Tyrewow, so there are no orders to show.` : 'No trade account is signed in.'} Choose a buyer account in the demo bar, such as Mt Roskill Tyres.</span></div>`);
    return;
  }
  const m = T.monthSummary(s, a.id, now());
  const list = T.filterOrders(s, a.id, filter);
  const all = T.tradeOrders(s, a.id);
  const rows = list.map((o) => {
    const st = T.tradeStatus(s, o);
    const mo = T.orderMoney(s, o);
    return `<tr class="${o.id === sel ? 'sel' : ''}"${o.id === sel ? ' id="sel"' : ''}>
      <td data-l="Order"><strong>${esc(o.id)}</strong>${o.reference ? `<div class="mini">Ref ${esc(o.reference)}</div>` : ''}</td>
      <td data-l="Date" class="nw">${esc(dateFull(o.placedAt))}</td>
      <td data-l="Items" class="nw">${esc(plural(T.orderCount(o), 'tyre'))}</td>
      <td data-l="Delivered to">${esc(T.deliveredTo(s, o))}</td>
      <td data-l="Status"><span class="badge ${st.cls}">${st.check ? icon('check', 14) : ''}${esc(st.label)}</span>${st.key === 'preparing' && st.ready ? `<div class="mini">Ready from ${esc(dayShort(st.ready))}</div>` : ''}</td>
      <td data-l="Total" class="r">${money(mo.total)}</td>
      <td class="r"><a class="btn btn-ghost btn-sm" href="${url(`trade/order-placed.html?id=${encodeURIComponent(o.id)}&invoice=1`)}" aria-label="Tax invoice for ${esc(o.id)}">${icon('download', 15)}Invoice</a></td></tr>`;
  }).join('');
  patch(root, `<h1 class="d tr-h1">Orders and invoices</h1>
    <div class="tr-lead">Everything you have bought, with tax invoices ready to download.</div>
    <div class="t3-tiles" style="margin-top:22px">${tile('dollar', 'Spent this month', money(m.spent), 'Incl. GST')}${tile('box', 'Tyres bought', m.tyres, 'This month')}${tile('tag', 'Saved vs retail', money(m.saved), 'Excl. GST')}</div>
    <section class="card t5 mt18" style="overflow:hidden;margin-top:22px" aria-label="Your orders">
      <div class="t5-bar"><div class="chips" role="group" aria-label="Show">${T.ORDER_FILTERS.map(([k, l]) => `<button type="button" class="chip${filter === k ? ' on' : ''}" data-action="filter" data-arg="${k}" aria-pressed="${filter === k}">${esc(l)}</button>`).join('')}</div>
        <div class="acts"><button type="button" class="btn btn-ghost btn-sm" data-action="csv"${all.length ? '' : ' aria-disabled="true"'}>${icon('download', 15)}Export CSV</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="reorder"${T.lastOrderModels(s, a.id) ? '' : ' aria-disabled="true"'}>${icon('refresh', 15)}Reorder</button></div></div>
      <div class="hscroll"><table class="t"><thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Delivered to</th><th>Status</th><th class="r">Total</th><th class="r">Tax invoice</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="7" class="muted">${filter === 'all' ? `No orders yet. <a href="${url('trade/shop.html')}">Shop trade prices</a>.` : 'No orders match this filter.'}</td></tr>`}</tbody></table></div>
    </section>`);
}

delegate(root, {
  filter: (k) => { filter = k; session.set('t5-filter', k); render(); },
  csv: () => {
    const s = getState();
    const a = T.accountById(s, s.persons.trade);
    downloadText('tyrewow-trade-orders.csv', T.ordersCsv(s, a.id, T.filterOrders(s, a.id, filter)));
    toast('Orders exported as a CSV file.');
  },
  reorder: () => {
    const r = write((st) => { const x = T.reorderLast(st, T.accountById(st, st.persons.trade), now()); return { result: x, audit: x.ok ? audit(`Reorder last order ${x.order.id}: ${x.added} tyres held`) : null }; });
    if (!r.ok) { toast(r.reason === 'none' ? 'There is no earlier order to repeat yet.' : `None of the tyres from ${r.order.id} are available now.`); return; }
    session.set('t8-flash', T.reorderMessage(r));
    location.href = url('trade/shop.html');
  }
});

render();
subscribe(render);
if (sel) setTimeout(() => { const el = document.getElementById('sel'); if (el) el.scrollIntoView({ block: 'center' }); }, 60);
