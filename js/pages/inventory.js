// A4 Inventory: every tyre by serial, with status, location and owner filters, bulk actions, the tyre record and
// the status legend. Owner, location, source and grade are internal: this screen is admin only.
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import {
  STATUS_CHIPS, inventoryRows, chipCounts, sizesIn, brandsIn, tyreStatus, locationOf, ownerLabel, retailPrice, tyreHistory, recordFacts,
  changePrice, moveToBase, addToDeals, withdraw, WITHDRAW_REASONS, inventoryCsv
} from '../logic/inventory.js';
import { mm } from '../logic/ops.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { url } from '../paths.js';
import { icon } from '../ui/icons.js';
import { money, plural } from '../ui/format.js';
import { openModal } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { printSheet } from '../ui/print.js';
import { downloadText } from '../ui/download.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
const q = new URLSearchParams(location.search);
const PAGE = 25;
const f = Object.assign({ status: 'all', location: 'all', owner: 'all', size: '', brand: '', q: q.get('q') || '', more: !!q.get('q') }, session.get('a4-f', {}));
if (q.get('q')) f.q = q.get('q');
let shown = PAGE;
let recSerial = q.get('serial') || session.get('a4-rec', null);
let selected = new Set(session.get('a4-sel', q.get('serial') ? [q.get('serial')] : []));
const TICK = (c = '#FFFFFF') => `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>`;
const save = () => { session.set('a4-f', f); session.set('a4-sel', [...selected]); session.set('a4-rec', recSerial); };
const modelOf = (s, t) => s.catalogue.find((m) => m.id === t.modelId) || {};

function row(s, t, n) {
  const m = modelOf(s, t);
  const st = tyreStatus(s, t, n);
  const loc = locationOf(s, t);
  const rp = retailPrice(s, t);
  const on = selected.has(t.serial);
  return `<tr class="${on ? 'sel' : ''}"><td class="stick"><input type="checkbox" aria-label="Select ${esc(t.serial)}" data-sel="${esc(t.serial)}"${on ? ' checked' : ''}></td>
    <td><a class="ser" href="${url('admin/inventory.html?serial=' + t.serial)}" data-action="rec" data-arg="${esc(t.serial)}">${esc(t.serial)}</a></td>
    <td><div class="tn">${esc(m.brand + ' ' + m.model)}${t.deal ? ' <span class="badge b-blue">Deal</span>' : ''}</div><div class="ts">${esc(`${m.width}/${m.profile}R${m.rim} ${m.rating || ''}`)}</div></td>
    <td class="nw">${esc(t.tread == null ? '–' : mm(t.tread))}<div class="ts">${t.year ? 'Made ' + esc(t.year) : ''}</div></td>
    <td><span class="grade">${esc(t.grade || '–')}</span></td>
    <td><span class="badge ${t.owner === 'consignment' ? 'b-amber' : 'b-grey'}">${ownerLabel(t)}</span></td>
    <td><div class="loc1"><span class="${loc.base ? 'h' : 'p'}">${icon(loc.base ? 'home' : 'pin', 16)}</span>${esc(loc.name)}</div><div class="loc2">${esc(loc.bay || '')}</div></td>
    <td><span class="badge ${st.cls}">${esc(st.label)}</span>${st.sub ? `<div class="st2">${esc(st.sub)}</div>` : ''}</td>
    <td class="r"><div class="pr">${rp == null ? '–' : money(rp)}</div>${t.owner === 'consignment' ? '<div class="po">Payout $[payout]</div>' : ''}</td></tr>`;
}

function record(s, t, n) {
  const m = modelOf(s, t);
  const st = tyreStatus(s, t, n);
  const canMove = t.location === 'site' && !t.orderId && ['available', 'hidden'].includes(t.status);
  const canWithdraw = !t.orderId && !['held', 'payment-pending', 'withdrawn'].includes(t.status);
  return `<section class="card pad" aria-labelledby="h-rec">
    <div class="rec-h"><h2 class="d" id="h-rec">Tyre record: ${esc(t.serial)}</h2><span class="badge ${t.owner === 'consignment' ? 'b-amber' : 'b-grey'}">${ownerLabel(t)}</span><span class="badge ${st.cls}">${esc(st.label)}</span></div>
    <div class="rec-sub">${esc(`${m.brand} ${m.model}, ${m.width}/${m.profile}R${m.rim} ${m.rating || ''}`)} · ${esc(m.pattern || '')} · ${esc(t.tread == null ? 'Tread not measured' : mm(t.tread))}${t.year ? ' · Made ' + esc(t.year) : ''}. Staff only.</div>
    <div class="kv3">${recordFacts(s, t, n).map(([k, v]) => `<div class="fact"><span class="lbl">${esc(k)}</span><span class="fv">${esc(v)}</span></div>`).join('')}</div>
    <div class="lbl" style="margin:18px 0 10px">History</div>
    <div class="tl">${tyreHistory(s, t).map((x) => `<div class="it${x.done ? ' done' : x.now ? ' now' : ''}"><span class="dt">${x.done ? TICK() : ''}</span><div class="it-t">${esc(x.label)}</div><div class="it-s">${esc(x.sub)}</div></div>`).join('')}</div>
    <div class="a5-acts">${t.orderId ? `<a class="btn btn-ghost btn-sm" href="${url('admin/orders.html?id=' + t.orderId)}">Open order ${esc(t.orderId)}</a>` : ''}
      ${t.status === 'in-inspection' ? `<a class="btn btn-ghost btn-sm" href="${url('admin/receiving.html?serial=' + t.serial)}">Grade it</a>` : ''}
      ${canMove ? `<button type="button" class="btn btn-ghost btn-sm" data-action="move-one" data-arg="${esc(t.serial)}">Move to base</button>` : ''}
      ${canWithdraw ? `<button type="button" class="btn btn-ghost btn-sm" data-action="withdraw-one" data-arg="${esc(t.serial)}">Withdraw</button>` : ''}</div>
  </section>`;
}

