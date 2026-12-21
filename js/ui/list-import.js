// "Import CSV" for master lists (A13, A14): choose a file (read in the browser, nothing is uploaded) or paste
// rows, see what will change, then confirm. Errors are listed row by row and block the import.
import { getState, write, now } from '../store.js';
import * as M from '../logic/masters.js';
import { esc } from './dom.js';
import { icon } from './icons.js';
import { openModal } from './modal.js';
import { toast } from './toast.js';
import { plural } from './format.js';

const importable = () => M.editorLists().filter((d) => !d.locked && !d.bound);

export function openListImport(listId = '') {
  const lists = importable();
  let id = lists.some((d) => d.id === listId) ? listId : '';
  let preview = null;
  const sample = (d) => d ? `Name,Active\n${M.listRows(getState(), d.id).slice(0, 2).map((r) => `${r.name},Yes`).join('\n')}\nA new ${d.noun},Yes` : '';
  const body = () => `<div class="u-form">
      ${listId ? '' : `<div class="fld"><label for="imp-list">List</label><select class="in" id="imp-list"><option value="">Choose a list</option>${lists.map((d) => `<option value="${d.id}"${d.id === id ? ' selected' : ''}>${esc(d.title)}</option>`).join('')}</select></div>`}
      <div class="fld"><label for="imp-text">Rows</label><textarea class="in imp-ta" id="imp-text" rows="6" spellcheck="false" placeholder="Name,Active">${esc(id ? sample(M.defOf(id)) : '')}</textarea>
        <span class="hint">One per line: the name, then Yes or No for Active (optional). A name already on the list is matched, not added twice.</span></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn btn-ghost btn-sm" id="imp-file-b">${icon('upload', 16)}Choose a CSV file</button><input type="file" id="imp-file" accept=".csv,text/csv,text/plain" hidden>
        <button type="button" class="btn btn-ghost btn-sm" id="imp-check">Check the rows</button></div>
      <div id="imp-res" aria-live="polite"></div></div>`;
  const m = openModal({ title: 'Import CSV', sub: 'Upload a CSV, see what will change, then confirm. Errors are listed row by row.', wide: true, body: body(),
    actions: [{ label: 'Cancel' }, { label: 'Import', disabled: true }] });
  const el = m.el;
  const res = el.querySelector('#imp-res');
  function check() {
    if (!id) { res.innerHTML = '<p class="err" style="margin:0">Choose a list first.</p>'; preview = null; setActs(); return; }
    preview = M.previewImport(getState(), id, el.querySelector('#imp-text').value);
    const p = preview;
    const lines = [p.add.length && `${plural(p.add.length, 'new item')} to add`, p.turnOn.length && `${p.turnOn.length} to turn on`, p.turnOff.length && `${p.turnOff.length} to turn off`, p.same && `${p.same} already the same`].filter(Boolean);
    res.innerHTML = p.errors.length
      ? `<div class="note note-red imp-err" role="alert">${icon('warn', 18)}<div><strong>Fix ${plural(p.errors.length, 'row')} first:</strong><ul>${p.errors.map((e) => `<li>${e.line ? `Row ${e.line}: ` : ''}${esc(e.msg)}</li>`).join('')}</ul></div></div>`
      : `<div class="note imp-ok">${icon('check', 18)}<div><strong>${lines.length ? esc(lines.join(', ')) + '.' : 'Nothing to change.'}</strong>${p.add.length ? `<div class="mini2">${esc(p.add.slice(0, 6).map((r) => r.name).join(', '))}${p.add.length > 6 ? ', …' : ''}</div>` : ''}</div></div>`;
    setActs();
  }
  function setActs() {
    const p = preview;
    const ok = p && !p.errors.length && (p.add.length + p.turnOn.length + p.turnOff.length) > 0;
    m.setActions([{ label: 'Cancel' }, ok ? { label: 'Confirm import', cls: 'btn-primary', onClick: (close) => {
      const d = M.defOf(id);
      const r = write((st) => { const out = M.applyImport(st, id, p, now());
        return { result: out, audit: { portal: 'admin', where: 'Master data', what: `Imported ${d.title.toLowerCase()} from a CSV`, detail: [out.added && `${out.added} added`, out.on && `${out.on} turned on`, out.off && `${out.off} turned off`].filter(Boolean).join(', '), ref: id } }; });
      close(); toast(`${d.title}: ${[r.added && `${r.added} added`, r.on && `${r.on} turned on`, r.off && `${r.off} turned off`].filter(Boolean).join(', ')}.`);
    } } : { label: 'Import', disabled: true }]);
  }
  el.addEventListener('change', (e) => {
    if (e.target.id === 'imp-list') { id = e.target.value; el.querySelector('#imp-text').value = id ? sample(M.defOf(id)) : ''; preview = null; res.innerHTML = ''; setActs(); }
    if (e.target.id === 'imp-file' && e.target.files[0]) {
      const r = new FileReader();
      r.onload = () => { el.querySelector('#imp-text').value = String(r.result || ''); check(); };
      r.readAsText(e.target.files[0]);
    }
  });
  el.addEventListener('input', (e) => { if (e.target.id === 'imp-text') { preview = null; res.innerHTML = ''; setActs(); } });
  el.addEventListener('click', (e) => {
    if (e.target.closest('#imp-file-b')) el.querySelector('#imp-file').click();
    if (e.target.closest('#imp-check')) check();
  });
}
