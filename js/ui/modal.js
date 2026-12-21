// Pop-ups: centred on desktop, bottom sheets on phones (CSS). They trap focus, close with Escape
// and return focus to the control that opened them.
import { icon } from './icons.js';
import { esc } from './dom.js';

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';

/**
 * openModal({ title, body (HTML string), actions: [{ label, cls, onClick(close) | href }], onClose,
 *             tone: '' | 'tint' | 'amber' | 'note' (a coloured header strip, as on Main-v8-2 and C3b),
 *             headIcon (HTML before the title), sub (text under the title), wide })
 * Returns { el, close, setActions }.
 */
export function openModal({ title, body = '', actions = [], onClose, labelId = 'm-title-' + Date.now(), tone = '', headIcon = '', sub = '', wide = false }) {
  const opener = document.activeElement;
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal${tone ? ' strip tone-' + tone : ''}${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="${labelId}">
    <div class="modal-head">${headIcon}<div class="modal-ht"><h2 class="modal-title" id="${labelId}">${esc(title)}</h2>${sub ? `<div class="modal-sub">${esc(sub)}</div>` : ''}</div>
    <button type="button" class="iconbtn" data-close aria-label="Close">${icon('close', 18)}</button></div>
    <div class="modal-body">${body}</div>
    <div class="modal-actions"${actions.length ? '' : ' hidden'}></div>
  </div>`;
  document.body.appendChild(back);
  document.body.style.overflow = 'hidden';
  const dlg = back.firstElementChild;
  const bar = dlg.querySelector('.modal-actions');
  function setActions(list) {
    actions = list;
    bar.hidden = !list.length;
    bar.innerHTML = list.map((a, i) => a.href
      ? `<a class="btn ${a.cls || 'btn-ghost'}" href="${esc(a.href)}" data-i="${i}">${a.html || esc(a.label)}</a>`
      : a.disabled ? `<span class="btn btn-dis" aria-disabled="true">${esc(a.label)}</span>`
      : `<button type="button" class="btn ${a.cls || 'btn-ghost'}" data-i="${i}">${a.html || esc(a.label)}</button>`).join('');
  }
  setActions(actions);

  function close() {
    back.remove();
    document.body.style.overflow = '';
    document.removeEventListener('keydown', onKey, true);
    if (onClose) onClose();
    if (opener && opener.focus) opener.focus();
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = Array.from(dlg.querySelectorAll(FOCUSABLE));
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  document.addEventListener('keydown', onKey, true);
  back.addEventListener('click', (e) => {
    if (e.target === back || e.target.closest('[data-close]')) { close(); return; }
    const b = e.target.closest('[data-i]');
    if (b) { const a = actions[+b.dataset.i]; if (a.href) return; if (a.onClick) a.onClick(close); else close(); }
  });
  (dlg.querySelector('.modal-actions .btn-primary') || dlg.querySelector(FOCUSABLE)).focus();
  return { el: dlg, close, setActions };
}

// A confirmation pop-up that resolves true or false.
export function confirmModal({ title, text, ok = 'OK', cancel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    openModal({
      title, body: `<p style="margin:0;font-size:15px;line-height:1.5;color:var(--muted)">${esc(text)}</p>`,
      actions: [
        { label: cancel, cls: 'btn-ghost', onClick: (c) => { done = true; c(); resolve(false); } },
        { label: ok, cls: danger ? 'btn-navy' : 'btn-primary', onClick: (c) => { done = true; c(); resolve(true); } }
      ],
      onClose: () => { if (!done) resolve(false); }
    });
  });
}
