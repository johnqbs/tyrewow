// T8 Trade shop: the order stays on the left while the buyer searches sizes in stock, picks a size and adds
// tyres model by model ("Add N" picks the best-matched tyres; "Choose tyres" picks specific ones). Trade prices,
// Deals and no limit on tyres per order (BRIEF.md "Business logic 9"). "?deals=1" lists only sizes with Deals;
// "?size=" opens a size. On phones the order becomes a bar at the bottom that opens as a sheet.
import { boot } from '../boot.js';
import { getState, subscribe, write, now, actor } from '../store.js';
import * as T from '../logic/trade.js';
import { cartOf, removeFromCart, emptyCart, reHold, addToCart } from '../logic/cart.js';
import { candidates, compareTyres } from '../logic/matching.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { money, plural } from '../ui/format.js';
import { brandLogo, stockImage } from '../ui/tyre-art.js';
import { holdMarkup, startHoldTimers } from '../ui/hold-timer.js';
import { openModal, confirmModal } from '../ui/modal.js';
import { toast } from '../ui/toast.js';

const params = new URLSearchParams(location.search);
const dealsMode = params.get('deals') === '1';
if (dealsMode) document.body.dataset.active = 'deals';
boot();
const root = document.getElementById('page-root');
const where = dealsMode ? 'Trade shop, Deals' : 'Trade shop';
const audit = (what) => ({ portal: 'trade', who: actor('trade'), where, what });
const SHOWN = 12;

const ui = {
  q: session.get('t8-q', ''),
  rim: session.get('t8-rim', 'all'),
  size: params.get('size') || session.get('t8-size', null),
  filter: params.get('filter') || (dealsMode ? 'deals' : session.get('t8-filter', 'all')),
  sort: session.get('t8-sort', 'price'),
  qty: session.get('t8-qty', {}),
  all: false,
  list: session.get('t8-list', null),
  sheet: false
};
const keep = () => ['q', 'rim', 'size', 'filter', 'sort', 'qty', 'list'].forEach((k) => session.set('t8-' + k, ui[k]));
const acc = () => T.accountById(getState(), getState().persons.trade);
const key = () => T.tradeKey(getState().persons.trade);
const modelName = (m) => `${m.brand} ${m.model}`;

// ---------- the order panel ----------
function orderHtml(s, a) {
  const c = cartOf(s, key());
  const groups = T.orderGroups(s, key());
  const sum = T.orderSummary(s, key());
  const n = sum.count;
  const expired = c && c.status === 'expired';
  const addr = (a.address || '').split(',').slice(0, 2).join(',').trim();
  let hold = '';
  if (expired) hold = `<div class="paymsg error" role="alert">${icon('warn', 18)}<span><strong>Your hold has run out.</strong> These tyres are back on sale. <button type="button" class="linkbtn" style="min-height:0" data-action="rehold">Hold them again</button></span></div>`;
  else if (c && c.status === 'held' && n) hold = `<div class="hold">${icon('clock', 16)}${holdMarkup(c.holdUntil, 'Held for you for')}</div>`;
  else hold = `<div class="hold">${icon('clock', 16)}<span>Tyres you add are held for you for ${s.settings.holdMinutes} minutes.</span></div>`;
  const body = n ? `${groups.map((g) => `<div class="ogrp"><div class="ogrp-h"><span class="d">${esc(g.size)}</span><span>${esc(plural(g.items.length, 'tyre'))}</span></div>
      ${g.items.map((it) => `<div class="oline"><div class="timg s48">${stockImage(34)}</div><div style="flex:1;min-width:0"><div class="nm">${esc(modelName(it.model))}</div>
        <div class="sub">tread ${it.tyre.tread == null ? 'new' : Number(it.tyre.tread).toFixed(1) + ' mm'} · Made ${esc(it.tyre.year)}</div></div>
        <div class="pr">${money(it.price)}<div><button type="button" class="rm" data-action="remove" data-arg="${esc(it.tyre.serial)}" aria-label="Remove ${esc(modelName(it.model))}, ${esc(g.size)}">Remove</button></div></div></div>`).join('')}</div>`).join('')}
    <div class="osum"><div class="r"><span class="muted">${esc(plural(n, 'tyre'))} at trade prices (excl. GST)</span><span>${money(sum.net)}</span></div>
      <div class="r"><span class="muted">GST (${Math.round(s.settings.gstRate * 100)}%)</span><span>${money(sum.gst)}</span></div>
      <div class="r"><span class="muted">Delivery to your shop</span><span>[TBC]</span></div></div>
    <div class="otot"><span><strong>Total</strong> <span class="muted" style="font-size:13px">incl. GST</span></span><span class="d">${money(sum.total)}</span></div>
    ${sum.saved > 0 ? `<div class="save">${icon('tag', 15)}<span>You save ${money(sum.saved)} against retail (excl. GST).</span></div>` : ''}
    <a class="btn btn-primary btn-block" style="margin-top:8px" href="${url('trade/checkout.html')}"${expired ? ' aria-disabled="true" data-action="noop"' : ''}>${icon('arrow', 18)}Review and place order</a>
    <button type="button" class="clear" data-action="clear">Clear order</button>`
    : `<p class="oempty">Your order is empty. Search for a size or pick one of your sizes, then add tyres. Trade accounts have no limit on tyres per order.</p>`;
  return `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h2 class="d" id="h-ord">Your order</h2>
      <span style="display:flex;gap:8px;align-items:center"><span class="badge b-navy">${esc(plural(n, 'tyre'))}</span><button type="button" class="iconbtn sheet-x" data-action="sheet" aria-label="Close your order">${icon('close', 18)}</button></span></div>
    ${hold}${body}
    <div class="dto">${icon('truck', 18)}<span>Deliver to <strong>${esc(a.name)}</strong>${addr ? ', ' + esc(addr) : ''}. <a href="${url('trade/checkout.html#deliver')}">Change</a></span></div>`;
}

