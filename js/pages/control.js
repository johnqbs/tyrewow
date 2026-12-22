// Demo control page (index.html): portal tiles with a person picker, status and reset, the screen map and the Outbox.
import { getState, subscribe, setPerson, setOption, setSetting, resetDemo, now } from '../store.js';
import { PORTALS } from '../portals.js';
import { SCREENS, GROUPS } from '../routes.js';
import { url } from '../paths.js';
import { esc, delegate, patch } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { dayLong, time, dayTime } from '../ui/format.js';
import { confirmModal } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { SCENARIOS, SCENARIO_GROUPS, stepPage, scenarioById } from '../demo/scenarios.js';
import { startScenario, running, continueUrl, endScenario } from '../demo/run.js';
import { toolsMarkup, bindTools, pageContext, TOOLS_CSS } from '../demo/tools-ui.js';
import { showMessage } from '../ui/email.js';

// Milestones finished so far: their screens show as Built on the screen map.
const BUILT = 10;
const OPEN_ORDER_DONE = ['Fitted', 'Delivered', 'Cancelled', 'Refunded'];

function renderStatus(s) {
  const cartTyres = Object.values(s.carts).reduce((a, c) => a + c.serials.length, 0);
  const open = s.orders.filter((o) => !OPEN_ORDER_DONE.includes(o.status)).length;
  const toCollect = s.tyres.filter((t) => t.status === 'set-aside' || t.status === 'awaiting-provider').length;
  const stat = (label, value) => `<div class="card stat"><div class="lbl">${label}</div><div class="v">${value}</div></div>`;
  document.getElementById('status').innerHTML = `
    <div class="status-grid">
      <div class="card stat"><div class="lbl">Demo clock</div><div class="v" style="font-size:24px">${esc(time(now()))}</div><div class="mini">${esc(dayLong(now()))}</div></div>
      ${stat('Tyres in carts', cartTyres)}${stat('Open orders', open)}${stat('Tyres awaiting collection', toCollect)}
    </div>
    <div class="row" style="margin-top:14px">
      <button type="button" class="btn btn-navy btn-sm" data-action="reset">${icon('reset', 16)}Reset demo data</button>
      <a class="btn btn-ghost btn-sm" href="#tools">Open the demo tools</a>
    </div>`;
}

