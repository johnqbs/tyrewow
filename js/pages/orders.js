// My orders (C7): the customer's orders (a table on larger screens, one card per order on phones) and the chosen
// order's plain steps, fitting shop, tyres and total. Customers never see providers or where tyres are kept.
// The other account tabs (My details, Addresses, Password) were not designed: they show the saved details or
// "[Content to come]".
import { boot } from '../boot.js';
import { getState, subscribe, write } from '../store.js';
import { orderById, customerSteps, orderTotals } from '../logic/orders.js';
import { ordersFor, signOut } from '../logic/accounts.js';
import { esc, patch } from '../ui/dom.js';
import { url } from '../paths.js';
import { money, dateFull } from '../ui/format.js';
import { icon } from '../ui/icons.js';
import { accountNav, signInPrompt, statusBadge, itemsText, tyreNames, deliveryOf, TICK } from '../ui/account.js';
import { addressLine } from '../data/places.js';

boot();
const root = document.getElementById('page-root');
const q = new URLSearchParams(location.search);
const tab = ['details', 'addresses', 'password'].includes(q.get('tab')) ? q.get('tab') : 'orders';

function detail(s, o) {
  const d = deliveryOf(s, o);
  const tot = orderTotals(s, o);
  return `<section class="card pad mo-detail" aria-labelledby="h-order">
    <div class="mo-dh">
      <div><div class="lbl">Order</div><h2 class="d" id="h-order">${esc(o.id)}</h2>
        <div class="mo-placed">Placed ${esc(dateFull(o.placedAt))} · ${d.shop ? 'Fitted at ' + esc(d.shop.name) : 'Delivered to your address'}</div></div>
      <div class="mo-acts">
        <a class="btn btn-ghost btn-sm" href="${url('site/account/invoice.html?id=' + encodeURIComponent(o.id))}">${icon('download', 16)}Tax invoice</a>
        <a class="btn btn-ghost btn-sm" href="${url('site/account/report.html?order=' + encodeURIComponent(o.id))}">${icon('warn', 16)}Report a problem</a>
      </div>
    </div>
    <div class="mo-dcols">
      <div class="tl mo-tl">${customerSteps(s, o).map((x) => `<div class="it${x.done ? ' done' : x.now ? ' now' : ''}"><span class="dt">${x.done ? TICK(13, '#FFFFFF') : ''}</span>
        <div class="it-t">${esc(x.label)}</div><div class="it-s">${esc(x.sub)}</div></div>`).join('')}</div>
      <div class="mo-facts">
        <div class="fact"><span class="lbl">${esc(d.label)}</span><strong>${esc(d.name)}</strong><span class="muted">${esc(d.address)}</span></div>
        <div class="fact"><span class="lbl">Tyres</span>${tyreNames(s, o).map((n) => `<span>${esc(n)}</span>`).join('')}</div>
        <div class="fact"><span class="lbl">Total paid</span><strong>${money(tot.total)} incl. GST</strong></div>
      </div>
    </div>
  </section>`;
}

function ordersTab(s, me) {
  const list = ordersFor(s, me.id);
  if (!list.length) return `<h1 class="d acc-h1">My orders</h1><p class="acc-sub">Welcome back, ${esc(me.first)}.</p>
    <div class="card pad acc-prompt"><p>You have no orders yet. Search by tyre size or brand to find tyres.</p><a class="btn btn-primary" href="${url('site/index.html#shop')}">Shop tyres</a></div>`;
  const sel = orderById(s, q.get('id')) && list.find((o) => o.id === q.get('id')) ? q.get('id') : list[0].id;
  const href = (id) => url('site/account/orders.html?id=' + encodeURIComponent(id));
  return `<h1 class="d acc-h1">My orders</h1><p class="acc-sub">Welcome back, ${esc(me.first)}.</p>
    <div class="card mo-table hscroll"><table class="t">
      <caption class="sr">Your orders. Choose an order number to see its details.</caption>
      <thead><tr><th scope="col">Order</th><th scope="col">Date</th><th scope="col">Items</th><th scope="col">Fitting shop</th><th scope="col">Status</th><th scope="col" class="r">Total</th></tr></thead>
      <tbody>${list.map((o) => { const d = deliveryOf(s, o); return `<tr${o.id === sel ? ' class="sel"' : ''}>
        <td><a href="${href(o.id)}"${o.id === sel ? ' aria-current="true"' : ''}>${esc(o.id)}</a></td><td>${esc(dateFull(o.placedAt))}</td><td>${esc(itemsText(s, o))}</td>
        <td>${esc(d.shop ? d.shop.name : 'To your address')}</td><td>${statusBadge(o)}</td><td class="r">${money(orderTotals(s, o).total)}</td></tr>`; }).join('')}</tbody>
    </table></div>
    <ul class="mo-cards" aria-label="Your orders">${list.map((o) => { const d = deliveryOf(s, o); return `<li class="card mo-card${o.id === sel ? ' sel' : ''}">
      <div class="mo-ch"><a href="${href(o.id)}" class="mo-cid"${o.id === sel ? ' aria-current="true"' : ''}>${esc(o.id)}</a>${statusBadge(o)}</div>
      <div class="mo-cl">${esc(dateFull(o.placedAt))} · ${esc(itemsText(s, o))}</div>
      <div class="mo-cl">${esc(d.shop ? d.shop.name : 'To your address')}</div>
      <div class="mo-ct">${money(orderTotals(s, o).total)}</div></li>`; }).join('')}</ul>
    ${detail(s, orderById(s, sel))}`;
}

function otherTab(s, me) {
  if (tab === 'details') return `<h1 class="d acc-h1">My details</h1><div class="card pad mo-other">
    <div class="fact"><span class="lbl">Name</span><strong>${esc(me.first + ' ' + me.last)}</strong></div>
    <div class="fact"><span class="lbl">Email</span><strong>${esc(me.email)}</strong></div>
    <div class="fact"><span class="lbl">Mobile</span><strong>${esc(me.mobile || '–')}</strong></div>
    <p class="muted" style="margin:0">[Content to come]</p></div>`;
  if (tab === 'addresses') return `<h1 class="d acc-h1">Addresses</h1><div class="card pad mo-other">
    ${me.addresses.length ? me.addresses.map((a) => `<div class="fact"><span class="lbl">Delivery address</span><strong>${esc(addressLine(a))}</strong></div>`).join('') : '<p class="muted" style="margin:0">No saved addresses.</p>'}
    <p class="muted" style="margin:0">[Content to come]</p></div>`;
  return `<h1 class="d acc-h1">Password</h1><div class="card pad mo-other"><p class="muted" style="margin:0">[Content to come]</p></div>`;
}

function render() {
  const s = getState();
  const me = s.customers.find((c) => c.id === s.persons.site);
  if (!me) { patch(root, signInPrompt('My orders', 'orders')); return; }
  patch(root, `<div class="acc-cols">${accountNav(tab)}<div class="acc-main">${tab === 'orders' ? ordersTab(s, me) : otherTab(s, me)}</div></div>`);
}

root.addEventListener('click', (e) => {
  if (!e.target.closest('[data-action="signout"]')) return;
  write((s) => { const c = s.customers.find((x) => x.id === s.persons.site); signOut(s); return { audit: { portal: 'site', who: c ? `${c.first} ${c.last}` : 'Guest', where: 'My orders', what: 'Signed out' } }; });
  location.href = url('site/index.html');
});

render();
subscribe(render);