// ---------- search, your sizes, sizes in stock ----------
function mineHtml(s, a) {
  const mine = T.yourSizes(s, a);
  return `<span class="lbl" style="margin-right:4px">Your sizes</span>
    ${mine.map((k) => `<button type="button" class="chip${ui.size === k ? ' on' : ''}" data-action="size" data-arg="${esc(k)}" aria-pressed="${ui.size === k}">${icon('clock', 14)}${esc(k)}</button>`).join('') || '<span class="muted" style="font-size:13.5px">Sizes you buy appear here.</span>'}
    <span class="sp"></span>
    <button type="button" class="btn btn-ghost btn-sm" data-action="paste">${icon('receipt', 16)}Paste a list of sizes</button>
    <button type="button" class="btn btn-ghost btn-sm" data-action="reorder"${T.lastOrderModels(s, a.id) ? '' : ' aria-disabled="true"'}>${icon('refresh', 16)}Reorder last order</button>`;
}

function sizesData(s, a) {
  const r = T.sizesInStock(s, key(), { query: ui.list ? '' : ui.q, rim: ui.rim, dealsOnly: dealsMode, mine: T.yourSizes(s, a) });
  if (ui.list) {
    const have = r.list.filter((x) => ui.list.includes(x.key));
    r.missing = ui.list.filter((k) => !have.some((x) => x.key === k));
    r.list = have;
  }
  return r;
}

