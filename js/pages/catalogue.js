// A8 Catalogue master: the brands and tyre models every tyre is linked to. Add SKUs one at a time or from a CSV
// (read in the browser; nothing is uploaded), search the master list, and see which brands have logos and licensed
// stock images. A new SKU can be used on Receiving and grading (A3) straight away.
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { currentStaff, can } from '../ui/shell-admin.js';
import * as C from '../logic/catalogue.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { brandLogo, stockImage } from '../ui/tyre-art.js';
import { toast } from '../ui/toast.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
const f = Object.assign({ brand: 'Cont', model: 'EcoContact 6', size: '195/65R15', rating: '91H', pattern: 'Asymmetric' }, session.get('a8-form', {}));
let errs = {};
let q = session.get('a8-q', '');
let filter = session.get('a8-filter', 'all');
let showFilters = filter !== 'all';
let shown = 8;
let importRes = null;
const editable = () => can(currentStaff().role, 'catalogue', 'C');
const audit = (what) => ({ portal: 'admin', where: 'Catalogue master', what });
const n = (x) => Number(x).toLocaleString('en-NZ');
const tile = (ico, label, value, sub) => `<div class="card pad stile"><span class="ti">${icon(ico, 20)}</span><div><div class="lbl">${esc(label)}</div><div class="d tv">${esc(value)}</div><div class="ts">${esc(sub)}</div></div></div>`;

function field(k, label, opts = {}) {
  const e = errs[k];
  return `<div class="fld"${opts.flex ? ` style="flex:${opts.flex}"` : ''}><label for="f-${k}">${esc(label)}</label><input class="in" id="f-${k}" name="${k}" type="text" value="${esc(f[k])}"${opts.list ? ` list="${opts.list}"` : ''}${e ? ` aria-invalid="true" aria-describedby="e-${k}"` : ''} autocomplete="off">${e ? `<span class="err" id="e-${k}">${esc(e)}</span>` : ''}</div>`;
}

function listHtml(s) {
  const rows = C.skuRows(s, { q, filter });
  const list = rows.slice(0, shown);
  return `<div class="hscroll"><table class="t"><thead><tr><th>Tyre</th><th>Load and speed</th><th>Default tread</th><th>Stock image</th><th class="r">Available now</th></tr></thead><tbody>
    ${list.map((r) => { const m = r.model; const st = C.IMAGE_STATUS[r.image];
      return `<tr><td><div class="tyrecell"><span class="im">${stockImage(30)}</span><span><strong>${esc(m.brand)} ${esc(m.model)}</strong><span class="mini">${esc(m.size)}${m.isNew ? ' · New tyre' : ''}${m.addedAt ? ' · Added today' : ''}</span></span></div></td>
        <td><span class="nw">${esc(m.rating)}</span></td><td>${esc(m.pattern)}</td><td><span class="badge ${st[1]}">${esc(st[0])}</span></td>
        <td class="r">${r.avail ? `<a href="${url('admin/inventory.html?q=' + encodeURIComponent(m.brand + ' ' + m.model))}">${r.avail}</a>` : '0'}</td></tr>`; }).join('')
      || `<tr><td colspan="5" class="muted">No SKUs match "${esc(q)}".</td></tr>`}
    </tbody></table></div>
    <div class="cardf">Showing ${list.length} of ${rows.length} SKUs in the demo catalogue (the full master list has ${n(C.catalogueTiles(s).skus)}).${rows.length > shown ? ' <button type="button" class="linkbtn" style="min-height:0" data-action="more">Show more</button>' : ''}</div>`;
}