function renderPortals(s) {
  document.getElementById('portals').innerHTML = PORTALS.map((p) => {
    const cur = s.persons[p.key];
    const sel = p.people.some(([id]) => id === cur) ? cur : p.people[0][0];
    return `<div class="card ptile">
      <div class="code">${esc(p.code)}</div>
      <h3 class="d">${esc(p.name)}</h3>
      <p class="muted" style="margin:0">${esc(p.purpose)}</p>
      <div class="fld"><label for="who-${p.id}">Open as</label>
        <select class="in" id="who-${p.id}">${p.people.map(([id, label]) => `<option value="${esc(id)}"${id === sel ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select></div>
      <div class="acts">
        <button type="button" class="btn btn-primary btn-sm" data-action="open" data-arg="${p.id}">${icon('external', 16)}Open</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="phone" data-arg="${p.id}">${icon('phone', 16)}Open in phone frame</button>
      </div>
    </div>`;
  }).join('');
}

function renderMap() {
  document.getElementById('map').innerHTML = GROUPS.map(([key, title]) => {
    const rows = SCREENS.filter((x) => x.portal === key);
    if (!rows.length) return '';
    return `<div class="map-group"><h3 class="d">${esc(title)}</h3><div class="card hscroll"><table class="t">
      <thead><tr><th>Code</th><th>Screen</th><th>Scenarios</th><th>Status</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${esc(r.code)}</td><td><a href="${url(r.route)}">${esc(r.name)}</a></td>
        <td class="mini">${r.scenarios.length ? esc(r.scenarios.join(', ')) : '–'}</td>
        <td>${r.milestone <= BUILT ? '<span class="badge b-green">Built</span>' : `<span class="badge b-grey">Milestone ${r.milestone}</span>`}</td></tr>`).join('')}</tbody>
    </table></div></div>`;
  }).join('');
}

function renderOutbox(s) {
  const m = s.messages;
  document.getElementById('outbox').innerHTML = `<div class="card hscroll"><table class="t">
    <thead><tr><th>Time</th><th>To</th><th>Channel</th><th>Subject and text</th><th><span class="sr">Open</span></th></tr></thead>
    <tbody>${m.length ? m.map((x) => `<tr><td class="nw">${esc(dayTime(x.at))}</td><td>${esc(x.to)}</td><td>${esc(x.channel)}</td><td><strong>${esc(x.subject || '')}</strong><div class="mini">${esc(x.text)}</div></td>
      <td class="nw"><button type="button" class="btn btn-ghost btn-sm" data-action="msg" data-arg="${esc(x.id)}" aria-label="View ${esc(x.subject || 'message')}">${icon('eye', 16)}View</button></td></tr>`).join('')
      : '<tr><td colspan="5" class="muted">No emails or texts yet. They appear here when an order is placed or a provider is told to set a tyre aside.</td></tr>'}</tbody></table></div>`;
}

// Client choices on the canvas (BRIEF.md "Control page"): Home option B or A, C1b gallery or C1b-2 photo cards,
// prices from the A9 tread-depth rule or the flat $49 of Home v8.5.
const OPTIONS = [
  ['home', 'Home page', [['B', 'Option B: all tyres, quantity on each card (default)'], ['A', 'Option A: quantity asked in the search']]],
  ['photos', 'Tyre page photos', [['C1b', 'C1b: gallery of the tyre picked in Your tyres (changed 22 Dec)'], ['C1b-2', 'C1b-2: photo cards for every chosen tyre']]],
  ['prices', 'Used tyre prices', [['rule', 'By tread depth, from the A9 price rule (default)'], ['flat', 'Flat $49 + GST for every used tyre (Home v8.5)']]],
  // These two are business settings (A9 has the same switches), so they are stored in the settings.
  ['privateDelivery', 'Delivery to a private address', [['on', 'On: customers can choose To your address (default)'], ['off', 'Coming soon: only fitted at a partner shop']], 'setting'],
  ['afterpay', 'Afterpay', [['on', 'Shown at checkout (default)'], ['off', 'Hidden']], 'setting']
];
const optValue = (s, k, kind) => (kind === 'setting' ? (s.settings[k] !== false ? 'on' : 'off') : s.options[k]);
function renderOptions(s) {
  patch(document.getElementById('options'), `<div class="opt-grid">${OPTIONS.map(([k, label, opts, kind]) => `<fieldset class="opt"><legend class="lbl">${esc(label)}</legend>
    ${opts.map(([v, l]) => `<label class="opt-line"><input type="radio" id="opt-${k}-${esc(v)}" name="opt-${k}" value="${esc(v)}" data-option="${k}"${kind ? ` data-kind="${kind}"` : ''}${optValue(s, k, kind) === v ? ' checked' : ''}> <span>${esc(l)}</span></label>`).join('')}</fieldset>`).join('')}</div>`);
}

function renderScenarios(s) {
  const r = running(s);
  const banner = r ? `<div class="card pad sc-run" role="status">
      <div><div class="lbl">Running now</div><strong>${esc(r.sc.id)} · ${esc(r.sc.title)}</strong>
      <div class="mini">Step ${r.n + 1} of ${r.sc.steps.length}: ${esc(r.step.text)}</div></div>
      <div class="acts"><button type="button" class="btn btn-primary btn-sm" data-action="continue">${icon('play', 16)}Continue</button>
      <button type="button" class="btn btn-ghost btn-sm" data-action="end">End scenario</button></div></div>` : '';
  patch(document.getElementById('scenario-list'), banner + SCENARIO_GROUPS.map(([g, title]) => `<div class="sc-group"><h3 class="d">${esc(title)}</h3>
    <ul class="card sc-list">${SCENARIOS.filter((x) => x.group === g).map((x) => `<li class="sc-item${r && r.sc.id === x.id ? ' on' : ''}">
      <span class="sc-code">${esc(x.id)}</span>
      <div class="sc-main"><strong>${esc(x.title)}</strong><div class="mini">${esc(x.portals.join(', '))} · ${x.steps.length === 1 ? '1 step' : x.steps.length + ' steps'}</div></div>
      <div class="acts"><button type="button" class="btn btn-primary btn-sm" data-action="start" data-arg="${x.id}" aria-label="Start ${esc(x.id)}: ${esc(x.title)}">${icon('play', 16)}Start</button>
      <button type="button" class="btn btn-ghost btn-sm" data-action="start-phone" data-arg="${x.id}" aria-label="Start ${esc(x.id)} in the phone frame">${icon('phone', 16)}<span class="hide-phone">In phone frame</span></button></div>
    </li>`).join('')}</ul></div>`).join(''));
}

function renderDevice() {
  const groups = GROUPS.map(([key, title]) => { const rows = SCREENS.filter((x) => x.portal === key); return rows.length ? `<optgroup label="${esc(title)}">${rows.map((r) => `<option value="${esc(r.route)}">${esc(r.code)} · ${esc(r.name)}</option>`).join('')}</optgroup>` : ''; }).join('');
  document.getElementById('device-preview').innerHTML = `<div class="dp">
    <div class="fld" style="flex:1 1 320px"><label for="dp-page">Screen</label><select class="in" id="dp-page">${groups}</select></div>
    <div class="acts">
      <button type="button" class="btn btn-ghost btn-sm" data-action="dp" data-arg="desktop">${icon('desktop', 16)}Desktop</button>
      <button type="button" class="btn btn-ghost btn-sm" data-action="dp" data-arg="820">${icon('tablet', 16)}Tablet 820 px</button>
      <button type="button" class="btn btn-primary btn-sm" data-action="dp" data-arg="390">${icon('phone', 16)}Phone 390 px</button>
    </div></div>`;
}

const toolsCtx = () => pageContext('cp', 'site');
function renderTools(s) { patch(document.getElementById('tools-panel'), toolsMarkup(s, toolsCtx())); }

// Inside the online preview the prototype runs in a sandboxed frame, where a new tab cannot open it (the viewer
// sends the tab to a page that refuses to load). There it opens in this frame; "Back to the control page" is in
// the Demo menu on every page.
function inFrame() { try { return window.self !== window.top; } catch (e) { return true; } }
function openTab(target) {
  if (inFrame()) { location.href = target; return; }
  const w = window.open(target, '_blank');
  if (w) w.opener = null; else location.href = target;
}

function render() {
  const s = getState();
  renderStatus(s);
  renderScenarios(s);
  renderTools(s);
  renderOptions(s);
  renderPortals(s);
  renderOutbox(s);
  document.getElementById('presentation').checked = !!s.options.presentation;
}

function openPortal(id, frame) {
  const p = PORTALS.find((x) => x.id === id);
  const who = document.getElementById('who-' + id).value;
  setPerson(p.key, who);
  const target = url(p.opens);
  if (frame) location.href = url('frame.html') + '?w=390&src=' + encodeURIComponent(p.opens);
  else {
    openTab(target);
  }
}

delegate(document.body, {
  open: (id) => openPortal(id, false),
  phone: (id) => openPortal(id, true),
  start: (id) => { location.href = startScenario(id); },
  'start-phone': (id) => { startScenario(id); location.href = url('frame.html') + '?w=390&src=' + encodeURIComponent(stepPage(getState(), scenarioById(id).steps[0])); },
  continue: () => { const u = continueUrl(); if (u) location.href = u; },
  end: () => { endScenario(); toast('Scenario ended. The demo data stays as it is.'); },
  dp: (w) => {
    const page = document.getElementById('dp-page').value;
    if (w === 'desktop') openTab(url(page));
    else location.href = url('frame.html') + '?w=' + w + '&src=' + encodeURIComponent(page);
  },
  msg: (id) => { const s = getState(); const x = s.messages.find((m) => m.id === id); if (x) showMessage(s, x, { at: dayTime(x.at) }); },
  reset: async () => {
    const ok = await confirmModal({ title: 'Reset demo data?', text: 'Orders, carts, messages and every change made in the demo go back to the sample data.', ok: 'Reset demo data', danger: true });
    if (ok) { resetDemo(); toast('Demo data reset to the sample data.'); }
  }
});
document.getElementById('presentation').addEventListener('change', (e) => setOption('presentation', e.target.checked));
document.getElementById('options').addEventListener('change', (e) => { const r = e.target.closest('[data-option]'); if (r) { if (r.dataset.kind === 'setting') setSetting(r.dataset.option, r.value === 'on', OPTIONS.find((o) => o[0] === r.dataset.option)[1]); else setOption(r.dataset.option, r.value); toast('Option saved. Open pages follow it now.'); } });

const st = document.createElement('style');
st.textContent = TOOLS_CSS;
document.head.appendChild(st);
bindTools(document.getElementById('tools-panel'), toolsCtx);
renderMap();
renderDevice();
render();
subscribe(render);
setInterval(() => renderStatus(getState()), 30000);
