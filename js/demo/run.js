// Running a scenario in the browser: Start loads its starting state and opens step 1; Back and Next sign in the
// people a step needs and open its page. The data and starting states are in js/demo/scenarios.js.
import { getState, write, resetWith } from '../store.js';
import { url } from '../paths.js';
import { scenarioById, applyScenario, moveToStep, stepPage } from './scenarios.js';

const demo = (what) => ({ audit: { portal: 'demo', who: 'Demo', where: 'Step guide', what }, demo: true });

/** The running scenario, its step and where that step opens, or null. */
export function running(s = getState()) {
  const sc = s.scenario && scenarioById(s.scenario.id);
  if (!sc) return null;
  const n = Math.min(s.scenario.step || 0, sc.steps.length - 1);
  return { sc, n, step: sc.steps[n], page: stepPage(s, sc.steps[n]) };
}

/** Loads the scenario's starting state and returns the URL of its first screen. */
export function startScenario(id) {
  const sc = scenarioById(id);
  resetWith((s, now) => { applyScenario(s, id, now); moveToStep(s, 0); }, `Scenario ${id} started: ${sc.title}`);
  return url(stepPage(getState(), sc.steps[0]));
}

/** Moves to step n. Returns the URL to open, or null when the step carries on on this page. */
export function goToStep(n) {
  const r = write((s) => {
    const st = moveToStep(s, n);
    return st ? Object.assign({ result: { page: stepPage(s, st), as: !!st.as } }, demo(`Step ${s.scenario.step + 1} of ${scenarioById(s.scenario.id).steps.length} (${s.scenario.id})`)) : { result: null };
  });
  if (!r) return null;
  return r.page ? url(r.page) : null;
}

export function endScenario() {
  write((s) => { const id = s.scenario && s.scenario.id; s.scenario = null; return demo(`Scenario ${id} ended`); });
}

/** True when this page is the step's page (same file and the same query values the step names). */
export function onStepPage(page) {
  if (!page) return true;
  const target = new URL(url(page), location.href);
  if (target.pathname.replace(/\/index\.html$/, '/') !== location.pathname.replace(/\/index\.html$/, '/')) return false;
  const here = new URLSearchParams(location.search);
  for (const [k, v] of target.searchParams) if (here.get(k) !== v) return false;
  return true;
}

/** The control page's Continue: the running step's page, or the last page an earlier step opened. */
export function continueUrl() {
  const r = running();
  if (!r) return null;
  goToStep(r.n);
  const s = getState();
  for (let k = r.n; k >= 0; k--) { const p = stepPage(s, r.sc.steps[k]); if (p) return url(p); }
  return null;
}
