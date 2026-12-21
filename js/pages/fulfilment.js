// A5 Orders and fulfilment: exception banners, the order list with filter chips and supply notes, and the order detail
// (Ready from, the stored specification check, each tyre's source and status, the collection run, packing and dispatch).
// Phones show the list, or the chosen order with a Back link (BRIEF.md "Responsive rules: Admin").
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { orderById, orderReadyFrom, orderTotals } from '../logic/orders.js';
import { useReplacement, refundLine } from '../logic/providers.js';
import {
  ORDER_FILTERS, filterCounts, ordersIn, orderBadge, ageText, orderWho, orderContact, deliveryText, supplyNote, supplySummary,
  lineInfo, packCheck, orderRuns, nextRunDays, changeCollectionDay, markPacked, markDispatched, markDelivered, sendByOptions,
  staffSteps, orderMessages, exceptionInfo, modelName, mm
} from '../logic/ops.js';
import { message } from '../data/templates.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { url } from '../paths.js';
import { icon } from '../ui/icons.js';
import { money, dateFull, dateShort, dayShort, dayMed, time, plural } from '../ui/format.js';
import { openModal } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { printSheet } from '../ui/print.js';
import { addressLine } from '../data/places.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
const q = new URLSearchParams(location.search);
let filter = ORDER_FILTERS.some(([k]) => k === q.get('f')) ? q.get('f') : 'all';
let selId = q.get('id');
let showAll = false;
const TICK = (c = '#FFFFFF') => `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>`;

function setUrl() {
  const u = new URL(location.href);
  u.searchParams.set('f', filter);
  if (selId) u.searchParams.set('id', selId); else u.searchParams.delete('id');
  history.replaceState(null, '', u);
}

// ---------- Exception banners ----------
function banner(s, o) {
  const x = exceptionInfo(s, o);
  const who = orderWho(s, o);
  const what = `<strong>${esc(x.tyre.serial)}</strong> ${esc(modelName(x.model))}, ${esc(`${x.model.width}/${x.model.profile}R${x.model.rim}`)}, ${esc(mm(x.tyre.tread))}, ${money(x.line.price)}`;
  const cause = o.exception.type === 'not-found'
    ? `${esc(x.provider ? x.provider.name : 'The provider')} pressed "Cannot find it" for ${what}.`
    : `The driver rejected ${what} at pickup from ${esc(x.provider ? x.provider.name : 'the provider')}: ${esc(o.exception.reason)}.`;
  const rep = x.replacement
    ? ` Next best match: <strong>${esc(x.replacement.serial)}</strong> ${esc(modelName(x.repModel))}, ${esc(mm(x.replacement.tread))}, Made ${esc(x.replacement.year)}, ${x.replacement.location === 'base' ? 'at the base' : 'at ' + esc((s.providers.find((p) => p.id === x.replacement.providerId) || {}).name)}, same price.`
    : ' No other tyre matches it now, so refund this tyre.';
  return `<div class="exc" role="alert"><span class="ico">${icon('warn', 20)}</span><div style="flex:1;min-width:0">
    <div class="et">Needs action: ${esc(o.id)} · ${esc(who)} <span class="badge b-red">${o.exception.type === 'not-found' ? 'Not found' : 'Not as listed'}</span></div>
    <div class="ex">${cause}${rep} The customer chooses; this counts against the provider's reliability record.</div>
    <div class="ea">${x.replacement ? `<button type="button" class="btn btn-primary btn-sm" data-action="replace" data-arg="${esc(o.id)}">${icon('swap', 16)}Offer replacement ${esc(x.replacement.serial)}</button>` : ''}
      <button type="button" class="btn btn-ghost btn-sm" data-action="refund" data-arg="${esc(o.id)}">Refund this tyre (${money(x.refund)})</button>
      <button type="button" class="btn btn-ghost btn-sm" data-action="message" data-arg="${esc(o.id)}">${icon('mail', 16)}Message customer</button>
      ${selId !== o.id ? `<a class="btn btn-ghost btn-sm" href="${url('admin/orders.html?id=' + o.id + '&f=' + filter)}" data-action="open" data-arg="${esc(o.id)}">Open order</a>` : ''}</div>
  </div></div>`;
}