const LEGEND = (s) => `<section class="card pad legend" aria-labelledby="h-leg">
  <h2 class="d" id="h-leg" style="font-size:30px">How a tyre moves</h2>
  <p style="margin-top:6px;font-size:14px">Only Available tyres show on the shop. Every change is automatic except the ones staff or the provider confirm.</p>
  <div class="lg"><div class="lbl">Selling</div><div class="flow"><span class="badge b-grey">In inspection</span>${icon('next', 14)}<span class="badge b-green">Available</span>${icon('next', 14)}<span class="badge b-amber">Held</span>${icon('next', 14)}<span class="badge b-amber">Payment pending</span>${icon('next', 14)}<span class="badge b-navy">Sold</span></div>
    <p>Held: in a cart for ${s.settings.holdMinutes} minutes. Payment pending: paying, kept up to ${s.settings.paymentPendingMinutes} minutes.</p></div>
  <div class="lg"><div class="lbl">At a provider site, after the sale</div><div class="flow"><span class="badge b-red">Awaiting provider</span>${icon('next', 14)}<span class="badge b-blue">Set aside</span>${icon('next', 14)}<span class="badge b-green">Collected</span>${icon('next', 14)}<span class="badge b-blue">Packed</span></div>
    <p>At the base, a sold tyre goes straight to Packed. Then Dispatched, Delivered and Fitted.</p></div>
  <div class="lg"><div class="lbl">Off sale</div><div class="flow"><span class="badge b-red">Hidden: not confirmed</span><span class="badge b-red">Not found</span><span class="badge b-grey">Withdrawn</span></div>
    <p>Hidden: the provider's ${s.settings.stockCheckDays}-day stock check is late. Withdrawn: damage found, taken back by the provider, or scrapped.</p></div>
</section>`;

