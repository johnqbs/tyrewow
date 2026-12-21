// Hold timers on the cart, the tyre page and checkout: they count down to the cart's stored expiry time
// (demo clock). The visible m:ss changes every second; screen readers hear it at whole minutes only.
import { now, refresh } from '../store.js';
import { clock } from './format.js';

const minutesText = (left) => {
  const m = Math.ceil(left / 60000);
  return m > 0 ? `${m} ${m === 1 ? 'minute' : 'minutes'} left` : 'Your hold has run out';
};

/** Markup for "These exact tyres are held for you for 14:52" (C3). */
export function holdMarkup(until, label = 'These exact tyres are held for you for') {
  const left = until - now();
  return `<span data-hold-until="${until}">${label} <strong data-hold-clock aria-hidden="true">${clock(left)}</strong><span class="sr" data-hold-sr aria-live="polite" data-m="${Math.ceil(left / 60000)}">${minutesText(left)}</span></span>`;
}

let started = false;
export function startHoldTimers() {
  if (started) return;
  started = true;
  const tick = () => {
    const t = now();
    let expired = false;
    document.querySelectorAll('[data-hold-until]').forEach((el) => {
      const left = +el.dataset.holdUntil - t;
      const c = el.querySelector('[data-hold-clock]');
      if (c) c.textContent = clock(left);
      const sr = el.querySelector('[data-hold-sr]');
      const m = String(Math.ceil(left / 60000));
      if (sr && sr.dataset.m !== m) { sr.dataset.m = m; sr.textContent = minutesText(left); }
      if (left <= 0) expired = true;
    });
    if (expired) refresh(); // releases the tyres; pages re-render from the store
  };
  tick();
  setInterval(tick, 1000);
}