function sizesHtml(s, a) {
  const r = sizesData(s, a);
  const shown = ui.all ? r.list : r.list.slice(0, SHOWN);
  const q = r.query;
  let meta;
  if (ui.list) meta = `${plural(r.list.length, 'size')} from your list in stock`;
  else if (q) meta = `${r.list.length} ${r.list.length === 1 ? 'size matches' : 'sizes match'} "${q}" · ${shown.length} of ${r.total} sizes shown`;
  else meta = `${shown.length} of ${dealsMode ? r.list.length : r.total} sizes shown`;
  const tiles = shown.map((x) => {
    const on = ui.size === x.key;
    return `<button type="button" class="szt${on ? ' on' : ''}" data-action="size" data-arg="${esc(x.key)}" aria-pressed="${on}">
      <span class="a"><span class="d">${esc(x.key)}</span>${on ? `<span style="color:var(--blue)">${icon('check', 18)}</span>` : ''}</span>
      <span class="c">${x.count ? `<strong>${x.count}</strong> ${x.count === 1 ? 'tyre' : 'tyres'} · from <strong>${money(x.from).replace(/\.00$/, '')}</strong>` : 'All in your order'}</span>
      ${x.inOrder ? `<span class="badge b-green">${icon('check', 12)} ${x.inOrder} in order</span>` : dealsMode && x.deals ? `<span class="badge b-amber">${icon('tag', 12)} ${plural(x.deals, 'Deal')}</span>` : ''}</button>`;
  }).join('');
  const empty = ui.list ? 'None of the sizes in your list are in stock now.' : q ? `No sizes in stock match "${esc(q)}". Try a width like 205, a size like 205/55, a rim like R16 or a brand.` : 'No tyres in stock match these filters.';
  return `<div class="szh"><div><span class="d">${dealsMode ? 'Sizes with Deals' : 'Sizes in stock'}</span><span class="m">${esc(meta)}</span></div>
      <div class="rims" role="group" aria-label="Rim size">${T.RIMS.map(([k, l]) => `<button type="button" class="chip${ui.rim === k ? ' on' : ''}" data-action="rim" data-arg="${k}" aria-pressed="${ui.rim === k}">${l}</button>`).join('')}</div></div>
    ${dealsMode || ui.list ? `<div class="mchips" style="margin:12px 0 0">${dealsMode ? `<span class="chip on">${icon('tag', 14)}Deals only</span><a class="linkbtn" style="min-height:0;font-size:13.5px" href="${url('trade/shop.html')}">Show all sizes</a>` : ''}
      ${ui.list ? `<span class="chip on">Your list: ${esc(ui.list.join(', '))}</span><button type="button" class="linkbtn" style="min-height:0;font-size:13.5px" data-action="unlist">Clear the list</button>` : ''}</div>` : ''}
    ${r.missing && r.missing.length ? `<div class="note" style="margin-top:12px">${icon('info', 18)}<span>Not in stock now: ${esc(r.missing.join(', '))}.</span></div>` : ''}
    ${shown.length ? `<div class="szgrid" id="szgrid">${tiles}</div>` : `<p class="oempty">${empty}</p>`}
    <div class="szfoot"><span>Counts are tyres available now. Each size lists its tyre models; you choose how many of each.</span>
      ${r.list.length > SHOWN ? `<button type="button" class="btn btn-ghost btn-sm" data-action="all">${icon('menu', 16)}${ui.all ? 'Show fewer sizes' : `See all ${r.list.length} sizes`}</button>` : ''}</div>`;
}

// ---------- the chosen size: one row per model ----------
function rowHtml(s, r) {
  const m = r.model;
  const more = r.inOrder ? 'more ' : '';
  const made = r.made ? (r.made[0] === r.made[1] ? `Made ${r.made[0]}` : `Made ${r.made[0]} to ${r.made[1]}`) : '';
  return `<article class="card mrow" aria-label="${esc(modelName(m))}"><div class="timg s76">${stockImage(58)}</div>
    <div class="info"><div class="bl">${brandLogo(m.brand, 26)}${r.deal ? `<span class="badge b-amber">${esc(r.deal)}</span>` : ''}${r.inOrder ? `<span class="badge b-blue">${r.inOrder} in order</span>` : ''}</div>
      <div class="nm">${esc(modelName(m))}</div><div class="sp">${esc(T.sizeOf(m))} ${esc(m.rating || '')} · ${esc(m.pattern || '')}</div>
      <div class="av"><strong>${r.avail} ${more}available</strong> <span class="muted">${made ? '· ' + esc(made) : ''}</span></div></div>
    <div class="buy"><div class="top"><div class="stp" role="group" aria-label="How many ${esc(modelName(m))}">
        <button type="button" aria-label="Fewer tyres" data-action="less" data-arg="${esc(m.id)}"${r.n <= 1 ? ' disabled' : ''}>−</button><span aria-live="polite">${r.n}</span>
        <button type="button" aria-label="More tyres" data-action="more" data-arg="${esc(m.id)}"${r.n >= r.avail ? ' disabled' : ''}>+</button></div>
      <div class="tot"><div><span class="d">${money(r.total)}</span> <span class="gst">+ GST</span></div><div class="tr">${esc(T.treadList(r.pick))}</div></div></div>
      <div class="bot"><button type="button" class="linkbtn" data-action="choose" data-arg="${esc(m.id)}">Choose tyres</button>
        <button type="button" class="btn btn-primary" data-action="add" data-arg="${esc(m.id)}">${icon('plus', 18)}Add ${r.n}</button></div></div></article>`;
}

