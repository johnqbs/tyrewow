// Small helpers for building HTML strings safely and wiring events.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ESC[c]);

// Tagged template: interpolated values are escaped unless wrapped with raw().
export function html(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => { out += show(v) + strings[i + 1]; });
  return new Raw(out);
}
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(String(s));
function show(v) {
  if (v == null || v === false) return '';
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(show).join('');
  return esc(v);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// One delegated listener per root: <button data-action="name" data-arg="..."> calls handlers.name(arg, el, event).
export function delegate(root, handlers, type = 'click') {
  root.addEventListener(type, (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || !root.contains(el)) return;
    const fn = handlers[el.dataset.action];
    if (!fn) return;
    if (el.getAttribute('aria-disabled') === 'true') { e.preventDefault(); return; }
    fn(el.dataset.arg, el, e);
  });
}

// Re-render a region without losing the keyboard focus: the focused control is found again by its
// data-action and data-arg (or id) and focused without scrolling.
export function patch(root, markup) {
  const a = document.activeElement;
  let key = null;
  if (a && root.contains(a) && a !== root) {
    if (a.id) key = '#' + CSS.escape(a.id);
    else if (a.dataset.action) key = `[data-action="${CSS.escape(a.dataset.action)}"]` + (a.dataset.arg != null ? `[data-arg="${CSS.escape(a.dataset.arg)}"]` : '');
    else if (a.dataset.tool || a.dataset.g) key = (a.dataset.tool ? `[data-tool="${CSS.escape(a.dataset.tool)}"]` : `[data-g="${CSS.escape(a.dataset.g)}"]`) + (a.dataset.arg != null ? `[data-arg="${CSS.escape(a.dataset.arg)}"]` : '');
  }
  root.innerHTML = String(markup);
  if (key) { const el = root.querySelector(key); if (el) el.focus({ preventScroll: true }); }
}

// UI state that should survive a refresh of this tab (sessionStorage, with a memory fallback).
const mem = {};
export const session = {
  get(k, d = null) { try { const v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { mem[k] = v; } }
};

// Show or clear one field's error in place, without re-rendering the form: re-rendering on focusout would
// replace the button that the person is pressing, and the press would be lost.
export function syncFieldError(k, msg) {
  const input = document.getElementById('f-' + k);
  if (!input) return;
  const fld = input.closest('.fld') || input.parentElement;
  let span = document.getElementById('e-' + k);
  if (msg) {
    if (!span) { span = document.createElement('span'); span.className = 'err'; span.id = 'e-' + k; fld.appendChild(span); }
    span.textContent = msg;
    input.setAttribute('aria-invalid', 'true');
  } else {
    if (span) span.remove();
    input.removeAttribute('aria-invalid');
  }
  const desc = [document.getElementById('h-' + k) ? 'h-' + k : '', msg ? 'e-' + k : ''].filter(Boolean).join(' ');
  if (desc) input.setAttribute('aria-describedby', desc); else input.removeAttribute('aria-describedby');
}
