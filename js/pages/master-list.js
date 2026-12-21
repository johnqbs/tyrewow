// A14 Master list editor: one editor for every master list (?list=reject-reasons, ?list=brands, ...).
// Add, rename, turn on or off (never delete), drag to reorder (or use the arrow keys on the handle),
// import a CSV. Every change is written to the Audit log and shown under Recent changes.
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { currentStaff, can } from '../ui/shell-admin.js';
import * as M from '../logic/masters.js';
import { esc, patch, delegate } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { toast } from '../ui/toast.js';
import { openModal } from '../ui/modal.js';
import { switchBtn } from '../ui/switch.js';
import { dateShort, plural } from '../ui/format.js';
import { downloadText } from '../ui/download.js';
import { openListImport } from '../ui/list-import.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
const asked = new URLSearchParams(location.search).get('list');
const def = M.defOf(asked) && !M.defOf(asked).href ? M.defOf(asked) : M.defOf('reject-reasons');
const id = def.id;
let shown = 40;
let dragFrom = -1;
const role = () => currentStaff().role;
const canAdd = () => can(role(), 'master', 'C') && !def.locked && !def.bound;
const canEdit = () => can(role(), 'master', 'E') && !def.locked;
const n = (x) => Number(x).toLocaleString('en-NZ');
const noun = def.noun || 'item';
const nouns = def.nounPlural || noun + 's';
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const audit = (what, detail, short) => ({ portal: 'admin', where: 'Master data', what, detail, ref: id, short });
const listName = def.title.toLowerCase();
const one = M.oneOf(def);

function navHtml(s) {
  return `<nav class="card ml-nav" aria-label="Master lists"><div class="lbl" style="padding:4px 14px 8px">Master lists</div>
    ${M.editorLists().map((d) => `<a href="${url('admin/master-list.html?list=' + d.id)}"${d.id === id ? ' aria-current="page"' : ''}><span>${esc(d.title)}</span><span class="c">${n(M.listCount(s, d.id))}</span></a>`).join('')}
    <a href="${url('admin/master-data.html')}" class="ml-all">${icon('back', 16)}All master data</a></nav>`;
}

function tableHtml(s) {
  const rows = M.listRows(s, id);
  const ed = canEdit();
  const drag = ed && !def.bound;
  const extra = (s.masterExtra || {})[id] || 0;
  const list = rows.slice(0, shown);
  return `<div class="hscroll"><table class="t ml-table tstack${id === 'reject-reasons' ? ' cvnw' : ''}"><thead><tr>${drag ? '<th class="h"><span class="sr">Order</span></th>' : ''}<th>${esc(cap(noun))}</th>${def.col ? `<th>${esc(def.col[0])}</th>` : ''}<th>Active</th>${ed ? '<th class="r"><span class="sr">Edit</span></th>' : ''}</tr></thead>
    <tbody>${list.map((r, i) => {
      const lockedRow = r.readOnly || def.readOnly;
      return `<tr data-i="${i}"${drag ? ' draggable="true"' : ''}>${drag ? `<td class="h"><button type="button" class="ml-grip" data-action="grip" data-arg="${i}" aria-label="Move ${esc(r.name)}. Use the up and down arrow keys" title="Drag to reorder">${icon('grip', 18)}</button></td>` : ''}
        <td class="full"><strong>${esc(r.name)}</strong>${r.isNew ? ' <span class="badge b-blue" style="height:20px">New</span>' : ''}${r.addedAt ? ' <span class="badge b-green" style="height:20px">Added today</span>' : ''}${r.note && !def.col ? `<div class="mini2">${esc(r.note)}</div>` : ''}</td>
        ${def.col ? `<td class="cv" data-l="${esc(def.col[0])}">${esc(def.col[1](r))}</td>` : ''}
        <td>${ed && !lockedRow ? switchBtn(r.active !== false, 'active', String(i), `${r.name} active`) : `<span class="badge ${r.active !== false ? 'b-green' : 'b-grey'}">${r.active !== false ? 'On' : 'Off'}</span>`}</td>
        ${ed ? `<td class="r end">${lockedRow || def.bound ? (id === 'providers' ? `<a class="btn btn-ghost btn-sm" href="${url('admin/partners.html')}">Open</a>` : id === 'installer-shops' ? `<a class="btn btn-ghost btn-sm" href="${url('admin/trade-accounts.html')}">Account</a>` : '') : `<button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-arg="${i}" aria-label="Edit ${esc(r.name)}">Edit</button>`}</td>` : ''}</tr>`; }).join('')
      || `<tr><td colspan="5" class="muted">Nothing on this list yet.</td></tr>`}</tbody></table></div>
    ${rows.length > shown ? `<div class="cardf"><button type="button" class="linkbtn" style="min-height:0" data-action="more">Show all ${rows.length}</button></div>` : ''}
    ${extra ? `<div class="cardf" data-demo-only>The full list has ${n(rows.length + extra)} ${nouns}. This demo holds the ${rows.length} used by its catalogue; the rest are counted, not listed.</div>` : ''}`;
}

