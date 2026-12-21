// A1 Today: what needs staff now, most urgent first; task tiles; today's run sheet; sales; stock by location; sizes running low.
// Every number is computed from the demo state (js/logic/ops.js), so an order placed on the website shows here at once.
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { needsAction, todayTiles, runSheet, salesWeek, stockByLocation, lowSizes, addReinspection } from '../logic/ops.js';
import { shopModels } from '../logic/search.js';
import { message } from '../data/templates.js';
import { esc, patch, delegate } from '../ui/dom.js';
import { url } from '../paths.js';
import { icon } from '../ui/icons.js';
import { dayLong, dayShort, dayMed, time, plural, dateShort } from '../ui/format.js';
import { openModal } from '../ui/modal.js';
import { nz } from '../logic/time.js';
import { toast } from '../ui/toast.js';
import { printSheet } from '../ui/print.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function lnRow({ tone, ico, title, text, action, href, act, arg, done, primary }) {
  const btn = done ? `<span class="ln-done">${icon('check', 16)}${esc(action)}</span>`
    : href ? `<a class="btn ${primary ? 'btn-primary' : 'btn-ghost'} btn-sm" href="${url(href)}">${esc(action)}</a>`
    : act ? `<button type="button" class="btn ${primary ? 'btn-primary' : 'btn-ghost'} btn-sm" data-action="${act}" data-arg="${esc(arg || '')}">${esc(action)}</button>` : '';
  return `<div class="ln" style="align-items:center"><span class="ico t-${tone}">${icon(ico, 20)}</span>
    <div class="lt"><strong>${esc(title)}</strong><div class="lx">${esc(text)}</div></div>${btn}</div>`;
}

