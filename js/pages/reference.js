// Reference pages F0 (workflow map and sign-off) and F1 (how customers choose and buy tyres). The content is the
// boards' own markup; screen codes link to the screens. On F0, Agree or Change and the comments are kept with the
// demo data (Reset clears them) and can be downloaded as a CSV for the requirements document.
import { boot } from '../boot.js';
import { getState, write } from '../store.js';
import { downloadText } from '../ui/download.js';
import { icon } from '../ui/icons.js';

boot();
const doc = document.getElementById('ref');
const table = doc && doc.querySelector('.ans-g') ? doc.querySelector('.ans-g').closest('table') : null;

if (table) {
  const rows = [...table.tBodies[0].rows];
  const answers = () => getState().signoff || {};
  const paint = () => {
    const a = answers();
    table.querySelectorAll('input[type="radio"]').forEach((r) => {
      const on = (a[r.dataset.q] || {}).answer === r.value;
      r.checked = on;
      r.nextElementSibling.classList.toggle('on', on);
      r.nextElementSibling.innerHTML = on ? icon('check', 14, 'style="color:#FFFFFF"') : '';
    });
    table.querySelectorAll('input.cmt').forEach((c) => { if (document.activeElement !== c) c.value = (a[c.dataset.c] || {}).comment || ''; });
    const n = Object.values(a).filter((x) => x.answer).length;
    count.textContent = `${n} of ${rows.length} answered`;
  };
  const save = (q, patch) => write((s) => { s.signoff = s.signoff || {}; s.signoff[q] = Object.assign({}, s.signoff[q], patch); return {}; });
  const bar = document.createElement('div');
  bar.className = 'ref-ans';
  bar.innerHTML = `<span class="c" aria-live="polite"></span><button type="button" class="btn btn-ghost btn-sm" data-x="csv">${icon('download', 16)}Download answers (CSV)</button>`;
  table.closest('.card').after(bar);
  const count = bar.querySelector('.c');
  table.addEventListener('change', (e) => { if (e.target.dataset.q) { save(e.target.dataset.q, { answer: e.target.value }); paint(); } });
  let t = null;
  table.addEventListener('input', (e) => { if (e.target.dataset.c) { const q = e.target.dataset.c, v = e.target.value; clearTimeout(t); t = setTimeout(() => save(q, { comment: v }), 400); } });
  bar.addEventListener('click', (e) => {
    if (!e.target.closest('[data-x="csv"]')) return;
    const a = answers();
    const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const csv = ['#,Decision,Screens,Answer,Comment'].concat(rows.map((r, i) => {
      const x = a[i + 1] || {};
      return [i + 1, r.cells[1].textContent, r.cells[3].textContent, x.answer ? (x.answer === 'agree' ? 'Agree' : 'Change') : '', x.comment || ''].map(q).join(',');
    })).join('\n') + '\n';
    downloadText('tyrewow-decisions.csv', csv);
  });
  paint();
  window.addEventListener('storage', paint);
}
