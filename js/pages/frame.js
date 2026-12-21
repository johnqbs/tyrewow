// Device preview: shows a prototype page in a phone (390 px) or tablet (820 px) frame, with a field to change pages.
const q = new URLSearchParams(location.search);
let w = q.get('w') === '820' ? 820 : 390;
let src = q.get('src') || 'site/index.html';
const view = document.getElementById('view');
const device = document.getElementById('device');
const field = document.getElementById('src');

function apply() {
  view.width = w;
  view.height = w === 390 ? 844 : 1180;
  view.style.width = w + 'px';
  view.style.height = (w === 390 ? 844 : 1180) + 'px';
  device.classList.toggle('tablet', w === 820);
  if (view.dataset.src !== src) { view.src = src; view.dataset.src = src; }
  field.value = src;
  document.querySelectorAll('[data-w]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.w === w)));
  history.replaceState(null, '', '?w=' + w + '&src=' + encodeURIComponent(src));
}
document.querySelectorAll('[data-w]').forEach((b) => b.addEventListener('click', () => { w = +b.dataset.w; apply(); }));
document.getElementById('go').addEventListener('submit', (e) => { e.preventDefault(); src = field.value.trim().replace(/^\//, '') || 'site/index.html'; apply(); });
// Keep the URL field in step when links are followed inside the frame.
view.addEventListener('load', () => {
  try {
    const p = view.contentWindow.location;
    const base = new URL('.', location.href).href;
    if (p.href.startsWith(base)) { src = p.href.slice(base.length); field.value = src; history.replaceState(null, '', '?w=' + w + '&src=' + encodeURIComponent(src)); view.dataset.src = src; }
  } catch (e) { /* another origin: leave the field as it is */ }
});
apply();