function render() {
  const s = getState();
  const t = now();
  const alerts = needsAction(s, t);
  const tiles = todayTiles(s, t);
  const rs = runSheet(s, t);
  const sales = salesWeek(s, t);
  const stock = stockByLocation(s);
  const low = lowSizes(s, shopModels(s).map((c) => c.model.id));
  const maxSale = Math.max(1, ...sales.days.map((d) => d.n));
  const maxLoc = Math.max(1, ...stock.rows.map((r) => r.n));

  const collect = rs.collections.length
    ? lnRow({ tone: 'amber', ico: 'truck', title: 'Collect from providers: ' + rs.collections.map((g) => `${g.provider.name} (${g.tyres.length})`).join(', '),
      text: "Scan each tyre's serial tag and check it against its photos before it counts as collected." + (rs.waiting.length ? ` ${rs.waiting.join(' and ')} ${rs.waiting.length === 1 ? 'is' : 'are'} waiting to set aside.` : ''),
      action: 'Print collection list', act: 'print-collect' })
    : lnRow({ tone: 'amber', ico: 'truck', title: 'No provider collections today', text: rs.next ? `Next collection run: ${dayShort(rs.next.day)}, ${plural(rs.next.stops.length, 'tyre')}.` : 'Sold tyres at provider sites go on the next Tuesday or Thursday run.', action: 'Open the driver app', href: 'driver/index.html?screen=collections' });
  const courier = lnRow({ tone: 'blue', ico: 'box', title: `Courier pickup, ${plural(rs.parcels, 'parcel')}`, text: rs.parcels ? 'Labels ready to print. Pickup 3:00 pm.' : 'Nothing for the courier yet. Orders to an address appear here once their tyres are at the base. Pickup 3:00 pm.', action: 'Print labels', act: 'print-labels' });
  const loop = lnRow({ tone: 'blue', ico: 'store', title: rs.loop.length ? 'Shop delivery run: ' + rs.loop.map(([a, n]) => `${a} (${n})`).join(', ') : 'Shop delivery run: nothing to deliver', text: 'One van loop, grouped by area.', action: 'Print run sheet', act: 'print-loop' });
  const plan = rs.plan ? lnRow({ tone: 'blue', ico: 'pin', title: `Sourcing and listing visits: ${WD[nz(rs.plan.day).wd]}`,
    text: `Take tyres from ${rs.plan.take.join(' and ')}. List new tyres at ${rs.plan.list.join(' and ')} without bringing them to the base.`, action: 'Plan run', href: 'driver/index.html' }) : '';

  patch(root, `<div class="pg-head"><div><h1 class="d">Today</h1>
      <div class="pg-sub">${esc(dayLong(t))}. Here is what needs you, most urgent first. One person can clear this list.</div></div>
    <div class="pg-acts"><a class="btn btn-ghost btn-sm" href="${url('driver/index.html')}">${icon('camera', 16)}New sourcing run</a>
      <a class="btn btn-primary btn-sm" href="${url('admin/orders.html?f=to-pack')}">${icon('box', 16)}Start packing</a></div></div>

  <section class="card pad" aria-labelledby="h-na">
    <div class="sec-h"><h2 class="d" id="h-na">Needs action now</h2><span class="badge ${alerts.length ? 'b-red' : 'b-green'}">${alerts.length}</span></div>
    <div class="sec-sub">Problems that block an order or the shop. Each one is also emailed to the Owner and Operations roles.</div>
    <div style="margin-top:6px">${alerts.length ? alerts.map((a, i) => lnRow({ tone: a.tone, ico: a.icon, title: a.title, text: a.text, action: a.action, href: a.href, act: a.act, arg: a.arg, done: a.done, primary: i === 0 && a.tone === 'red' })).join('')
      : '<p class="muted" style="margin:12px 0 0">Nothing needs you right now.</p>'}</div>
  </section>

  <div class="tiles">${tiles.map((x) => `<div class="card pad tile"><div class="tt"><span class="tico t-${x.tone}">${icon(x.icon, 22)}</span><div class="d n">${x.n}</div></div>
    <div><div class="tl1">${esc(x.title)}</div><div class="tl2">${esc(x.text)}</div></div>
    <a class="btn btn-ghost btn-sm" href="${url(x.href)}">${esc(x.action)}</a></div>`).join('')}</div>

  <div class="a1-cols">
    <section class="card pad a1-run" id="run-sheet" aria-labelledby="h-run">
      <div class="sec-h"><h2 class="d" id="h-run">Run sheet for today</h2><span class="badge b-grey">Driver: ${esc(rs.driver.name || 'Tama Rua')}</span></div>
      <div class="sec-sub">Collections from providers come first, so collected tyres can be checked and packed on the same day.</div>
      <div style="margin-top:6px">${collect}${courier}${loop}${plan}</div>
    </section>
    <div class="a1-side">
      <section class="card pad" aria-labelledby="h-sales">
        <h2 class="d" id="h-sales" style="font-size:24px">Sales this week</h2>
        <div class="sec-sub" style="margin:4px 0 14px">Tyres sold per day, ${sales.total} this week</div>
        <div class="bars" role="img" aria-label="${esc(sales.days.map((d) => `${d.label} ${d.n}`).join(', '))}">${sales.days.map((d) => `<div class="b"><span class="v">${d.n}</span><span class="col" style="height:${Math.round((d.n / maxSale) * 100)}px"></span><span class="dl">${d.label}</span></div>`).join('')}</div>
      </section>
      <section class="card pad" aria-labelledby="h-stock">
        <h2 class="d" id="h-stock" style="font-size:24px">Available stock by location</h2>
        <div class="sec-sub">${stock.total} tyres on sale. ${stock.atSites} are kept at provider sites until they sell.</div>
        <div class="locs">${stock.rows.map((r) => `<div class="loc"><span class="ln1">${r.base ? icon('home', 16) : `<span class="pin">${icon('pin', 16)}</span>`}${esc(r.name)}</span>
          <span class="track"><span class="fill" style="width:${Math.max(r.n ? 2 : 0, Math.round((r.n / maxLoc) * 100))}%"></span></span><span class="cnt">${r.n}</span></div>
          ${r.hidden ? `<div class="loc-hidden">Plus ${r.hidden} hidden: stock check overdue</div>` : ''}`).join('')}</div>
      </section>
    </div>
  </div>

  <section class="card pad" style="margin-top:16px" aria-labelledby="h-low">
    <h2 class="d" id="h-low" style="font-size:26px">Sizes running low</h2>
    ${low.length ? `<div class="lowrow">${low.map((x) => `<span class="lowchip" title="${esc(x.name)}">${esc(x.size)} <span class="k">${x.n} left</span><span class="mini">${esc(x.name)}</span></span>`).join('')}</div>`
      : '<p class="muted" style="margin:10px 0 0">Every tyre on the shop has more than 3 left.</p>'}
  </section>`);
}

