// The demo bar: a small floating button on every page except the control page. It opens a panel with the way
// back to the control page, the signed-in person and a switch, the scenario step guide, the demo tools and the
// Outbox. While a scenario runs, its step guide ("Step 3 of 7: press Set aside", Back and Next) shows above the
// button. Pages with a sticky bottom bar set --demo-lift so all of it sits above that bar. Presentation mode
// hides the whole bar ([data-demo-only]).
import { url } from '../paths.js';
import { icon } from './icons.js';
import { esc, patch, session } from './dom.js';
import { getState, setPerson, now, subscribe } from '../store.js';
import { PORTALS } from '../portals.js';
import { dayTime } from './format.js';
import { toast } from './toast.js';
import { toolsMarkup, bindTools, pageContext, TOOLS_CSS } from '../demo/tools-ui.js';
import { running, goToStep, endScenario, onStepPage } from '../demo/run.js';
import { showMessage } from './email.js';

function peopleFor(key, s) {
  let list;
  if (key === 'admin' || key === 'driver') list = s.staff.map((u) => [u.id, `${u.name} (${u.role})`]);
  if (key === 'driver') list = list.concat([['signed-out', 'Signed out (sign-in screen)']]);
  else if (key === 'trade') list = s.tradeAccounts.filter((a) => a.status === 'Active').map((a) => [a.id, `${a.name} (${a.roles.join(', ')})`]);
  else {
    const seen = new Set();
    list = PORTALS.filter((p) => p.key === key).flatMap((p) => p.people).filter(([id]) => !seen.has(id) && seen.add(id));
  }
  // A scenario can sign in someone who is not on the usual list (S12 signs in Priya): show them too.
  const cur = s.persons[key];
  if (cur && !list.some(([id]) => id === cur)) {
    const c = key === 'site' ? s.customers.find((x) => x.id === cur) : null;
    list = list.concat([[cur, c ? `${c.first} ${c.last}` : cur]]);
  }
  return list;
}

const STYLE = `
  .demobar{position:fixed;right:16px;bottom:calc(16px + var(--demo-lift,0px));z-index:90;font-family:var(--font-body);display:flex;flex-direction:column;align-items:flex-end;gap:10px;max-width:calc(100vw - 32px)}
  body:not(.driver-body) #main:not(.frame-stage)::after{content:'';display:block;height:64px}
  body:not(.driver-body):has(.db-guide) #main:not(.frame-stage)::after{height:240px}
  body:has(.modal-back) .demobar,body:has(.drawer:not([hidden])) .demobar{display:none}
  .demobar .db-btn{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:999px;border:2px solid #FFFFFF;background:#6E4300;color:#FFFFFF;font:700 14px var(--font-body);cursor:pointer;box-shadow:0 8px 24px rgba(6,18,58,.35)}
  .demobar .db-panel{position:absolute;right:0;bottom:56px;width:min(calc(100vw - 32px),380px);max-height:min(76vh,720px);overflow:auto;background:#FFFFFF;border:1px solid var(--line);border-radius:14px;box-shadow:0 24px 60px rgba(6,18,58,.35);padding:16px;display:flex;flex-direction:column;gap:16px;color:var(--ink)}
  .demobar .db-sec{display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--line-soft);padding-top:14px}
  .demobar .db-msg{font-size:13px;border-top:1px solid var(--line-soft);padding-top:6px}
  .demobar .db-head{display:flex;justify-content:space-between;align-items:center;gap:8px}
  .demobar .db-lbl{font:700 12px var(--font-body);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
  .demobar .db-guide{width:min(calc(100vw - 32px),360px);background:#FFF8E6;border:2px solid #C28A2C;border-radius:14px;box-shadow:0 12px 32px rgba(6,18,58,.25);padding:12px 14px;display:flex;flex-direction:column;gap:8px;color:var(--ink)}
  .demobar .g-top{display:flex;align-items:center;gap:8px;font-size:13px;color:#6E4300;font-weight:700}
  .demobar .g-top .g-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .demobar .g-text{margin:0;font-size:14px;line-height:1.45}
  .demobar .g-nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .demobar .g-nav .sp{flex:1}
  .demobar .g-icon{appearance:none;border:0;background:transparent;color:#6E4300;min-width:32px;min-height:32px;border-radius:8px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font:700 13px var(--font-body)}
  .demobar .g-icon:hover{background:#FFEFCF}
  .demobar .g-pill{appearance:none;display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 14px;border-radius:999px;border:2px solid #C28A2C;background:#FFF8E6;color:#6E4300;font:700 13px var(--font-body);cursor:pointer;box-shadow:0 6px 18px rgba(6,18,58,.2)}
  .demobar .g-open{font-size:14px;font-weight:600}
  @media (max-width:479px){.demobar .db-guide{padding:10px 12px}.demobar .g-text{font-size:13.5px}}
  ${TOOLS_CSS}
`;