function render() {
  const s = getState();
  const n = now();
  const rows = inventoryRows(s, f);
  const counts = chipCounts(s, Object.assign({}, f, { status: 'all' }));
  const page = rows.slice(0, shown);
  if (!recSerial || !s.tyres.some((t) => t.serial === recSerial)) recSerial = (rows[0] || s.tyres[0]).serial;
  const rec = s.tyres.find((t) => t.serial === recSerial);
  selected = new Set([...selected].filter((x) => s.tyres.some((t) => t.serial === x)));
  const k = selected.size;
  const dis = k ? '' : ' disabled';
  const allOn = page.length && page.every((t) => selected.has(t.serial));
  const provCount = s.providers.length;
  patch(root, `<div class="pg-head"><div><h1 class="d">Inventory</h1>
      <div class="pg-sub">Every tyre by serial number: who owns it, where it is kept and where it is in the sale. Owner, location, source and grade are internal and never shown on the website.</div></div>
    <div class="pg-acts"><a class="btn btn-primary btn-sm" href="${url('admin/receiving.html')}">${icon('plus', 16)}Add tyre</a></div></div>
  <div class="bulk" role="region" aria-label="Bulk actions"><span class="bn">${k} selected</span><span class="bl">Bulk actions</span>
    <div class="ba"><button type="button" class="btn btn-sm" data-action="price"${dis}>Change price</button><button type="button" class="btn btn-sm" data-action="move"${dis}>Move to base</button>
      <button type="button" class="btn btn-sm" data-action="deals"${dis}>Add to Deals</button><button type="button" class="btn btn-sm" data-action="withdraw"${dis}>Withdraw</button>
      <button type="button" class="btn btn-sm" data-action="tags"${dis}>${icon('print', 16)}Print serial tags</button>${k ? '<button type="button" class="btn btn-sm" data-action="clear">Clear</button>' : ''}</div></div>
  <section class="card inv-card" aria-label="Tyres">
    <div class="inv-filters">
      <div class="inv-chips" role="group" aria-label="Status">${STATUS_CHIPS.map(([key, label]) => `<button type="button" class="chip${f.status === key ? ' on' : ''}" aria-pressed="${f.status === key}" data-action="status" data-arg="${key}">${esc(label)} <span class="c">${counts[key]}</span></button>`).join('')}</div>
      <div class="inv-row2">
        <div class="grp"><span class="lbl" id="l-loc">Location</span><div class="seg" role="group" aria-labelledby="l-loc">${[['all', 'All'], ['base', 'Base'], ['site', `Provider sites (${provCount})`]].map(([v, l]) => `<button type="button" class="${f.location === v ? 'on' : ''}" aria-pressed="${f.location === v}" data-action="loc" data-arg="${v}">${esc(l)}</button>`).join('')}</div></div>
        <div class="grp"><span class="lbl" id="l-own">Owner</span><div class="seg" role="group" aria-labelledby="l-own">${[['all', 'All'], ['tyrewow', 'Tyrewow'], ['consignment', 'Consignment']].map(([v, l]) => `<button type="button" class="${f.owner === v ? 'on' : ''}" aria-pressed="${f.owner === v}" data-action="own" data-arg="${v}">${esc(l)}</button>`).join('')}</div></div>
        <div class="right"><button type="button" class="btn btn-ghost btn-sm" data-action="more" aria-expanded="${!!f.more}">${icon('filter', 16)}More filters</button><button type="button" class="btn btn-ghost btn-sm" data-action="export">${icon('download', 16)}Export</button></div>
      </div>
      ${f.more ? `<div class="inv-more">
        <div class="fld"><label for="f-q">Serial, order or tyre</label><input class="in" id="f-q" type="search" value="${esc(f.q)}" placeholder="TW-000842"></div>
        <div class="fld"><label for="f-size">Size</label><select class="in" id="f-size"><option value="">All sizes</option>${sizesIn(s).map((z) => `<option${z === f.size ? ' selected' : ''}>${esc(z)}</option>`).join('')}</select></div>
        <div class="fld"><label for="f-brand">Brand</label><select class="in" id="f-brand"><option value="">All brands</option>${brandsIn(s).map((z) => `<option${z === f.brand ? ' selected' : ''}>${esc(z)}</option>`).join('')}</select></div>
        ${f.q || f.size || f.brand ? '<div class="fld" style="justify-content:flex-end;width:auto"><button type="button" class="btn btn-ghost btn-sm" data-action="reset-f">Clear filters</button></div>' : ''}</div>` : ''}
    </div>
    <div class="hscroll"><table class="t inv-t"><thead><tr><th class="stick"><input type="checkbox" aria-label="Select the tyres shown" data-selall${allOn ? ' checked' : ''}></th><th>Serial</th><th>Tyre</th><th>Tread</th><th>Grade</th><th>Owner</th><th>Location</th><th>Status</th><th class="r">Retail price</th></tr></thead>
      <tbody>${page.length ? page.map((t) => row(s, t, n)).join('') : '<tr><td colspan="9" class="muted">No tyres match these filters.</td></tr>'}</tbody></table></div>
    <div class="inv-foot"><span>Showing ${page.length} of ${rows.length}</span>${rows.length > page.length ? `<button type="button" class="btn btn-ghost btn-sm" data-action="page">Show ${Math.min(PAGE, rows.length - page.length)} more</button>` : ''}</div>
  </section>
  <div class="a4-bottom">${rec ? record(s, rec, n) : ''}${LEGEND(s)}</div>`);
}

