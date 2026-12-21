// A9 Pricing, Deals and rules: each business rule is a setting. Edits are kept as a draft in this tab until
// "Save changes"; saving writes every change to the Audit log and applies it across the prototype at once
// (the website, trade portal and driver app read the same settings). Roles without Edit see the values only.
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { currentStaff, can } from '../ui/shell-admin.js';
import * as R from '../logic/rules.js';
import { esc, patch, delegate, session, syncFieldError } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/toast.js';
import { switchBtn } from '../ui/switch.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
const KEY = 'a9-draft';
let draft = session.get(KEY, null) || R.draftFrom(getState().settings);
let errs = {};
let group = session.get('a9-group', '15 inch passenger');
const editable = () => can(currentStaff().role, 'rules', 'E');
const keep = () => session.set(KEY, draft);
const tbc = (on) => (on ? ' <span class="badge b-amber tbc">To confirm</span>' : '');
const dis = () => (editable() ? '' : ' disabled');

function numRow(f) {
  const id = 'f-' + f.key;
  const e = errs[f.key];
  const help = f.help.replace('{holdMinutes}', esc(draft.holdMinutes || '15'));
  const desc = [help ? `h-${f.key}` : '', e ? `e-${f.key}` : ''].filter(Boolean).join(' ');
  return `<div class="rrow"><div class="t"><label for="${id}">${esc(f.label)}</label>${tbc(f.tbc)}${help ? `<div class="h" id="h-${f.key}">${esc(help)}</div>` : ''}</div>
    <div class="v"><div><input class="in" id="${id}" name="${f.key}" type="text" inputmode="${f.int ? 'numeric' : 'decimal'}" value="${esc(draft[f.key])}"${e ? ' aria-invalid="true"' : ''}${desc ? ` aria-describedby="${desc}"` : ''}${dis()}>${e ? `<span class="err" id="e-${f.key}">${esc(e)}</span>` : ''}</div>
      <span class="u">${esc(f.unit === 'tyre' || f.unit === 'work day' ? (+draft[f.key] === 1 ? f.unit : f.units) : f.unit)}</span></div></div>`;
}
function choiceRow(k) {
  const c = R.CHOICES[k];
  return `<div class="rrow col"><div><span class="lab" id="l-${k}">${esc(c.label)}</span>${tbc(c.tbc)}${c.help ? `<div class="h">${esc(c.help)}</div>` : ''}</div>
    <div class="seg" role="group" aria-labelledby="l-${k}" style="align-self:flex-start">${c.options.map(([v, l]) => `<button type="button" class="${draft[k] === v ? 'on' : ''}" aria-pressed="${draft[k] === v}" data-action="choose" data-arg="${k}:${v}"${dis()}>${esc(l)}</button>`).join('')}</div></div>`;
}
function switchRowA9(k) {
  const sw = R.SWITCHES[k];
  return `<div class="rrow">${editable() ? switchBtn(draft[k], 'toggle', k, sw.label) : `<button type="button" class="sw" role="switch" aria-checked="${draft[k]}" aria-label="${esc(sw.label)}" disabled><span class="trk" aria-hidden="true"></span></button>`}
    <div class="t"><strong>${esc(sw.label)}</strong><div class="h">${esc(sw.help)}</div></div>${sw.tbc ? '<span class="badge b-amber tbc" style="align-self:flex-start">To confirm</span>' : ''}</div>`;
}
const lockRow = (title, sub) => `<div class="rrow"><span class="ico-l">${icon('lock', 18)}</span><div class="t"><strong>${esc(title)}</strong><div class="h">${esc(sub)}</div></div><span class="badge b-grey" style="align-self:flex-start">Locked</span></div>`;
const card = (title, sub, body) => `<section class="card pad rcard" aria-label="${esc(title)}"><h2 class="d">${esc(title)}</h2><div class="rsub">${esc(sub)}</div><div style="margin-top:6px">${body}</div></section>`;