function howHtml() {
  const lines = def.locked ? ['Locked by policy. These values are part of the business rules, so they cannot be renamed, added or turned off here.', 'They are listed so staff can see every value the system uses.'] : def.how || [`Turn ${noun === 'item' ? 'an item' : (/^[aeiou]/i.test(noun) ? 'an ' : 'a ') + noun} off instead of deleting it. Past records keep their wording.`, 'Drag to change the order shown in lists.'];
  return `<section class="card pad" aria-labelledby="h-how"><h2 class="d" id="h-how" style="font-size:24px">How this list works</h2>
    <ul class="ml-how">${lines.map((l) => `<li>${icon('check', 18)}<span>${esc(l)}</span></li>`).join('')}</ul></section>`;
}
function recentHtml(s) {
  const r = M.recentChanges(s, id);
  return `<section class="card pad" aria-labelledby="h-rc" style="margin-top:20px"><h2 class="d" id="h-rc" style="font-size:24px">Recent changes</h2>
    ${r.length ? `<ul class="ml-rc">${r.map((c) => `<li><strong>${esc(c.text)}</strong><span>${esc(c.who)} · ${esc(dateShort(c.at))}</span></li>`).join('')}</ul>` : '<p class="mini2" style="margin:10px 0 0">No changes yet. Changes made here appear in this list and in the Audit log.</p>'}
    <a class="linkbtn ml-audit" href="${url('admin/audit-log.html?cat=master')}">Open the Audit log</a></section>`;
}