// ---------- Actions ----------
function callProvider(pid) {
  const s = getState();
  const p = s.providers.find((x) => x.id === pid);
  const acct = s.tradeAccounts.find((a) => a.id === p.tradeId) || {};
  const c = p.contact || acct.contact || {};
  openModal({
    title: 'Call ' + p.name, sub: p.address,
    body: `<div class="kvg"><div class="fact"><span class="lbl">Phone</span><span class="fv">${esc(c.mobile || c.phone || '[phone]')}</span></div>
      <div class="fact"><span class="lbl">Open</span><span class="fv">${esc(p.hours)}</span></div></div>
      <p class="mini" style="margin:12px 0 0">Ask them to press "Set aside" in their portal, or "Cannot find it" if the tyre is not there.</p>`,
    actions: [{ label: 'Close' }, { label: 'Log the call', cls: 'btn-primary', onClick: (close) => {
      write(() => ({ audit: { portal: 'admin', where: 'Today', what: `Called ${p.name} about a tyre not set aside yet` } }));
      close(); toast('Call logged in the audit log.');
    } }]
  });
}
function remind(pid) {
  const s = getState();
  const p = s.providers.find((x) => x.id === pid);
  write((st) => {
    const m = message(st, 'stock-check', p.name, { due: dayShort(now()) });
    return { audit: { portal: 'admin', where: 'Today', what: `Sent a stock check reminder to ${p.name}` }, messages: m ? [m] : [] };
  });
  toast(`Reminder sent to ${p.name} by text and email. See the Outbox.`);
}
function reinspect(pid) {
  const g = write((st) => {
    const r = addReinspection(st, pid, now());
    return { result: r, audit: r ? { portal: 'admin', where: 'Today', what: `Added ${plural(r.tyres.length, 'tyre')} at ${r.provider.name} to the ${dayShort(r.day)} run for re-inspection` } : null };
  });
  if (g) toast(`${plural(g.tyres.length, 'tyre')} added to the ${dayMed(g.day)} run.`);
}
function printCollect() {
  const s = getState();
  const rs = runSheet(s, now());
  printSheet('Collection list, ' + dayShort(now()), rs.collections.map((g) => `<h3>${esc(g.provider.name)}</h3><p class="mini">${esc(g.provider.address)} · ${esc(g.provider.hours)}</p>
    <table><thead><tr><th>Serial</th><th>Tyre</th><th>Bay</th><th>Order</th><th>Status</th></tr></thead><tbody>${g.tyres.map((t) => {
      const m = s.catalogue.find((x) => x.id === t.modelId);
      return `<tr><td>${esc(t.serial)}</td><td>${esc(m.brand + ' ' + m.model)}, ${m.width}/${m.profile}R${m.rim} · ${t.tread} mm</td><td>${esc(t.bay)}</td><td>${esc(t.orderId)}</td><td>${t.status === 'set-aside' ? 'Set aside' : 'Not set aside yet'}</td></tr>`;
    }).join('')}</tbody></table>`).join('') || '<p>No collections today.</p>');
}
function printLabels() {
  const s = getState();
  const list = s.orders.filter((o) => o.kind === 'retail' && o.delivery.type === 'address' && ['Packed', 'Paid', 'Collected'].includes(o.status));
  printSheet('Courier labels', list.length ? `<div class="tags">${list.map((o) => { const c = s.customers.find((x) => x.id === o.customerId) || o.contact || {}; const a = o.delivery.address || (c.addresses || [])[0] || {};
    return `<div class="tagcard"><strong>${esc(o.id)}</strong><span>${esc(`${c.first || ''} ${c.last || ''}`)}</span><span class="mini">${esc([a.street, a.suburb, a.city, a.postcode].filter(Boolean).join(', ') || '[address]')}</span><span class="mini">${plural(o.lines.length, 'tyre')}</span></div>`; }).join('')}</div>` : '<p>No parcels for the courier yet.</p>');
}
function printLoop() {
  const s = getState();
  const rs = runSheet(s, now());
  printSheet('Shop delivery run, ' + dayShort(now()), rs.loop.length ? `<table><thead><tr><th>Area</th><th>Orders</th></tr></thead><tbody>${rs.loop.map(([a, n]) => `<tr><td>${esc(a)}</td><td>${n}</td></tr>`).join('')}</tbody></table>` : '<p>Nothing to deliver today.</p>');
}

if (allowed) {
  render();
  subscribe(render);
  setInterval(render, 30000);
  delegate(root, { call: callProvider, remind, reinspect, 'print-collect': printCollect, 'print-labels': printLabels, 'print-loop': printLoop });
}