function bandsHtml(s) {
  return `<div class="grpsel"><div class="fld"><label for="a9g">Size group</label><select class="in" id="a9g">${R.SIZE_GROUPS.map((g) => `<option${g === group ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select></div>
      <span class="m">${R.SIZE_GROUPS.length} size groups set up</span></div>
    <div class="bands"><table><thead><tr><th>Tread depth</th><th class="r">Retail (excl. GST)</th><th class="r">Trade (excl. GST)</th></tr></thead><tbody>
      ${s.settings.priceBands.map((b, i) => `<tr><td>${esc(b.label)}</td>${['retail', 'trade'].map((w) => { const k = `bands.${i}.${w}`; const e = errs[k];
        return `<td class="r"><input class="in" type="text" inputmode="decimal" id="f-${k}" name="${k}" value="${esc(draft.bands[i][w])}" aria-label="${w === 'retail' ? 'Retail' : 'Trade'} ${esc(b.label)}"${e ? ` aria-invalid="true" aria-describedby="e-${k}"` : ''}${dis()}>${e ? `<span class="err" id="e-${k}">${esc(e)}</span>` : ''}</td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div>
    <div class="rnote">Sample prices. Grades do not set the price. New tyres are priced per model. Staff can override one tyre on Receiving and grading (A3). A new price applies to new holds only: tyres already in a cart keep the price the customer saw.</div>
    ${s.options.prices === 'flat' ? `<div class="note" style="margin-top:12px" data-demo-only>${icon('info', 18)}<span>The control page has prices set to flat ($49 used, $59 new), so these bands do not change the shop until prices are set back to the price rule.</span></div>` : ''}`;
}

function dirtyHtml(s) {
  const changes = R.rulesDiff(s.settings, draft);
  const n = changes.length;
  if (!n || !editable()) return '';
  return `<div class="a9-dirty" role="status">${icon('info', 18)}<span>${n === 1 ? '1 unsaved change' : n + ' unsaved changes'}: ${esc(changes.slice(0, 2).map((c) => c.text).join('; '))}${n > 2 ? '; …' : ''}</span><span class="sp"></span>
    <button type="button" class="btn btn-ghost btn-sm" data-action="discard">Discard</button><button type="button" class="btn btn-primary btn-sm" data-action="save">${icon('check', 16)}Save changes</button></div>`;
}
const updateDirty = () => { const el = document.getElementById('a9-dirty'); if (el) patch(el, dirtyHtml(getState())); };

function render() {
  const s = getState();
  if (!allowed) return;
  patch(root, `<div class="pg-head"><div><h1 class="d page-title">Pricing, Deals and rules</h1>
      <div class="pg-sub">The business rules in one place, so they can be changed without a developer. Each one is a setting, not hard-wired. Changes are written to the Audit log.</div></div>
      ${editable() ? `<div class="acts"><button type="button" class="btn btn-primary btn-sm" data-action="save">${icon('check', 16)}Save changes</button></div>` : ''}</div>
    ${!editable() ? `<div class="note ro-note">${icon('lock', 18)}<span>Your role (${esc(currentStaff().role.id)}) can look at these rules but not change them.</span></div>` : ''}
    <div id="a9-dirty">${dirtyHtml(s)}</div>
    <div class="cols2"><div class="c">
      ${card('Orders, holds and payment', 'Protects stock while people pay. The server checks these at Add to cart, at checkout and at payment.', R.NUMBER_FIELDS.orders.map(numRow).join(''))}
      ${card('Matching tyres', 'One rule picks the tyres on the home card, the tyre page and at Add to cart, so the price never changes between steps.',
        lockRow('Same size and same tread pattern', 'Width, profile and rim, and Asymmetric, Directional or Non-directional.') + switchRowA9('matchRating') + choiceRow('pickRule') + R.NUMBER_FIELDS.matching.map(numRow).join(''))}
      ${card('Listing rules', 'A tyre cannot be set Available until it passes these checks, at the base or at a provider site.',
        R.NUMBER_FIELDS.listing.map(numRow).join('') + lockRow('All 4 photos', 'Whole tyre, side wall, tread and date stamp, on the grey mat. Location data is removed from photos on upload.')
        + lockRow('Complete catalogue model', 'Brand, model, size, load and speed rating and tread pattern.') + lockRow('Owner and location recorded', 'Tyrewow or consignment, and the base or a provider site and bay.'))}
    </div><div class="c">
      ${card('Price rule', 'Each used tyre is priced when it is graded, from its size group and measured tread depth. Shown as price + GST (15%).', bandsHtml(s))}
      ${card('Providers and payouts', 'For tyres kept at a provider site or held on consignment. Changes apply to tyres listed from now on.',
        choiceRow('payoutRule') + choiceRow('payoutEarned') + choiceRow('settlement') + R.NUMBER_FIELDS.providers.map(numRow).join('') + switchRowA9('providersSeePrice'))}
      ${card('Delivery options', 'What customers can choose at checkout (C10).', ['fittingShops', 'privateDelivery', 'afterpay'].map(switchRowA9).join(''))}
      ${card('Deals (trade only) and returns', 'Deals are one filter for signed-in trade accounts. Never visible to retail customers.',
        switchRowA9('deals') + lockRow('Fault-free tyres cannot be returned', 'Faulty tyres are reviewed with the tyre passport (A10).') + switchRowA9('returnTransportByCustomer') + switchRowA9('chargeFaultyToProvider'))}
    </div></div>`);
}

function save() {
  errs = R.validateRules(draft);
  if (Object.keys(errs).length) {
    render();
    const el = root.querySelector('[aria-invalid="true"]');
    if (el) el.focus();
    toast(`Some values need fixing (${Object.keys(errs).length}). Nothing was saved.`);
    return;
  }
  const changes = write((st) => {
    const c = R.saveRules(st, draft);
    if (!c || !c.length) return { result: c || [] };
    // One Audit entry per change: the Audit log (A16) lists each one.
    const who = currentStaff(st).user.name;
    c.slice(1).forEach((x) => st.audit.unshift({ id: 'AU-' + (st.seq.audit++), at: now(), who, portal: 'admin', where: x.where, what: x.what, detail: x.detail, demo: false }));
    return { result: c, audit: { portal: 'admin', where: c[0].where, what: c[0].what, detail: c[0].detail } };
  });
  draft = R.draftFrom(getState().settings);
  keep();
  render();
  toast(changes.length ? `Saved ${changes.length === 1 ? '1 change' : changes.length + ' changes'}. They apply across the prototype now.` : 'Nothing has changed.');
}

delegate(root, {
  save: () => save(),
  discard: () => { draft = R.draftFrom(getState().settings); errs = {}; keep(); render(); toast('Changes discarded.'); },
  toggle: (k, el) => { draft[k] = !draft[k]; keep(); render(); const b = root.querySelector(`[data-action="toggle"][data-arg="${k}"]`); if (b) b.focus(); },
  choose: (arg) => { const [k, v] = arg.split(':'); draft[k] = v; keep(); render(); }
});
root.addEventListener('input', (e) => {
  const k = e.target.name;
  if (!k) return;
  const m = k.match(/^bands\.(\d)\.(retail|trade)$/);
  if (m) draft.bands[+m[1]][m[2]] = e.target.value; else if (k in draft) draft[k] = e.target.value;
  keep();
  updateDirty();
});
root.addEventListener('change', (e) => {
  if (e.target.id === 'a9g') { group = e.target.value; session.set('a9-group', group); }
});
root.addEventListener('focusout', (e) => {
  const k = e.target.name;
  if (!k) return;
  const all = R.validateRules(draft);
  if (Object.keys(errs).length || all[k]) errs = all;
  syncFieldError(k, all[k]);
});

render();
subscribe(() => { if (!R.rulesDiff(getState().settings, draft).length) draft = R.draftFrom(getState().settings); render(); });