// ---------- List ----------
function list(s) {
  const counts = filterCounts(s);
  const rows = ordersIn(s, filter);
  const shown = showAll ? rows : rows.slice(0, 12);
  return `<section class="card a5-list" aria-label="Orders">
    <div class="a5-chips" role="group" aria-label="Show orders">${ORDER_FILTERS.map(([k, label]) => `<button type="button" class="chip${k === filter ? ' on' : ''}" aria-pressed="${k === filter}" data-action="filter" data-arg="${k}">${esc(label)} <span class="c">${counts[k]}</span></button>`).join('')}</div>
    ${shown.length ? shown.map((o) => {
      const [label, cls] = orderBadge(o);
      const note = supplyNote(s, o);
      return `<a class="a5-row" href="${url('admin/orders.html?id=' + o.id + '&f=' + filter)}" data-action="open" data-arg="${esc(o.id)}"${o.id === selId ? ' aria-current="true"' : ''}>
        <div class="r1"><strong>${esc(o.id)}</strong><span class="badge ${cls}">${esc(label)}</span></div>
        <div class="r2"><span>${esc(orderWho(s, o))} · ${plural(o.lines.filter((l) => !l.refunded).length, 'tyre')}<br>${esc(deliveryText(s, o))}</span><span class="nw">${esc(ageText(o.placedAt, now()))}</span></div>
        ${note ? `<div class="r3${o.exception ? ' red' : ''}">${esc(note)}</div>` : ''}</a>`;
    }).join('') : '<div class="a5-empty">No orders here right now.</div>'}
    ${rows.length > shown.length ? `<div class="a5-more"><button type="button" class="btn btn-ghost btn-sm" data-action="more">Show all ${rows.length}</button></div>` : ''}
  </section>`;
}

