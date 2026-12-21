// A16 Audit log: read only. Nobody can edit or delete it, including the Owner. Every admin, provider, driver
// and installer action in the prototype adds an entry here (store.write). Filter by area, user, date or search.
import { boot } from '../boot.js';
import { getState, subscribe, now } from '../store.js';
import { currentStaff, can } from '../ui/shell-admin.js';
import * as A from '../logic/audit.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { dateShort, time } from '../ui/format.js';
import { downloadText } from '../ui/download.js';
import { toast } from '../ui/toast.js';

const { allowed } = boot();
const qs = new URLSearchParams(location.search);
const root = document.getElementById('page-root');
const f = Object.assign({ cat: 'all', who: 'anyone', date: '7', q: '', demo: false }, session.get('a16-f', {}));
if (A.CATEGORIES.some(([k]) => k === qs.get('cat'))) f.cat = qs.get('cat');
if (qs.get('q')) f.q = qs.get('q');
let shown = 50;
const keep = () => session.set('a16-f', f);
const when = (ms) => `${dateShort(ms)}, ${time(ms)}`;

function tableHtml(s) {
  const rows = A.auditRows(s, Object.assign({ now: now() }, f));
  const list = rows.slice(0, shown);
  return `<div class="hscroll"><table class="t tstack al-table"><thead><tr><th>When</th><th>Who</th><th>Where</th><th>What happened</th><th>Detail</th></tr></thead><tbody>
    ${list.map((a) => `<tr${a.demo ? ' class="demo-row"' : ''}><td class="al-when">${esc(when(a.at))}</td>
      <td class="al-who"><strong>${esc(a.who)}</strong>${A.PORTAL_SUB[a.portal] ? `<span class="mini2">${esc(A.PORTAL_SUB[a.portal])}</span>` : ''}</td>
      <td><span class="badge b-blue">${esc(A.whereLabel(a.where) || 'Admin')}</span></td>
      <td class="full al-what">${esc(a.what)}</td><td class="full al-det">${esc(a.detail || '')}</td></tr>`).join('')
      || `<tr><td colspan="5" class="muted" style="padding:22px 16px">Nothing matches these filters.${f.date !== 'all' ? ' <button type="button" class="linkbtn" style="min-height:0" data-action="alltime">Show all time</button>' : ''}</td></tr>`}
    </tbody></table></div>
    <div class="cardf al-foot"><span>${rows.length === 1 ? '1 entry' : rows.length + ' entries'}${rows.length > shown ? `, showing the newest ${shown}` : ''}.</span>${rows.length > shown ? '<button type="button" class="linkbtn" style="min-height:0" data-action="more">Show more</button>' : ''}</div>`;
}

function render() {
  if (!allowed) return;
  const s = getState();
  patch(root, `<div class="pg-head"><div><h1 class="d page-title">Audit log</h1><div class="pg-sub">A permanent record of changes to prices, stock, accounts, users and settings.</div></div></div>
    <div class="tipbox">${icon('lock', 18)}<span><strong>Read only.</strong> Nobody can edit or delete this log, including the Owner. It records who did what and when, for traceability and compliance. How long it is kept is [TBC].</span></div>
    <section class="card" aria-label="Audit entries"><div class="al-tools">
      <div class="chiprow" role="group" aria-label="Area">${A.CATEGORIES.map(([k, l]) => `<button type="button" class="chip${f.cat === k ? ' on' : ''}" aria-pressed="${f.cat === k}" data-action="cat" data-arg="${k}">${esc(l)}</button>`).join('')}</div>
      <div class="al-row"><div class="fld"><label for="al-who">User</label><select class="in" id="al-who">${A.whoOptions(s).map(([v, l]) => `<option value="${esc(v)}"${f.who === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="fld"><label for="al-date">Date</label><select class="in" id="al-date">${A.DATES.map(([v, l]) => `<option value="${v}"${f.date === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="fld al-q"><label for="al-q">Find a serial, order or account</label><input class="in" id="al-q" type="search" value="${esc(f.q)}" autocomplete="off"></div>
        ${can(currentStaff().role, 'audit', 'X') || can(currentStaff().role, 'audit', 'V') ? `<button type="button" class="btn btn-ghost btn-sm al-x" data-action="export">${icon('download', 16)}Export CSV</button>` : ''}</div>
      <label class="al-demo" data-demo-only><input type="checkbox" id="al-demo"${f.demo ? ' checked' : ''}> Include demo tool actions (control page, demo bar, clock)</label></div>
      <div id="al-table">${tableHtml(s)}</div></section>`);
}
const updateTable = () => { const el = document.getElementById('al-table'); if (el) patch(el, tableHtml(getState())); };

delegate(root, {
  cat(k) { f.cat = k; keep(); render(); },
  more() { shown += 50; updateTable(); },
  alltime() { f.date = 'all'; keep(); render(); },
  export() {
    const rows = A.auditRows(getState(), Object.assign({ now: now() }, f));
    downloadText('tyrewow-audit-log.csv', A.auditCsv(rows, when));
    toast(`Exported ${rows.length === 1 ? '1 entry' : rows.length + ' entries'}.`);
  }
});
root.addEventListener('change', (e) => {
  if (e.target.id === 'al-who') { f.who = e.target.value; keep(); updateTable(); }
  if (e.target.id === 'al-date') { f.date = e.target.value; keep(); updateTable(); }
  if (e.target.id === 'al-demo') { f.demo = e.target.checked; keep(); updateTable(); }
});
root.addEventListener('input', (e) => { if (e.target.id === 'al-q') { f.q = e.target.value; keep(); updateTable(); } });
subscribe(updateTable);
render();
