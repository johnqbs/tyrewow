// Driver app shell (A2): phone-first, big buttons fixed at the bottom of each screen.
// On wider screens it shows centred at 430 px inside a phone outline.
import { esc } from './dom.js';

export function renderDriverShell({ title = 'Sourcing run', sub = '' } = {}) {
  document.body.classList.add('driver-body');
  const main = document.getElementById('main');
  const phone = document.createElement('div');
  phone.className = 'phone';
  phone.innerHTML = `<div class="phone-head"><div><div class="d" id="phone-title">${esc(title)}</div><div class="sub" id="phone-sub">${esc(sub)}</div></div><div class="ph-r" id="phone-right"></div></div>`;
  main.replaceWith(phone);
  main.classList.add('phone-body');
  phone.appendChild(main);
  return phone;
}