function render() {
  if (!allowed) return;
  const s = getState();
  const tiles = C.catalogueTiles(s);
  const ed = editable();
  patch(root, `<div class="pg-head"><div><h1 class="d page-title">Catalogue master</h1>
      <div class="pg-sub">The master list of brands and tyre models. Every tyre is linked to one model when it is graded, and a model needs its load and speed rating and tread pattern before any tyre can be listed. The shop shows a model only while it has tyres available.</div>
      ${ed ? `<div style="margin-top:14px"><button type="button" class="btn btn-primary btn-sm" data-action="pick">${icon('upload', 16)}Import CSV</button></div>` : ''}</div></div>
    <div class="stiles">${tile('tag', 'Brands', n(tiles.brands), 'Sample count')}${tile('layers', 'SKUs in master list', n(tiles.skus), 'Sample count. Target is 10,000+')}${tile('image', 'With licensed stock image', n(tiles.images), 'The rest use a placeholder')}${tile('check', 'Logos supplied', `${tiles.logos} of ${tiles.logoTotal}`, 'Main brands in the mock')}</div>
    ${ed ? `<section class="card pad a8" aria-labelledby="h-add"><h2 class="d" id="h-add" style="font-size:26px">Add SKUs fast</h2>
      <div class="a8-add"><div class="a8-drop" id="a8-drop">${icon('upload', 24, 'style="color:var(--blue)"')}<strong>Import a CSV or supplier feed</strong>
          <span>Brand, model, size, load and speed index, default tread pattern. Map the columns once, import thousands of rows.</span>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button type="button" class="btn btn-ghost btn-sm" data-action="pick">Choose file</button>
            <button type="button" class="linkbtn" style="min-height:0;font-size:13px" data-action="sample" data-demo-only>Use the sample file (4 rows)</button></div>
          <input type="file" id="a8-file" accept=".csv,text/csv" hidden>
          ${importRes ? `<div class="imp-res note">${icon('info', 18)}<span>Imported ${importRes.added.length} ${importRes.added.length === 1 ? 'SKU' : 'SKUs'}${importRes.skipped.length ? `. Skipped ${importRes.skipped.length}: ${esc(importRes.skipped.map((x) => `line ${x.line}, ${x.reason.replace(/\.$/, '').toLowerCase()}`).join('; '))}` : ''}.</span></div>` : ''}</div>
        <form class="a8-quick" id="a8-form" novalidate><div class="lbl">Quick add one SKU</div>
          <div class="frow">${field('brand', 'Brand (type a few letters)', { list: 'a8-brands', flex: '1 1 160px' })}${field('model', 'Model', { flex: '1 1 140px' })}${field('size', 'Size', { flex: '0 1 120px' })}</div>
          <datalist id="a8-brands">${C.brandsOf(s).map((b) => `<option value="${esc(b)}">`).join('')}</datalist>
          <div class="frow">${field('rating', 'Load and speed', { flex: '0 1 160px' })}
            <div class="fld" style="flex:1 1 260px"><span class="lbl" id="l-pat">Default tread pattern</span><div class="chiprow" role="radiogroup" aria-labelledby="l-pat">${C.PATTERNS.map((p) => `<button type="button" class="chip${f.pattern === p ? ' on' : ''}" role="radio" aria-checked="${f.pattern === p}" data-action="pattern" data-arg="${p}">${p}</button>`).join('')}</div>${errs.pattern ? `<span class="err">${esc(errs.pattern)}</span>` : ''}</div></div>
          <div><button type="submit" class="btn btn-primary btn-sm">${icon('plus', 16)}Add SKU</button></div></form></div></section>` : ''}
    <div class="a8-bottom"><section class="card l" aria-labelledby="h-list"><div class="cardh"><h2 class="d" id="h-list">Master SKU list</h2>
        <div class="chiprow"><div class="srchbox">${icon('search', 18)}<input class="in" type="search" id="a8-q" value="${esc(q)}" placeholder="Search brand, model or size" aria-label="Search SKUs"></div>
          <button type="button" class="btn btn-ghost btn-sm" data-action="filters" aria-expanded="${showFilters}">${icon('filter', 16)}Filter</button></div></div>
        ${showFilters ? `<div class="chiprow" style="padding:0 20px 14px">${C.SKU_FILTERS.map(([k, l]) => `<button type="button" class="chip${filter === k ? ' on' : ''}" aria-pressed="${filter === k}" data-action="filter" data-arg="${k}">${esc(l)}</button>`).join('')}</div>` : ''}
        <div id="a8-list">${listHtml(s)}</div></section>
      <section class="card pad r" aria-labelledby="h-brands"><h2 class="d" id="h-brands" style="font-size:26px">Brands and logos</h2>
        <div style="margin-top:8px">${C.BRAND_LOGOS.map(([b, st]) => `<div class="blogo"><span class="lg">${brandLogo(b, 26)}</span>${st === 'supplied' ? `<span class="badge b-green">${icon('check', 14)}Logo supplied</span>` : '<span class="badge b-amber">Stand-in</span>'}</div>`).join('')}</div>
        <div class="note" style="margin-top:14px">${icon('info', 18)}<span>Legal use of brand logos and new-tyre photos is still to be settled with the client. The Licence column keeps a record per brand.</span></div></section></div>`);
}

