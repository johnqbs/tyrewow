// Admin shell (A1): dark sidebar with grouped navigation, white top bar with search,
// "Sample data" badge and bell. The signed-in staff member's role (A12) decides which items show.
import { url, asset } from '../paths.js';
import { icon } from './icons.js';
import { esc } from './dom.js';
import { getState } from '../store.js';
import { ADMIN_NAV } from '../routes.js';

export function currentStaff(s = getState()) {
  const u = s.staff.find((x) => x.id === s.persons.admin) || s.staff[0];
  const role = s.roles.find((r) => r.id === u.role);
  return { user: u, role };
}
export const can = (role, module, letter = 'V') => !!role && (role.perms[module] || '').includes(letter);

export function renderAdminShell({ active, module } = {}) {
  const s = getState();
  const { user, role } = currentStaff(s);
  const groups = ADMIN_NAV.map(([title, items]) => {
    const shown = items.filter(([, , mod]) => can(role, mod));
    if (!shown.length) return '';
    return (title ? `<div class="grp">${esc(title)}</div>` : '') + shown.map(([label, href, , ico]) =>
      `<a href="${url(href)}"${href === active ? ' aria-current="page"' : ''}>${icon(ico, 20)}<span class="lab">${esc(label)}</span></a>`).join('');
  }).join('');

  const main = document.getElementById('main');
  const wrap = document.createElement('div');
  wrap.className = 'admin';
  wrap.innerHTML = `<a class="skip" href="#main">Skip to content</a>
  <aside class="sb" id="admin-nav" aria-label="Admin">
    <img class="sb-logo" src="${asset('logo-tyrewow-on-dark.png')}" alt="Tyrewow" width="133" height="44">
    <nav aria-label="Admin sections" style="display:contents">${groups}</nav>
    <div class="me"><span class="av" aria-hidden="true">${esc(user.name.charAt(0))}</span><span class="who"><strong>${esc(user.name)}</strong>${esc(role.id)}</span></div>
  </aside>
  <div class="drawer-back" data-admin="close" hidden></div>
  <div class="admin-main">
    <div class="topbar">
      <button type="button" class="menu-btn admin-menu" data-admin="menu" aria-expanded="false" aria-controls="admin-nav" aria-label="Menu">${icon('menu', 22)}</button>
      <form class="search" role="search" data-admin="search">${icon('search', 20, 'style="color:#56627C"')}<input class="in" type="search" name="q" placeholder="Find a tyre serial, order or account" aria-label="Search"></form>
      <div class="right">
        <span class="badge b-grey" data-demo-only title="All people, tyres and amounts on this screen are sample data">Sample data</span>
        <span class="bell" role="img" aria-label="Notifications">${icon('bell', 20)}</span>
      </div>
    </div>
  </div>`;
  main.replaceWith(wrap);
  main.classList.add('admin-content');
  wrap.querySelector('.admin-main').appendChild(main);

  // Below 1024 px the sidebar is a drawer behind the menu button.
  const btn = wrap.querySelector('[data-admin="menu"]');
  const back = wrap.querySelector('[data-admin="close"]');
  const setOpen = (on) => { wrap.classList.toggle('menu-open', on); back.hidden = !on; btn.setAttribute('aria-expanded', String(on)); };
  btn.addEventListener('click', () => setOpen(!wrap.classList.contains('menu-open')));
  back.addEventListener('click', () => setOpen(false));
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape' && wrap.classList.contains('menu-open')) { setOpen(false); btn.focus(); } });

  // Search: an order number opens the order, a serial opens the tyre record, anything else searches the inventory.
  wrap.querySelector('[data-admin="search"]').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = e.target.q.value.trim();
    if (!v) return;
    const up = v.toUpperCase().replace(/\s+/g, '');
    if (/^(TW-)?1\d{4}$/.test(up) && s.orders.some((o) => o.id === (up.startsWith('TW-') ? up : 'TW-' + up))) location.href = url('admin/orders.html?id=' + (up.startsWith('TW-') ? up : 'TW-' + up));
    else if (s.tyres.some((t) => t.serial === up)) location.href = url('admin/inventory.html?serial=' + up);
    else {
      const acct = s.tradeAccounts.find((a) => a.name.toLowerCase().includes(v.toLowerCase()));
      location.href = acct ? url('admin/trade-accounts.html?id=' + acct.id) : url('admin/inventory.html?q=' + encodeURIComponent(v));
    }
  });

  // A role without this module sees a short explanation instead of the page.
  if (module && !can(role, module)) {
    main.innerHTML = role.id === 'Driver'
      ? `<div class="placeholder-box"><h1 class="d page-title">Driver app only</h1><p class="muted" style="margin:0">${esc(user.name)} has the Driver role, which opens the driver app only (A12).</p><p style="margin:0"><a class="btn btn-primary" href="${url('driver/index.html')}">Open the driver app</a></p></div>`
      : `<div class="placeholder-box"><h1 class="d page-title">Not part of your role</h1><p class="muted" style="margin:0">The ${esc(role.id)} role does not include this screen. An Owner can change this on Roles and permissions.</p><p style="margin:0"><a class="btn btn-ghost" href="${url('admin/index.html')}">Go to Today</a></p></div>`;
    // The page module still attaches its handlers to #page-root: keep an empty, hidden one.
    main.insertAdjacentHTML('beforeend', '<div id="page-root" hidden></div>');
    return false;
  }
  return true;
}
