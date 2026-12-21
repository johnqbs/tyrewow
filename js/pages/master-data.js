// A13 Master data: the lists the rest of the system is built from. Each tile opens its own list in the one
// editor (A14, master-list.html?list=...); SKUs open Catalogue and templates open Settings and templates.
import { boot } from '../boot.js';
import { getState, subscribe } from '../store.js';
import { currentStaff, can } from '../ui/shell-admin.js';
import * as M from '../logic/masters.js';
import { esc, patch, delegate } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { openModal } from '../ui/modal.js';
import { downloadText } from '../ui/download.js';
import { openListImport } from '../ui/list-import.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
const n = (x) => Number(x).toLocaleString('en-NZ');

function tile(s, d) {
  const href = d.href || `admin/master-list.html?list=${d.id}`;
  const badge = d.locked ? `<span class="badge b-grey md-b">${icon('lock', 13)}Locked by policy</span>` : d.isNew ? '<span class="badge b-blue md-b">New</span>' : '';
  return `<a class="card md-tile" href="${url(href)}" aria-label="${esc(d.title)}, ${n(M.listCount(s, d.id))}. Open">
    <span class="md-top"><span class="ti">${icon(d.icon, 18)}</span>${badge}</span>
    <strong class="md-t">${esc(d.title)}</strong><span class="md-d">${esc(d.desc)}</span>
    <span class="md-f"><span class="d md-n">${n(M.listCount(s, d.id))}</span><span class="md-open">Open</span></span></a>`;
}

function render() {
  if (!allowed) return;
  const s = getState();
  const canX = can(currentStaff().role, 'master', 'C') || can(currentStaff().role, 'master', 'E');
  patch(root, `<div class="pg-head"><div><h1 class="d page-title">Master data</h1>
      <div class="pg-sub">The lists the rest of the system is built from. Change a list here and every screen follows, with no developer needed.</div></div></div>
    <div class="tipbox">${icon('info', 18)}<span><strong>One rule for every master list:</strong> deactivate, never delete, so old orders and tyre records keep their names. Every change is written to the Audit log.</span></div>
    ${M.MASTER_GROUPS.map(([g, title, sub]) => `<section class="md-grp" aria-labelledby="h-${g}"><div class="md-gh"><h2 class="d" id="h-${g}">${esc(title)}</h2><span>${esc(sub)}</span></div>
      <div class="md-grid">${M.MASTER_DEFS.filter((d) => d.group === g).map((d) => tile(s, d)).join('')}</div></section>`).join('')}
    <section class="card pad md-io" aria-label="Import or export any list"><span class="ti">${icon('upload', 20)}</span>
      <div class="t"><strong>Import or export any list</strong><div class="mini2">Upload a CSV, see what will change, then confirm. Errors are listed row by row. Needed for the large SKU lists.</div></div>
      <div class="acts">${canX ? `<button type="button" class="btn btn-primary btn-sm" data-action="import">${icon('upload', 16)}Import CSV</button>` : ''}<button type="button" class="btn btn-ghost btn-sm" data-action="export">${icon('download', 16)}Export CSV</button></div></section>`);
}

delegate(root, {
  import() { openListImport(); },
  export() {
    const lists = M.editorLists();
    const m = openModal({ title: 'Export CSV', sub: 'A CSV of one list, with its active flags. Made in the browser.',
      body: `<div class="fld"><label for="ex-list">List</label><select class="in" id="ex-list">${lists.map((d) => `<option value="${d.id}">${esc(d.title)}</option>`).join('')}</select></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Download CSV', cls: 'btn-primary', onClick: (close) => {
        const id = m.el.querySelector('#ex-list').value; downloadText(`tyrewow-${id}.csv`, M.exportCsv(getState(), id)); close();
      } }] });
  }
});
subscribe(render);
render();