/** The step guide: on its own above the button, or inside the open panel. */
function guideMarkup(r, inPanel) {
  const { sc, n, step, page } = r;
  const last = n === sc.steps.length - 1;
  const away = page && !onStepPage(page);
  return `<div class="${inPanel ? '' : 'db-guide'}" ${inPanel ? '' : 'role="region" aria-label="Scenario step guide"'}>
    <div class="g-top"><span class="g-title">${esc(sc.id)} · ${esc(sc.title)}</span>
      ${inPanel ? '' : `<button type="button" class="g-icon" data-g="min" aria-label="Hide the step guide" title="Hide the step guide">${icon('chevdown', 18)}</button>`}</div>
    <p class="g-text"><strong>Step ${n + 1} of ${sc.steps.length}:</strong> ${esc(step.text)}</p>
    ${away ? `<button type="button" class="linkbtn g-open" data-g="open">Open this step's page</button>` : ''}
    <div class="g-nav">
      <button type="button" class="btn btn-ghost btn-sm" data-g="back"${n === 0 ? ' disabled' : ''}>${icon('back', 16)}Back</button>
      ${last ? `<button type="button" class="btn btn-primary btn-sm" data-g="end">${icon('check', 16)}Finish</button>`
        : `<button type="button" class="btn btn-primary btn-sm" data-g="next">Next${icon('next', 16)}</button>`}
      <span class="sp"></span>
      ${last ? '' : `<button type="button" class="linkbtn" data-g="end" style="font-size:13px">End scenario</button>`}
    </div>
  </div>`;
}

export function mountDemoBar(portalKey) {
  const root = document.createElement('div');
  root.className = 'demobar';
  root.setAttribute('data-demo-only', '');
  document.body.appendChild(root);
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.appendChild(style);

  let open = false;
  let min = !!session.get('db-guide-min', false);
  const ctx = () => pageContext('db', portalKey);

  function render() {
    const s = getState();
    const key = portalKey;
    const people = key ? peopleFor(key, s) : [];
    const cur = key ? s.persons[key] : null;
    const msgs = s.messages.slice(0, 3);
    const r = running(s);
    // Keep the focused control when re-rendering the open panel (a tool press re-renders it).
    patch(root, `
      ${r && !open ? (min ? `<button type="button" class="g-pill" data-g="max" aria-label="Show the step guide: ${esc(r.sc.id)}, step ${r.n + 1} of ${r.sc.steps.length}">${icon('play', 14)}${esc(r.sc.id)} · Step ${r.n + 1} of ${r.sc.steps.length}</button>` : guideMarkup(r, false)) : ''}
      <button type="button" class="db-btn" aria-expanded="${open}" aria-controls="db-panel">${icon('sliders', 18)}Demo</button>
      <div class="db-panel" id="db-panel" role="region" aria-label="Demo controls" ${open ? '' : 'hidden'}>
        <div class="db-head"><strong class="d" style="font-size:22px">Demo</strong><span class="badge b-amber">Not part of the product</span></div>
        <div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn btn-ghost btn-sm" href="${url('index.html')}">${icon('back', 16)}Back to the control page</a></div>
        <div class="mini">Demo clock: ${esc(dayTime(now()))}</div>
        ${key ? `<div class="db-sec"><label class="db-lbl" for="db-person">Signed in as</label>
          <select class="in" id="db-person">${people.map(([id, label]) => `<option value="${esc(id)}"${id === cur ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select></div>` : ''}
        <div class="db-sec"><div class="db-lbl">Scenario</div>
          ${r ? guideMarkup(r, true) : `<div class="mini">No scenario running. Start one on the <a href="${url('index.html#scenarios')}">control page</a>.</div>`}</div>
        <div class="db-sec"><div class="db-lbl">Demo tools</div>${open ? toolsMarkup(s, ctx()) : ''}</div>
        <div class="db-sec"><div class="db-lbl">Outbox (${s.messages.length})</div>
          ${msgs.length ? msgs.map((m) => `<div class="db-msg"><strong>${esc(m.channel)} to ${esc(m.to)}</strong> · <span class="mini">${esc(dayTime(m.at))}</span><br>${esc(m.subject || m.text)} <button type="button" class="linkbtn db-view" data-msg="${esc(m.id)}" aria-label="View ${esc(m.subject || 'message')}">View</button></div>`).join('') : '<div class="mini">No emails or texts yet.</div>'}
          <a href="${url('index.html#outbox')}">Open the Outbox</a></div>
      </div>`);
  }

  const go = (u) => { if (u) { if (u === location.href) location.reload(); else location.href = u; } else render(); };
  root.addEventListener('click', (e) => {
    if (e.target.closest('.db-btn')) { open = !open; render(); if (open) root.querySelector('.db-panel a').focus(); return; }
    const mv = e.target.closest('[data-msg]');
    if (mv) { const s = getState(); const x = s.messages.find((m) => m.id === mv.dataset.msg); if (x) showMessage(s, x, { at: dayTime(x.at) }); return; }
    const g = e.target.closest('[data-g]');
    if (!g || g.disabled) return;
    const r = running();
    const a = g.dataset.g;
    if (a === 'min' || a === 'max') { min = a === 'min'; session.set('db-guide-min', min); render(); const f = root.querySelector(min ? '[data-g="max"]' : '[data-g="min"]'); if (f) f.focus(); return; }
    if (!r) return;
    if (a === 'next') go(goToStep(r.n + 1));
    else if (a === 'back') go(goToStep(r.n - 1));
    else if (a === 'open') go(goToStep(r.n));
    else if (a === 'end') { endScenario(); toast(r.n === r.sc.steps.length - 1 ? `${r.sc.id} finished.` : `${r.sc.id} ended.`); render(); }
  });
  bindTools(root, ctx);
  root.addEventListener('change', (e) => {
    if (e.target.id === 'db-person') { setPerson(portalKey, e.target.value); location.reload(); }
  });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { open = false; render(); root.querySelector('.db-btn').focus(); } });
  render();
  subscribe(render);
  setInterval(() => { if (!open) return; const c = root.querySelector('.db-panel .mini'); if (c) c.textContent = 'Demo clock: ' + dayTime(now()); }, 15000);
}