// ---------- Actions ----------
const audit = (what) => ({ portal: 'admin', where: 'Inventory', what });
const sel = () => [...selected];
function report(done, asked, verb) {
  const skipped = asked - done.length;
  toast(`${plural(done.length, 'tyre')} ${verb}.${skipped ? ` ${skipped} skipped: in an order, a cart or not at a provider site.` : ''}`);
}
function priceModal(serials) {
  const m = openModal({
    title: 'Change price', sub: plural(serials.length, 'tyre') + ' selected',
    body: `<div class="fld"><label for="np">New retail price (excl. GST)</label><input class="in" id="np" inputmode="decimal" placeholder="49.00"><span class="hint">Overrides the price rule for these tyres only. Tyres in an order or a cart keep their price.</span><span class="ferr" id="np-e" hidden>Enter a price, for example 49.00.</span></div>`,
    actions: [{ label: 'Cancel' }, { label: 'Save price', cls: 'btn-primary', onClick: (close) => {
      const v = Number(String(m.el.querySelector('#np').value).replace(/[$,\s]/g, ''));
      if (!(v > 0)) { m.el.querySelector('#np-e').hidden = false; m.el.querySelector('#np').classList.add('invalid'); m.el.querySelector('#np').focus(); return; }
      const done = write((st) => { const d = changePrice(st, serials, Math.round(v * 100) / 100); return { result: d, audit: audit(`Changed the price of ${plural(d.length, 'tyre')} to ${money(v)}`) }; });
      close(); report(done, serials.length, 'repriced');
    } }]
  });
}
function withdrawModal(serials) {
  const m = openModal({
    title: 'Withdraw from sale', sub: plural(serials.length, 'tyre') + ' selected',
    body: `<fieldset style="border:0;padding:0;margin:0"><legend class="lbl" style="margin-bottom:8px">Reason</legend>${WITHDRAW_REASONS.map((r, i) => `<label style="display:flex;gap:10px;align-items:center;min-height:40px"><input type="radio" name="wr" value="${esc(r)}"${i === 0 ? ' checked' : ''}> ${esc(r)}</label>`).join('')}</fieldset>`,
    actions: [{ label: 'Cancel' }, { label: 'Withdraw', cls: 'btn-navy', onClick: (close) => {
      const r = m.el.querySelector('input[name=wr]:checked').value;
      const done = write((st) => { const d = withdraw(st, serials, r); return { result: d, audit: audit(`Withdrew ${plural(d.length, 'tyre')}: ${r}`) }; });
      close(); report(done, serials.length, 'withdrawn');
    } }]
  });
}
function move(serials) {
  const done = write((st) => { const d = moveToBase(st, serials, now()); return { result: d, audit: audit(`Moved ${plural(d.length, 'tyre')} to the base for re-checking`) }; });
  report(done, serials.length, 'moved to the base. They are re-checked on Receiving and grading before they sell again');
}
function tags(serials) {
  const s = getState();
  printSheet('Serial tags', `<div class="tags">${serials.map((x) => { const t = s.tyres.find((y) => y.serial === x); const m = modelOf(s, t);
    return `<div class="tagcard"><span class="bars" aria-hidden="true">|||| ||| |||| || |||</span><strong>${esc(x)}</strong><span class="mini">${esc(`${m.brand} ${m.width}/${m.profile}R${m.rim}`)}</span></div>`; }).join('')}</div>`);
}

delegate(root, {
  status: (k) => { f.status = k; shown = PAGE; save(); render(); },
  loc: (v) => { f.location = v; shown = PAGE; save(); render(); },
  own: (v) => { f.owner = v; shown = PAGE; save(); render(); },
  more: () => { f.more = !f.more; save(); render(); if (f.more) { const i = document.getElementById('f-q'); if (i) i.focus(); } },
  'reset-f': () => { f.q = ''; f.size = ''; f.brand = ''; save(); render(); },
  page: () => { shown += PAGE; render(); },
  rec: (serial, el, e) => { e.preventDefault(); recSerial = serial; save(); const u = new URL(location.href); u.searchParams.set('serial', serial); history.replaceState(null, '', u); render(); const h = document.getElementById('h-rec'); if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' }); },
  clear: () => { selected.clear(); save(); render(); },
  price: () => priceModal(sel()),
  move: () => move(sel()),
  'move-one': (x) => move([x]),
  deals: () => { const ss = sel(); const done = write((st) => { const d = addToDeals(st, ss); return { result: d, audit: audit(`Added ${plural(d.length, 'tyre')} to Deals`) }; }); report(done, ss.length, 'added to Deals (trade accounts only)'); },
  withdraw: () => withdrawModal(sel()),
  'withdraw-one': (x) => withdrawModal([x]),
  tags: () => tags(sel()),
  export: () => { const s = getState(); downloadText('tyrewow-inventory.csv', inventoryCsv(s, inventoryRows(s, f), now())); write(() => ({ audit: audit('Exported the inventory (CSV)') })); toast('Inventory exported as a CSV file.'); }
});
root.addEventListener('change', (e) => {
  const c = e.target.closest('[data-sel]');
  if (c) { if (c.checked) selected.add(c.dataset.sel); else selected.delete(c.dataset.sel); save(); render(); return; }
  if (e.target.matches('[data-selall]')) { const page = inventoryRows(getState(), f).slice(0, shown); page.forEach((t) => (e.target.checked ? selected.add(t.serial) : selected.delete(t.serial))); save(); render(); return; }
  if (e.target.id === 'f-size') { f.size = e.target.value; shown = PAGE; save(); render(); }
  if (e.target.id === 'f-brand') { f.brand = e.target.value; shown = PAGE; save(); render(); }
});
root.addEventListener('input', (e) => { if (e.target.id === 'f-q') { f.q = e.target.value; shown = PAGE; save(); render(); } });

if (allowed) { save(); render(); subscribe(render); setInterval(render, 30000); }
