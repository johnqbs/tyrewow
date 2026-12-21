// Reference pages (F0, F1): documents for the client, not part of any portal. A slim bar on top links back to
// the demo launcher and between the two pages, and prints the page.
import { url, asset } from '../paths.js';
import { icon } from './icons.js';

export function renderReferenceShell({ route } = {}) {
  const bar = document.createElement('header');
  bar.className = 'ref-bar';
  const a = (href, label) => `<a href="${url(href)}"${route === href ? ' aria-current="page"' : ''}>${label}</a>`;
  bar.innerHTML = `<a class="skip" href="#main">Skip to content</a>
    <a class="ref-logo" href="${url('index.html')}" aria-label="Tyrewow demo launcher"><img src="${asset('logo-tyrewow.png')}" alt="" width="121" height="40"></a>
    <span class="ref-tag">Reference</span>
    <nav aria-label="Reference pages" class="ref-nav">${a('reference/workflow.html', 'Workflow and sign-off')}${a('reference/buying-flow.html', 'How customers buy')}${a('reference/emails.html', 'Emails and texts')}</nav>
    <span class="sp"></span>
    <button type="button" class="btn btn-ghost btn-sm" data-ref="print">${icon('print', 16)}Print</button>
    <a class="btn btn-ghost btn-sm" href="${url('index.html')}" data-demo-only>${icon('back', 16)}Demo launcher</a>`;
  document.body.insertBefore(bar, document.body.firstChild);
  bar.querySelector('[data-ref="print"]').addEventListener('click', () => window.print());
}
