// Printable sheets (pick lists, collection lists, run sheets, serial tags): shown in a pop-up first, so the
// demo works where the browser blocks printing, then printed on their own with the rest of the page hidden.
import { openModal } from './modal.js';
import { icon } from './icons.js';

export function printSheet(title, html) {
  openModal({
    title, wide: true,
    body: `<div class="print-doc">${html}</div>`,
    actions: [
      { label: 'Close', cls: 'btn-ghost' },
      { label: 'Print', html: icon('print', 16) + 'Print', cls: 'btn-primary', onClick: () => {
        let area = document.getElementById('print-area');
        if (!area) { area = document.createElement('div'); area.id = 'print-area'; document.body.appendChild(area); }
        area.innerHTML = `<h1 class="d">${title}</h1>${html}`;
        document.body.classList.add('printing');
        const done = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
        window.addEventListener('afterprint', done);
        try { window.print(); } catch (e) { /* printing blocked in this preview */ }
        setTimeout(done, 1000);
      } }
    ]
  });
}