// ---------- Detail ----------
function payText(o) {
  if (o.kind === 'trade') return 'On account · invoiced';
  return (o.payment.method === 'afterpay' ? 'Paid by Afterpay' : 'Paid by card');
}
function detail(s, o) {
  const tot = orderTotals(s, o);
  const [label, cls] = orderBadge(o);
  const c = orderContact(s, o);
  const shop = o.delivery.shopId ? s.shops.find((x) => x.id === o.delivery.shopId) : null;
  const ready = orderReadyFrom(s, o);
  const infos = o.lines.map((l) => lineInfo(s, o, l));
  const anyProv = infos.some((x) => !x.fromBase && !x.line.refunded);
  const pc = packCheck(s, o);
  const picks = session.get('a5-picks-' + o.id, {});
  const runs = orderRuns(s, o);
  const addr = o.delivery.type === 'address' ? (o.delivery.address ? addressLine(o.delivery.address) : ((s.customers.find((x) => x.id === o.customerId) || {}).addresses || []).map(addressLine)[0] || '[address]') : '';
  const sendOpts = sendByOptions(s, o);
  const sendBy = session.get('a5-send-' + o.id, sendOpts[0][0]);
  const ref = session.get('a5-ref-' + o.id, runs.length ? runs[0].run.id : '');

  const tyreRows = infos.map((x) => {
    const pickable = ['sold', 'collected'].includes(x.tyre.status) && !x.line.refunded;
    const checked = pickable && picks[x.tyre.serial] || ['packed', 'dispatched', 'delivered', 'fitted'].includes(x.tyre.status);
    const src = x.fromBase
      ? `<div class="src"><span class="h">${icon('home', 16)}</span>Base</div><div class="ssub">${esc(x.tyre.bay || '')}</div>`
      : `<div class="src"><span class="p">${icon('pin', 16)}</span>${esc(x.provider ? x.provider.name : '')}</div><div class="ssub">${esc(x.tyre.bay || '')} · consignment</div>`;
    return `<tr><td><input type="checkbox" aria-label="Picked ${esc(x.tyre.serial)}" data-pick="${esc(x.tyre.serial)}"${checked ? ' checked' : ''}${pickable ? '' : ' disabled'}></td>
      <td><div class="tn${x.line.refunded ? ' refl' : ''}">${esc(x.name)}</div><div class="ts">${esc(x.tyre.serial)} · ${esc(mm(x.tyre.tread))} · Made ${esc(x.tyre.year)} · ${money(x.line.price)}${x.line.replaced ? ` · replaces ${esc(x.line.replaced)}` : ''}</div></td>
      <td>${src}</td>
      <td><span class="badge ${x.status.cls}">${esc(x.status.label)}</span>${x.status.sub ? `<div class="mini" style="margin-top:4px">${esc(x.status.sub)}</div>` : ''}</td></tr>`;
  }).join('');

  const runBox = runs.map((g) => {
    const aside = g.tyres.filter((t) => t.status === 'set-aside');
    const waiting = g.tyres.filter((t) => t.status === 'awaiting-provider');
    const coll = g.tyres.filter((t) => ['collected', 'packed', 'dispatched', 'delivered', 'fitted'].includes(t.status));
    const state = coll.length === g.tyres.length ? `collected ${dateShort(coll[0].collectedAt || g.run.day)}`
      : aside.length === g.tyres.length ? `set aside ${dateShort(aside[0].setAsideAt)} ${time(aside[0].setAsideAt)}`
      : waiting.length ? `${waiting.length} not set aside yet (due ${time(waiting[0].setAsideBy)} ${dayShort(waiting[0].setAsideBy)})` : '';
    return `<div class="runbox"><span class="ico">${icon('truck', 20)}</span><div class="rb">
      <div class="rt">Collection: ${esc(dayMed(g.run.day))} run (${esc(g.run.id)})</div>
      <div class="rx">${esc(g.provider.name)}, ${plural(g.tyres.length, 'tyre')}, ${esc(state)}. The driver scans each serial tag and checks the tyre against its photos; a wrong tyre cannot be marked collected. Collection creates the provider's payout lines ($[payout] each).</div></div>
      <a class="btn btn-ghost btn-sm" href="${url('driver/index.html?screen=collections')}">Open run</a></div>`;
  }).join('');

  let main;
  if (o.status === 'Packed') main = `<button type="button" class="btn btn-primary" data-action="dispatch" data-arg="${esc(o.id)}">${icon('truck', 18)}Mark dispatched</button>`;
  else if (o.status === 'Dispatched') main = `<button type="button" class="btn btn-primary" data-action="delivered" data-arg="${esc(o.id)}">${icon('check', 18)}${shop && o.kind === 'retail' ? 'Mark delivered to shop' : 'Mark delivered'}</button>${shop && o.kind === 'retail' ? '<span class="mini" style="align-self:center">The shop can also mark it received in its portal (T7).</span>' : ''}`;
  else if (['Delivered to shop'].includes(o.status)) main = `<span class="mini">At the shop. The shop books and marks the fitting in its portal (T7).</span>`;
  else if (['Fitted', 'Delivered', 'Refunded', 'Cancelled'].includes(o.status)) main = '';
  else main = pc.ok ? `<button type="button" class="btn btn-primary" data-action="pack" data-arg="${esc(o.id)}">${icon('box', 18)}Mark packed</button>`
    : `<span class="btn btn-dis" aria-disabled="true">${icon('box', 18)}${o.exception ? 'Mark packed: resolve the exception first' : `Mark packed: waiting for ${plural(pc.waiting, 'tyre')}`}</span>`;
  const canMove = runs.some((g) => g.tyres.some((t) => ['awaiting-provider', 'set-aside'].includes(t.status)));
  const beforeDispatch = ['Paid', 'Awaiting provider', 'Set aside', 'Collected', 'Packed', 'Needs action'].includes(o.status);

  return `<section class="card pad a5-d" aria-labelledby="h-order">
    <a class="back-link a5-back" href="${url('admin/orders.html?f=' + filter)}" data-action="back">${icon('back', 16)}All orders</a>
    <div class="a5-dh"><div><h2 class="d" id="h-order">${esc(o.id)}</h2>
      <div class="meta">Placed ${esc(dateFull(o.placedAt))}, ${esc(time(o.placedAt))} · ${esc(payText(o))} · ${money(tot.total)} incl. GST${o.kind === 'retail' ? ' · confirmed by the payment provider' : ''}</div></div>
      <div class="a5-badges"><span class="badge ${cls}">${esc(label)}</span><span class="badge b-grey">${o.kind === 'trade' ? 'Trade account' : 'Retail customer'}</span></div></div>
    <div class="a5-facts">
      <div class="fact"><span class="lbl">${o.kind === 'trade' ? 'Trade account' : 'Customer'}</span><span class="fv">${esc(o.kind === 'trade' ? orderWho(s, o) : c.name || 'Guest')}</span><span class="fs">${esc([c.phone, c.email].filter(Boolean).join(' · '))}</span></div>
      <div class="fact"><span class="lbl">${shop ? (o.kind === 'trade' ? 'Deliver to' : 'Fitted at (partner shop)') : 'Deliver to (courier)'}</span><span class="fv">${esc(shop ? shop.name : 'Customer address')}</span><span class="fs">${esc(shop ? shop.address : addr)}</span></div>
      <div class="fact"><span class="lbl">Ready from (shown to customer)</span><span class="fv">${esc(dayMed(ready))}</span><span class="fs">${anyProv ? 'Slowest tyre: at a provider site, plus 1 working day to collect' : 'All tyres at the base: the next working day'}</span></div>
    </div>
    ${o.specConfirmedAt ? `<div class="specok">${icon('check', 16)}<span>Customer confirmed these tyres meet their vehicle's specifications, ${esc(dateShort(o.specConfirmedAt))} ${esc(time(o.specConfirmedAt))}. Stored with the tyre serials.</span></div>` : ''}
    <div><h3 class="d" style="font-size:24px">Tyres in this order</h3><div class="sec-sub">${esc(supplySummary(s, o))}</div></div>
    <div class="a5-tyres hscroll"><table class="t"><thead><tr><th style="width:56px">Pick</th><th>Tyre</th><th>Supplied from</th><th>Status</th></tr></thead><tbody>${tyreRows}</tbody></table></div>
    ${runBox}
    ${beforeDispatch ? `<div class="a5-send">
      <div class="fld"><label for="sendby">Send by</label><select class="in" id="sendby">${sendOpts.map(([v, l]) => `<option value="${v}"${v === sendBy ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      <div class="fld"><label for="sendref">Tracking or run reference</label><input class="in" id="sendref" value="${esc(ref)}" placeholder="${sendBy === 'courier' ? 'Courier tracking number' : 'Run reference'}"></div></div>
    <div class="a5-acts"><button type="button" class="btn btn-ghost btn-sm" data-action="pick-list" data-arg="${esc(o.id)}">${icon('print', 16)}Print pick list (base tyres)</button>
      ${canMove ? `<button type="button" class="btn btn-ghost btn-sm" data-action="move" data-arg="${esc(o.id)}">${icon('calendar', 16)}Change collection day</button>` : ''}</div>` : (o.tracking ? `<div class="mini">Sent by ${esc((sendByOptions(s, o).find(([v]) => v === o.sendBy) || ['', o.sendBy || ''])[1])} · ${esc(o.tracking)}</div>` : '')}
    ${main ? `<div class="a5-acts">${main}</div>` : ''}
    <div class="a5-bottom">
      <div><h3 class="d">Status</h3><div class="tl">${staffSteps(s, o).map((x) => `<div class="it${x.done ? ' done' : x.now ? ' now' : ''}"><span class="dt">${x.done ? TICK() : ''}</span><div class="it-t">${esc(x.label)}</div><div class="it-s">${esc(x.sub)}</div></div>`).join('')}</div></div>
      <div><h3 class="d">Messages sent automatically</h3><div class="msgs">${orderMessages(s, o).map((m) => `<div>${icon(m.icon, 16)}<span>${esc(m.text)}</span></div>`).join('')}</div></div>
    </div>
  </section>`;
}

function render() {
  const s = getState();
  const rows = ordersIn(s, filter);
  if (!selId || !orderById(s, selId)) selId = matchMedia('(max-width:767px)').matches ? null : (rows[0] || s.orders[0] || {}).id || null;
  const o = selId && orderById(s, selId);
  const exc = s.orders.filter((x) => x.exception);
  patch(root, `<div class="pg-head"><div><h1 class="d">Orders and fulfilment</h1>
      <div class="pg-sub">Pack, collect, dispatch and track every order from one screen. Each tyre shows where it is supplied from: the base or a provider site.</div></div></div>
    <div class="pg-acts" style="margin:-6px 0 20px"><button type="button" class="btn btn-ghost btn-sm" data-action="print-all">${icon('print', 16)}Print all pick lists</button>
      <a class="btn btn-primary btn-sm" href="${url('admin/index.html#run-sheet')}">${icon('truck', 16)}Daily run sheet</a></div>
    ${exc.map((x) => banner(s, x)).join('')}
    <div class="a5${o && new URLSearchParams(location.search).get('id') ? ' has-detail' : ''}">${list(s)}${o ? detail(s, o) : '<section class="card pad a5-d"><p class="muted" style="margin:0">Choose an order.</p></section>'}</div>`);
}

// ---------- Actions ----------
const audit = (what) => ({ portal: 'admin', where: 'Orders', what });
function pickList(ids) {
  const s = getState();
  const sheets = ids.map((id) => {
    const o = orderById(s, id);
    const rows = o.lines.filter((l) => !l.refunded).map((l) => lineInfo(s, o, l)).filter((x) => x.fromBase || x.atBase);
    return rows.length ? `<h3>${esc(o.id)} · ${esc(orderWho(s, o))}</h3><table><thead><tr><th>Bay</th><th>Serial</th><th>Tyre</th><th>Tread</th></tr></thead><tbody>${rows.map((x) => `<tr><td>${esc(x.tyre.bay)}</td><td>${esc(x.tyre.serial)}</td><td>${esc(x.name)}, ${esc(x.size)}</td><td>${esc(mm(x.tyre.tread))}</td></tr>`).join('')}</tbody></table>` : '';
  }).filter(Boolean);
  printSheet(ids.length === 1 ? `Pick list ${ids[0]}` : 'Pick lists', sheets.join('') || '<p>No base tyres to pick.</p>');
}
function messageCustomer(id) {
  const s = getState();
  const o = orderById(s, id);
  const c = orderContact(s, o);
  const x = exceptionInfo(s, o);
  const text = x ? `Hi ${c.name.split(' ')[0]}, one tyre in your order ${o.id} is no longer available. We can send ${x.replacement ? `another ${modelName(x.repModel)} with ${mm(x.replacement.tread)} tread at the same price` : 'you a refund for that tyre'}. Reply to let us know.` : `Hi ${c.name.split(' ')[0]}, about your order ${o.id}: `;
  const m = openModal({
    title: 'Message ' + (c.name || 'customer'), sub: c.email,
    body: `<div class="fld"><label for="msg-t">Message</label><textarea class="in" id="msg-t" rows="5">${esc(text)}</textarea></div>`,
    actions: [{ label: 'Cancel' }, { label: 'Send email', cls: 'btn-primary', onClick: (close) => {
      const body = m.el.querySelector('#msg-t').value.trim();
      write(() => ({ audit: audit(`Emailed the customer about ${o.id}`), messages: [{ template: 'staff', to: c.email || c.name, channel: 'Email', subject: `About your Tyrewow order ${o.id}`, text: body }] }));
      close(); toast('Email sent. See the Outbox.');
    } }]
  });
}
function moveRun(id) {
  const s = getState();
  const days = nextRunDays(now(), 4);
  const cur = orderRuns(s, orderById(s, id))[0];
  const m = openModal({
    title: 'Change collection day', sub: id,
    body: `<fieldset class="fld" style="border:0;padding:0;margin:0"><legend class="lbl" style="margin-bottom:8px">Collection runs (Tuesdays and Thursdays)</legend>${days.map((d, i) => `<label class="opt-line" style="display:flex;gap:10px;align-items:center;min-height:40px"><input type="radio" name="runday" value="${d}"${cur && dayShort(cur.run.day) === dayShort(d) || (!cur && i === 0) ? ' checked' : ''}> ${esc(dayMed(d))}</label>`).join('')}</fieldset>
      <p class="mini" style="margin:8px 0 0">The provider is told the new day by email. The customer's Ready from date stays the same unless it moves later.</p>`,
    actions: [{ label: 'Cancel' }, { label: 'Save collection day', cls: 'btn-primary', onClick: (close) => {
      const v = Number((m.el.querySelector('input[name=runday]:checked') || {}).value);
      if (!v) return;
      const r = write((st) => { const out = changeCollectionDay(st, id, v, now()); return { result: out, audit: audit(`Moved the collection for ${id} to the ${dayShort(v)} run`), messages: out.messages }; });
      close(); toast(`Collection moved to the ${dayMed(v)} run (${r.run.id}).`);
    } }]
  });
}

delegate(root, {
  filter: (k) => { filter = k; showAll = false; selId = null; setUrl(); render(); },
  open: (id, el, e) => { e.preventDefault(); selId = id; const u = new URL(location.href); u.searchParams.set('id', id); u.searchParams.set('f', filter); history.pushState(null, '', u); render(); if (matchMedia('(max-width:767px)').matches) window.scrollTo(0, 0); else { const d = document.getElementById('h-order'); if (d && d.getBoundingClientRect().top < 0) d.scrollIntoView(); } },
  back: (a, el, e) => { e.preventDefault(); selId = null; const u = new URL(location.href); u.searchParams.delete('id'); history.pushState(null, '', u); render(); },
  more: () => { showAll = true; render(); },
  replace: (id) => {
    const rep = write((st) => { const r = useReplacement(st, id, now()); return { result: r, audit: audit(r ? `Offered replacement ${r.serial} on ${id}` : `No replacement for ${id}`) }; });
    toast(rep ? `${rep.serial} is now in ${id}, at the same price. The total stays the same.` : 'That tyre has just sold. Refund the tyre instead.');
  },
  refund: async (id) => {
    const s = getState(); const o = orderById(s, id); const x = exceptionInfo(s, o);
    write((st) => { refundLine(st, id, x.tyre.serial, now()); const c = orderContact(st, o); return { audit: audit(`Refunded ${x.tyre.serial} on ${id} (${money(x.refund)})`), messages: [{ template: 'staff', to: c.email || c.name, channel: 'Email', subject: `Refund for order ${id}`, text: `We have refunded ${money(x.refund)} for one tyre in your order ${id}. The rest of your order is on its way as planned.` }] }; });
    toast(`${money(x.refund)} refunded for ${x.tyre.serial}. The customer is emailed.`);
  },
  message: messageCustomer,
  move: moveRun,
  'pick-list': (id) => pickList([id]),
  'print-all': () => pickList(ordersIn(getState(), 'to-pack').map((o) => o.id)),
  pack: (id) => {
    write((st) => { const o = markPacked(st, id, now()); return { audit: audit(o ? `Marked ${id} packed` : `Could not pack ${id}`) }; });
    session.set('a5-picks-' + id, {});
    toast(`${id} packed. Choose how it is sent, then mark it dispatched.`);
  },
  dispatch: (id) => {
    const by = document.getElementById('sendby'); const ref = document.getElementById('sendref');
    const s = getState(); const o = orderById(s, id);
    const label = (sendByOptions(s, o).find(([v]) => v === (by ? by.value : '')) || ['', ''])[1];
    write((st) => { const msgs = markDispatched(st, id, by ? by.value : 'courier', ref ? ref.value.trim() : '', now()); return { audit: audit(`Marked ${id} dispatched by ${label}`), messages: msgs }; });
    toast(`${id} dispatched. The customer${o.delivery.shopId ? ' and the shop are' : ' is'} told.`);
  },
  delivered: (id) => {
    write((st) => { const msgs = markDelivered(st, id, now()); return { audit: audit(`Marked ${id} delivered`), messages: msgs }; });
    toast(`${id} marked delivered.`);
  }
});
root.addEventListener('change', (e) => {
  const pk = e.target.closest('[data-pick]');
  if (pk && selId) { const p = session.get('a5-picks-' + selId, {}); p[pk.dataset.pick] = pk.checked; session.set('a5-picks-' + selId, p); return; }
  if (e.target.id === 'sendby' && selId) { session.set('a5-send-' + selId, e.target.value); render(); }
});
root.addEventListener('input', (e) => { if (e.target.id === 'sendref' && selId) session.set('a5-ref-' + selId, e.target.value); });
window.addEventListener('popstate', () => { const p = new URLSearchParams(location.search); selId = p.get('id'); filter = p.get('f') || filter; render(); });

if (allowed) { render(); subscribe(render); }