function render() {
  if (!allowed) return;
  const s = getState();
  const rows = M.listRows(s, id);
  const count = M.listCount(s, id);
  const intro = def.intro + ' ' + (id === 'reject-reasons' ? `${count} reasons.` : `${n(count)} ${count === 1 ? noun : nouns}.`);
  patch(root, `<div class="pg-head"><div><h1 class="d page-title">Master data: ${esc(def.title)}</h1>
      <div class="pg-sub">The same editor is used for every list.</div></div></div>
    <div class="ml-cols">${navHtml(s)}
      <section class="card ml-main" aria-labelledby="h-list"><div class="ml-head"><h2 class="d" id="h-list" style="font-size:30px">${esc(def.title)}</h2>
          ${def.locked ? `<span class="badge b-grey" style="margin-top:8px">${icon('lock', 13)}Locked by policy</span>` : ''}
          <div class="mini2" style="margin-top:6px">${esc(intro)}</div>
          <div class="acts">${canAdd() ? `<button type="button" class="btn btn-ghost btn-sm" data-action="import">${icon('upload', 16)}Import CSV</button><button type="button" class="btn btn-primary btn-sm" data-action="add">${icon('plus', 16)}Add a ${esc(noun)}</button>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" data-action="export">${icon('download', 16)}Export CSV</button></div></div>
        <div id="ml-table">${tableHtml(s)}</div></section>
      <div class="ml-side">${howHtml()}${recentHtml(s)}</div></div>`);
  void rows;
}

function nameModal({ title, value = '', okLabel, index = -1 }) {
  const rows = M.listRows(getState(), id);
  const m = openModal({ title,
    body: `<div class="fld"><label for="f-mname">${esc(cap(noun))}</label><input class="in" id="f-mname" type="text" value="${esc(value)}" autocomplete="off" aria-describedby="e-mname"><span class="err" id="e-mname" hidden></span></div>
      ${index >= 0 && !def.bound ? `<div class="ml-move"><span class="mini2">Position ${index + 1} of ${rows.length}</span><button type="button" class="btn btn-ghost btn-sm" id="mv-up"${index === 0 ? ' disabled' : ''}>Move up</button><button type="button" class="btn btn-ghost btn-sm" id="mv-down"${index === rows.length - 1 ? ' disabled' : ''}>Move down</button></div>
        <p class="mini2" style="margin:12px 0 0">Past records keep the wording they were saved with.</p>` : ''}`,
    actions: [{ label: 'Cancel' }, { label: okLabel, cls: 'btn-primary', onClick: (close) => submit(close) }] });
  const input = m.el.querySelector('#f-mname');
  input.focus(); input.select();
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(m.close); } });
  m.el.addEventListener('click', (e) => {
    const up = e.target.closest('#mv-up'), down = e.target.closest('#mv-down');
    if (!up && !down) return;
    move(index, index + (up ? -1 : 1)); m.close(); toast('Order changed.');
  });
  function submit(close) {
    const v = input.value;
    const err = M.nameError(getState(), id, v, index);
    const e = m.el.querySelector('#e-mname');
    if (err) { e.hidden = false; e.textContent = err; input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
    if (index < 0) {
      write((st) => { const r = M.addItem(st, id, v, now()); return { result: r, audit: audit(`Added ${one}`, r.row.name, `Added "${r.row.name}"`) }; });
      toast(`Added "${v.trim()}". It can be picked straight away.`);
    } else {
      const from = rows[index].name;
      if (from === v.trim()) { close(); return; }
      write((st) => { const r = M.renameItem(st, id, index, v); return { result: r, audit: audit(`Renamed ${one}`, `"${r.from}" → "${r.to}"`, `Renamed "${r.from}" to "${r.to}"`) }; });
      toast('Renamed. Past records keep their wording.');
    }
    close();
  }
}

function move(from, to) {
  const r = write((st) => { const ok = M.moveItem(st, id, from, to); return ok ? { result: true, audit: audit(`Reordered ${listName}`, `"${M.listRows(st, id)[to].name}" moved to position ${to + 1}`, 'Reordered the list') } : { result: false }; });
  return r;
}

delegate(root, {
  add() { nameModal({ title: `Add a ${noun}`, okLabel: `Add ${noun}` }); },
  edit(i) { const r = M.listRows(getState(), id)[+i]; nameModal({ title: `Edit ${noun}`, value: r.name, okLabel: 'Save', index: +i }); },
  active(i) {
    const row = M.listRows(getState(), id)[+i];
    const on = row.active === false;
    const r = write((st) => { const res = M.setActive(st, id, +i, on); return res.error ? { result: res } : { result: res, audit: audit(`Turned ${on ? 'on' : 'off'} ${one}`, row.name, `Turned ${on ? 'on' : 'off'} "${row.name}"`) }; });
    if (r.error) toast(r.error);
    else toast(`"${row.name}" is ${on ? 'on' : 'off'}.${id === 'installer-shops' ? (on ? ' It is back in the checkout shop list.' : ' It is no longer in the checkout shop list.') : id === 'delivery-options' ? (on ? ' Customers can choose it at checkout.' : ' Customers see Coming soon.') : ''}`);
  },
  import() { openListImport(id); },
  export() { downloadText(`tyrewow-${id}.csv`, M.exportCsv(getState(), id)); },
  more() { shown = 1e9; render(); },
  grip() {}
});
// Keyboard reorder on the handle.
root.addEventListener('keydown', (e) => {
  const g = e.target.closest('.ml-grip');
  if (!g || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const i = +g.dataset.arg; const to = i + (e.key === 'ArrowUp' ? -1 : 1);
  if (move(i, to)) { const nb = root.querySelector(`.ml-grip[data-arg="${to}"]`); if (nb) nb.focus(); }
});
// Mouse drag and drop on rows.
root.addEventListener('dragstart', (e) => { const tr = e.target.closest && e.target.closest('tr[data-i]'); if (!tr) return; dragFrom = +tr.dataset.i; tr.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragFrom)); });
root.addEventListener('dragover', (e) => { const tr = e.target.closest && e.target.closest('tr[data-i]'); if (!tr || dragFrom < 0) return; e.preventDefault(); root.querySelectorAll('tr.drop').forEach((x) => x.classList.remove('drop')); tr.classList.add('drop'); });
root.addEventListener('drop', (e) => { const tr = e.target.closest && e.target.closest('tr[data-i]'); if (!tr || dragFrom < 0) return; e.preventDefault(); const to = +tr.dataset.i; const from = dragFrom; dragFrom = -1; if (from !== to) { move(from, to); toast('Order changed.'); } else render(); });
root.addEventListener('dragend', () => { dragFrom = -1; root.querySelectorAll('tr.drop,tr.dragging').forEach((x) => x.classList.remove('drop', 'dragging')); });
subscribe(render);
render();
