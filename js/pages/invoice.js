// Tax invoice for a customer's order (from "Tax invoice" on C7), ready to print or save as PDF.
import { boot } from '../boot.js';
import { getState } from '../store.js';
import { orderById } from '../logic/orders.js';
import { ordersFor } from '../logic/accounts.js';
import { patch } from '../ui/dom.js';
import { url } from '../paths.js';
import { icon } from '../ui/icons.js';
import { signInPrompt, deliveryOf } from '../ui/account.js';
import { invoiceMarkup } from '../ui/invoice.js';

boot();
const root = document.getElementById('page-root');
const id = new URLSearchParams(location.search).get('id');
const s = getState();
const me = s.customers.find((c) => c.id === s.persons.site);
const o = id && orderById(s, id);
if (!me) patch(root, signInPrompt('Tax invoice', 'orders'));
else if (!o || !ordersFor(s, me.id).includes(o)) patch(root, `<h1 class="d acc-h1">Tax invoice</h1><div class="card pad acc-prompt"><p>We could not find this order in your account.</p><a class="btn btn-primary" href="${url('site/account/orders.html')}">My orders</a></div>`);
else {
  const c = o.contact || me;
  const d = deliveryOf(s, o);
  patch(root, `<div class="inv-bar"><a class="back-link" href="${url('site/account/orders.html?id=' + encodeURIComponent(o.id))}">${icon('back', 16)}Back to my orders</a>
    <button type="button" class="btn btn-primary btn-sm" id="print">${icon('print', 16)}Print or save as PDF</button></div>
    ${invoiceMarkup(s, o, [`${c.first} ${c.last}`, c.email, d.shop ? `Fitted at ${d.name}` : d.address])}`);
  document.getElementById('print').addEventListener('click', () => window.print());
}