function modelsHtml(s) {
  if (!ui.size) return '';
  const d = T.sizeRows(s, key(), ui.size, { filter: ui.filter, sort: ui.sort, qty: ui.qty });
  const already = d.inOrder ? ` · ${d.inOrder} already in your order` : '';
  const goneNote = d.gone.map((r) => `<div class="gone-note">${esc(modelName(r.model))} (${esc(r.model.pattern || '')}): ${r.inOrder === 1 ? 'the only tyre is' : `all ${r.inOrder} tyres are`} already in your order.</div>`).join('');
  return `<div class="mh"><h2 class="d" id="h-size">${esc(ui.size)} <span>${esc(plural(d.tyres, 'tyre'))} in ${esc(plural(d.models, 'model'))}${esc(already)}</span></h2></div>
    <div class="mchips"><div role="group" aria-label="Filter models" style="display:flex;gap:8px;flex-wrap:wrap">${T.MODEL_FILTERS.map(([k, l]) => `<button type="button" class="chip${ui.filter === k ? ' on' : ''}" data-action="filter" data-arg="${k}" aria-pressed="${ui.filter === k}">${esc(l)}${k === 'deals' ? ` (${d.counts.deals})` : ''}</button>`).join('')}</div>
      <span class="sp"></span><label class="sort" for="t8-sort">Sort: <select id="t8-sort">${T.SORTS.map(([k, l]) => `<option value="${k}"${ui.sort === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
    <div class="tip" style="margin-bottom:14px">${icon('info', 18)}<span><strong>Choose how many of each model.</strong> The best-matched tyres are picked for the number you choose, deepest tread first, and the price is the exact total. "Choose tyres" opens the tyre page to pick specific tyres. Trade accounts have no limit on tyres per order.</span></div>
    ${d.rows.map((r) => rowHtml(s, r)).join('') || `<p class="oempty">${d.counts.all ? 'No models in this size match this filter.' : `No more tyres in ${esc(ui.size)} are available now.`}</p>`}
    ${goneNote}`;
}

// ---------- page ----------
let built = false;
function build(s, a) {
  root.innerHTML = `<div class="t8-head"><div><h1 class="d tr-h1">Trade shop</h1>
      <div class="tr-lead">Your order stays on the left. Search or pick a size, add tyres, then place the order. Trade prices applied, all prices excl. GST.</div></div>
      <div class="steps" aria-label="Steps"><span class="s on" aria-current="step"><span class="n">1</span>Find tyres</span><span class="bar"></span><span class="s"><span class="n">2</span>Review order</span><span class="bar"></span><span class="s"><span class="n">3</span>Place order</span></div></div>
    <div class="t8"><aside class="card pad ord" id="t8-ord" aria-labelledby="h-ord"></aside>
      <div class="find"><section class="card pad" aria-label="Find tyres">
        <form class="srch" id="t8-form" role="search"><div class="fld"><label for="t8-q">Search sizes in stock, or search by brand</label>
          <div class="box">${icon('search', 20)}<input class="in" id="t8-q" type="search" autocomplete="off" value="${esc(ui.q)}" aria-describedby="t8-qh"></div>
          <span class="hint" id="t8-qh">Type a width (205), a size (205/55), a rim (R16) or a brand. Matching sizes show below.</span></div>
          <button type="submit" class="btn btn-primary">${icon('search', 18)}Search</button></form>
        <div class="mysz" id="t8-mine"></div>
        <div id="t8-sizes" aria-live="polite"></div></section>
        <div id="t8-models"></div></div></div>
    <div id="t8-back"></div>
    <button type="button" class="obar" id="t8-bar" data-action="sheet" aria-controls="t8-ord" aria-expanded="false"></button>`;
  document.body.classList.add('has-obar');
  built = true;
}

function render() {
  const s = getState();
  const a = acc();
  if (!a || !a.roles.includes('Buyer')) {
    built = false;
    document.body.classList.remove('has-obar');
    patch(root, `<h1 class="d tr-h1">Trade shop</h1><div class="note mt18">${icon('info', 18)}<span>${a ? `${esc(a.name)} is not a trade buyer, so it cannot buy at trade prices. Choose a buyer account in the demo bar, such as Mt Roskill Tyres.` : 'No trade account is signed in. Choose one in the demo bar.'}</span></div>`);
    return;
  }
  if (!built) build(s, a);
  const sizes = sizesData(s, a).list;
  if (!ui.size || !s.catalogue.some((m) => T.sizeOf(m) === ui.size)) {
    const mine = T.yourSizes(s, a).find((k) => sizes.some((x) => x.key === k && x.count));
    ui.size = mine || (sizes[0] && sizes[0].key) || null;
  }
  patch(document.getElementById('t8-ord'), orderHtml(s, a));
  patch(document.getElementById('t8-mine'), mineHtml(s, a));
  patch(document.getElementById('t8-sizes'), sizesHtml(s, a));
  patch(document.getElementById('t8-models'), modelsHtml(s));
  const sum = T.orderSummary(s, key());
  const ord = document.getElementById('t8-ord');
  ord.classList.toggle('open', ui.sheet);
  document.getElementById('t8-back').innerHTML = ui.sheet ? '<div class="sheet-back" data-action="sheet"></div>' : '';
  const bar = document.getElementById('t8-bar');
  bar.setAttribute('aria-expanded', String(ui.sheet));
  bar.innerHTML = `<span>${icon('cart', 20)} Your order: ${esc(plural(sum.count, 'tyre'))}${sum.count ? ' · ' + money(sum.total) : ''}</span><span class="go">${ui.sheet ? 'Close' : 'View order'}</span>`;
  keep();
}

function sizesOnly() { const s = getState(); const a = acc(); if (a) patch(document.getElementById('t8-sizes'), sizesHtml(s, a)); keep(); }

function chooseTyres(modelId) {
  const s = getState();
  const m = T.modelById(s, modelId);
  const inCart = (cartOf(s, key()) || { serials: [] }).serials;
  const list = candidates(s, modelId, { trade: true, exclude: inCart }).filter((t) => t.modelId === modelId).sort(compareTyres);
  const pre = T.rowPick(s, key(), modelId, ui.qty[modelId] || Math.min(list.length, 4)).map((t) => t.serial);
  const body = `<p style="margin:0 0 12px;font-size:14px;color:var(--muted)">${esc(T.sizeOf(m))} ${esc(m.rating || '')} · ${esc(m.pattern || '')}. Tick the tyres you want. Every tyre is Quality Certified.</p>
    <div class="choose-list">${list.map((t) => `<label><input type="checkbox" value="${esc(t.serial)}"${pre.includes(t.serial) ? ' checked' : ''}>
      <span><strong>Tread ${t.tread == null ? 'new' : Number(t.tread).toFixed(1) + ' mm'}</strong> · Made ${esc(t.year)}${t.deal ? ` <span class="badge b-amber">${esc(T.dealLabel(t))}</span>` : ''}<span class="mini" style="display:block;color:var(--muted);font-size:12.5px">Tyre ${esc(t.serial.replace(/^TW-0*/, ''))}</span></span>
      <span class="p">${money(T.tradePrice(s, t))}</span></label>`).join('')}</div>`;
  const add = (close) => {
    const picked = Array.from(dlg.el.querySelectorAll('input:checked')).map((i) => i.value);
    if (!picked.length) { toast('Tick at least one tyre.'); return; }
    const r = write((st) => { const x = addToCart(st, key(), picked, now(), modelId); return { result: x, audit: x.ok ? audit(`Chose ${picked.length} ${modelName(m)} (${picked.join(', ')})`) : null }; });
    close();
    if (r.ok) toast(`Added ${plural(picked.length, 'tyre')}: ${modelName(m)}.`);
    else toast('Some of these tyres were just sold. Choose again.');
  };
  const label = (n) => `Add ${n} chosen`;
  const dlg = openModal({ title: `Choose tyres: ${modelName(m)}`, sub: plural(list.length, 'tyre') + ' available', body, wide: true,
    actions: [{ label: 'Cancel' }, { label: label(pre.length), cls: 'btn-primary', onClick: add }] });
  dlg.el.addEventListener('change', () => {
    const n = dlg.el.querySelectorAll('input:checked').length;
    dlg.setActions([{ label: 'Cancel' }, { label: label(n), cls: 'btn-primary', onClick: add }]);
  });
}

function pasteSizes() {
  const dlg = openModal({ title: 'Paste a list of sizes', sub: 'One size per line, or separated by commas',
    body: `<div class="fld"><label for="t8-paste">Sizes</label><textarea class="in" id="t8-paste" rows="6" style="min-height:140px;padding:12px;font:inherit" placeholder="195/65R15&#10;205/55R16&#10;2254518">${esc((ui.list || []).join('\n'))}</textarea>
      <span class="hint">Any format works: 205/55R16, 205 55 16 or 2055516.</span></div>`,
    actions: [{ label: 'Cancel' }, { label: 'Show these sizes', cls: 'btn-primary', onClick: (close) => {
      const list = T.parseSizeList(dlg.el.querySelector('#t8-paste').value);
      if (!list.length) { toast('We could not read any sizes. Try 205/55R16.'); return; }
      ui.list = list; ui.all = true; ui.q = ''; document.getElementById('t8-q').value = '';
      close(); render();
    } }] });
  dlg.el.querySelector('#t8-paste').focus();
}

delegate(root, {
  remove: (serial) => {
    write((st) => { removeFromCart(st, key(), [serial]); return { audit: audit(`Removed ${serial} from the order`) }; });
  },
  clear: async () => {
    const ok = await confirmModal({ title: 'Clear your order?', text: 'All the tyres in your order go back on sale.', ok: 'Clear order', danger: true });
    if (ok) write((st) => { emptyCart(st, key()); return { audit: audit('Cleared the order') }; });
  },
  rehold: () => {
    const r = write((st) => { const x = reHold(st, key(), now()); if (x.gone.length) removeFromCart(st, key(), x.gone); return { result: x, audit: audit(`Held the order again${x.gone.length ? `; ${x.gone.length} sold meanwhile` : ''}`) }; });
    toast(r.gone.length ? `${plural(r.gone.length, 'tyre')} sold while your hold had run out, so ${r.gone.length === 1 ? 'it was' : 'they were'} removed.` : 'Your tyres are held again.');
  },
  size: (k) => { ui.size = k; ui.filter = dealsMode ? 'deals' : 'all'; render(); const h = document.getElementById('h-size'); if (h && window.innerWidth < 900) h.scrollIntoView({ block: 'start' }); },
  rim: (k) => { ui.rim = k; ui.all = false; render(); },
  all: () => { ui.all = !ui.all; sizesOnly(); },
  unlist: () => { ui.list = null; ui.all = false; render(); },
  filter: (k) => { ui.filter = k; render(); },
  less: (id) => { const d = T.sizeRows(getState(), key(), ui.size, { qty: ui.qty }).rows.find((r) => r.model.id === id); if (d) { ui.qty[id] = Math.max(1, d.n - 1); render(); } },
  more: (id) => { const d = T.sizeRows(getState(), key(), ui.size, { qty: ui.qty }).rows.find((r) => r.model.id === id); if (d) { ui.qty[id] = Math.min(d.avail, d.n + 1); render(); } },
  add: (id) => {
    const s = getState();
    const d = T.sizeRows(s, key(), ui.size, { qty: ui.qty }).rows.find((r) => r.model.id === id);
    if (!d) return;
    const r = write((st) => { const x = T.addModel(st, key(), id, d.n, now()); return { result: x, audit: x.ok ? audit(`Added ${x.added.length} ${modelName(d.model)} (${x.added.map((t) => t.serial).join(', ')})`) : null }; });
    delete ui.qty[id];
    if (r.ok) toast(`Added ${plural(r.added.length, 'tyre')}: ${modelName(d.model)}.`);
    else toast('These tyres were just sold. The list has been updated.');
    render();
  },
  choose: (id) => chooseTyres(id),
  paste: () => pasteSizes(),
  reorder: () => {
    const r = write((st) => { const x = T.reorderLast(st, T.accountById(st, st.persons.trade), now()); return { result: x, audit: x.ok ? audit(`Reorder last order ${x.order.id}: ${x.added} tyres held`) : null }; });
    toast(r.ok ? T.reorderMessage(r) : r.reason === 'none' ? 'There is no earlier order to repeat yet.' : `None of the tyres from ${r.order.id} are available now.`);
  },
  sheet: () => { ui.sheet = !ui.sheet; render(); if (ui.sheet) { const o = document.getElementById('t8-ord'); o.setAttribute('tabindex', '-1'); o.focus(); } else document.getElementById('t8-bar').focus(); },
  noop: () => {}
});
root.addEventListener('input', (e) => { if (e.target.id === 't8-q') { ui.q = e.target.value; ui.list = null; ui.all = false; sizesOnly(); } });
root.addEventListener('change', (e) => { if (e.target.id === 't8-sort') { ui.sort = e.target.value; render(); } });
root.addEventListener('submit', (e) => {
  if (e.target.id !== 't8-form') return;
  e.preventDefault();
  ui.q = document.getElementById('t8-q').value; ui.list = null;
  const r = sizesData(getState(), acc());
  if (r.list.length === 1 || (r.list.length && !r.list.some((x) => x.key === ui.size))) ui.size = r.list[0].key;
  render();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.sheet) { ui.sheet = false; render(); } });

const flash = session.get('t8-flash', null);
if (flash) { session.set('t8-flash', null); setTimeout(() => toast(flash), 300); }
render();
subscribe(render);
startHoldTimers();