function add() {
  const s = getState();
  errs = C.skuErrors(s, f);
  if (Object.keys(errs).length) { render(); const el = root.querySelector('[aria-invalid="true"]'); if (el) el.focus(); return; }
  const m = write((st) => { const x = C.addSku(st, f, now()); return { result: x, audit: audit(`Added SKU ${x.brand} ${x.model} ${x.size} ${x.rating} (${x.pattern})`) }; });
  Object.assign(f, { model: '', size: '', rating: '' });
  session.set('a8-form', f);
  q = ''; filter = 'all';
  render();
  toast(`${m.brand} ${m.model} ${m.size} added. It can be used on Receiving and grading now.`);
}

function importText(text, name) {
  const r = write((st) => { const x = C.importCsv(st, text, now()); return { result: x, audit: x.added.length ? audit(`Imported ${x.added.length} SKUs from ${name}${x.skipped.length ? `; skipped ${x.skipped.length}` : ''}`) : null }; });
  importRes = r;
  render();
  toast(`Imported ${r.added.length} ${r.added.length === 1 ? 'SKU' : 'SKUs'}${r.skipped.length ? `, skipped ${r.skipped.length}` : ''}.`);
}

delegate(root, {
  pick: () => { const i = document.getElementById('a8-file'); if (i) i.click(); },
  sample: () => importText(C.SAMPLE_CSV, 'the sample file'),
  pattern: (p) => { f.pattern = p; session.set('a8-form', f); render(); const b = root.querySelector(`[data-action="pattern"][data-arg="${p}"]`); if (b) b.focus(); },
  filters: () => { showFilters = !showFilters; if (!showFilters) filter = 'all'; session.set('a8-filter', filter); render(); },
  filter: (k) => { filter = k; shown = 8; session.set('a8-filter', k); render(); },
  more: () => { shown += 8; patch(document.getElementById('a8-list'), listHtml(getState())); }
});
root.addEventListener('submit', (e) => { if (e.target.id === 'a8-form') { e.preventDefault(); add(); } });
root.addEventListener('input', (e) => {
  if (e.target.id === 'a8-q') { q = e.target.value; shown = 8; session.set('a8-q', q); patch(document.getElementById('a8-list'), listHtml(getState())); return; }
  if (e.target.name in f) { f[e.target.name] = e.target.value; session.set('a8-form', f); }
});
root.addEventListener('change', (e) => {
  if (e.target.id !== 'a8-file') return;
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  file.text().then((t) => importText(t, file.name));
});
root.addEventListener('dragover', (e) => { const d = e.target.closest && e.target.closest('#a8-drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
root.addEventListener('dragleave', (e) => { const d = e.target.closest && e.target.closest('#a8-drop'); if (d) d.classList.remove('over'); });
root.addEventListener('drop', (e) => { const d = e.target.closest && e.target.closest('#a8-drop'); if (!d) return; e.preventDefault(); const file = e.dataTransfer.files[0]; if (file) file.text().then((t) => importText(t, file.name)); });

render();
subscribe(render);
