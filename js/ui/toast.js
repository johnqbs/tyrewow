// Short notices, for example after a demo tool runs. Announced politely to screen readers.
let box;
export function toast(text, ms = 3800) {
  if (!box) {
    box = document.createElement('div');
    box.className = 'toasts';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    document.body.appendChild(box);
  }
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  box.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

/**
 * "Product added to cart" (client review, 23 Dec): a richer toast on the shop page, shown for `ms`, with a bar
 * that runs down while the tyre page gets ready; then `then()` runs (it opens the tyre page). "View now" opens
 * it at once. Reduced motion: no slide or running bar, same timing.
 */
export function cartToast({ title = 'Product added to cart', name, meta, img = '', href, ms = 1800, then }) {
  document.querySelectorAll('.ctoast').forEach((x) => x.remove());
  const t = document.createElement('div');
  t.className = 'ctoast';
  t.setAttribute('role', 'status');
  t.setAttribute('aria-live', 'polite');
  t.innerHTML = `<div class="ct-body">
      <span class="ct-img">${img}<span class="ct-tick" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></span>
      <span class="ct-txt"><strong class="ct-title">${title}</strong><span class="ct-name">${name}</span><span class="ct-meta">${meta}</span></span>
    </div>
    <a class="ct-foot" href="${href}"><span class="ct-wait">Opening the tyre page…</span><span class="ct-go">View now<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></a>
    <span class="ct-bar" aria-hidden="true"><span style="animation-duration:${ms}ms"></span></span>`;
  document.body.appendChild(t);
  const timer = setTimeout(() => { if (then) then(); }, ms);
  t.querySelector('.ct-foot').addEventListener('click', () => clearTimeout(timer));
  return t;
}
