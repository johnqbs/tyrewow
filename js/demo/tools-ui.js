// The demo tools panel, shared by the demo bar (compact, on every page) and the control page (full width).
// Markup comes from toolsMarkup(state, ctx); bindTools(root, ctx) handles the presses. ctx: { prefix, myKey,
// modelId, chosen } says whose cart "Expire my hold now" ends and which tyres "Sell a tyre" offers first.
import { esc } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/toast.js';
import { confirmModal } from '../ui/modal.js';
import { downloadText } from '../ui/download.js';
import { getState } from '../store.js';
import { PAYMENT_OUTCOMES } from '../logic/checkout.js';
import { cartOf } from '../logic/cart.js';
import * as A from './actions.js';
import * as T from './tools.js';

const opt = (v, l, sel = false) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
const group = (title, body) => `<div class="dt-group"><div class="dt-h">${esc(title)}</div>${body}</div>`;
const row = (body) => `<div class="dt-row">${body}</div>`;

export function toolsMarkup(s, ctx) {
  const p = ctx.prefix;
  const sell = A.sellableTyres(s, ctx);
  const provSold = A.providerSoldTyres(s);
  const faulty = A.faultyCandidates(s);
  const pending = s.applications.filter((a) => ['Pending', 'Info requested'].includes(a.status)).length;
  const cart = ctx.myKey ? cartOf(s, ctx.myKey) : null;
  const held = cart && cart.status === 'held';
  return `<div class="dt">
    ${group('Clock', `<div class="dt-btns">${A.CLOCK_STEPS.map(([k, l]) => `<button type="button" class="btn btn-ghost btn-sm" data-tool="clock" data-arg="${k}">${esc(l)}</button>`).join('')}</div>`)}
    ${group('Stock', row(`<label class="sr" for="${p}-sell">Tyre to sell</label><select class="in" id="${p}-sell">${sell.map((g) => `<optgroup label="${esc(g.label)}">${g.tyres.map((t) => opt(t.serial, A.tyreLabel(s, t))).join('')}</optgroup>`).join('')}</select>
        <button type="button" class="btn btn-ghost btn-sm" data-tool="sell"${sell.length ? '' : ' disabled'}>Sell a tyre to someone else</button>`)
      + (ctx.myKey ? row(`<button type="button" class="btn btn-ghost btn-sm" data-tool="expire"${held ? '' : ' disabled'}>Expire my hold now</button><button type="button" class="btn btn-ghost btn-sm" data-tool="expire-sell"${held ? '' : ' disabled'}>Expire my hold and sell one tyre</button>${held ? '' : '<span class="mini">No tyres are held in this cart.</span>'}`) : ''))}
    ${group('Payment', row(`<label class="lbl" for="${p}-pay">Next payment</label><select class="in" id="${p}-pay" data-tool-change="pay">${PAYMENT_OUTCOMES.map(([v, l]) => opt(v, l, (s.nextPayment || 'success') === v)).join('')}</select>`))}
    ${group('Providers', row(`<label class="sr" for="${p}-nf">Sold tyre at a provider site</label><select class="in" id="${p}-nf">${provSold.map((t) => opt(t.serial, `${t.serial} · ${(s.providers.find((x) => x.id === t.providerId) || {}).name} · order ${t.orderId}`)).join('')}</select>
        <button type="button" class="btn btn-ghost btn-sm" data-tool="notfound"${provSold.length ? '' : ' disabled'}>Provider cannot find a tyre</button>`)
      + row(`<label class="sr" for="${p}-od">Provider</label><select class="in" id="${p}-od">${s.providers.map((x) => opt(x.id, x.name)).join('')}</select>
        <button type="button" class="btn btn-ghost btn-sm" data-tool="overdue">Make a stock check overdue</button>`))}
    ${group('Customers', row(`<label class="sr" for="${p}-ft">Delivered tyre</label><select class="in" id="${p}-ft">${faulty.map((x) => opt(x.orderId + '|' + x.serial, x.label)).join('')}</select>
        <button type="button" class="btn btn-ghost btn-sm" data-tool="faulty"${faulty.length ? '' : ' disabled'}>Report a faulty tyre</button>`))}
    ${group('Trade', row(`<button type="button" class="btn btn-ghost btn-sm" data-tool="approve"${pending ? '' : ' disabled'}>Approve all trade applications</button><span class="mini">${pending ? `${pending} waiting` : 'None waiting'}</span>`))}
    ${group('Data', `<div class="dt-btns"><button type="button" class="btn btn-ghost btn-sm" data-tool="export">${icon('download', 16)}Export state</button>
        <label class="btn btn-ghost btn-sm dt-file">${icon('upload', 16)}Import state<input type="file" accept="application/json,.json" data-tool-change="import" class="sr"></label>
        <button type="button" class="btn btn-ghost btn-sm" data-tool="reset">${icon('reset', 16)}Reset demo data</button></div>`)}
  </div>`;
}

export function bindTools(root, getCtx) {
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-tool]');
    if (!b || !root.contains(b) || b.disabled) return;
    const ctx = getCtx();
    const val = (id) => { const el = root.querySelector('#' + ctx.prefix + '-' + id); return el ? el.value : ''; };
    const k = b.dataset.tool;
    if (k === 'clock') toast(T.moveClock(b.dataset.arg));
    else if (k === 'sell') toast(T.sellToSomeoneElse(val('sell'), ctx.myKey));
    else if (k === 'expire') toast(T.expireMyHold(ctx.myKey));
    else if (k === 'expire-sell') toast(T.expireAndSellTool(ctx.myKey));
    else if (k === 'notfound') toast(T.cannotFindTool(val('nf')));
    else if (k === 'overdue') toast(T.overdueTool(val('od')));
    else if (k === 'faulty') toast(T.faultyTool(val('ft')));
    else if (k === 'approve') toast(T.approveAllTool());
    else if (k === 'export') { downloadText('tyrewow-demo-state.json', T.stateJson(), 'application/json'); toast('Downloaded tyrewow-demo-state.json.'); }
    else if (k === 'reset') {
      const ok = await confirmModal({ title: 'Reset demo data?', text: 'Orders, carts, messages and every change made in the demo go back to the sample data.', ok: 'Reset demo data', danger: true });
      if (ok) toast(T.resetAll());
    }
  });
  root.addEventListener('change', (e) => {
    const k = e.target.dataset.toolChange;
    if (k === 'pay') toast(T.setNextPayment(e.target.value));
    if (k === 'import' && e.target.files && e.target.files[0]) {
      const input = e.target;
      input.files[0].text().then((text) => {
        try { toast(T.loadStateFile(text)); } catch (err) { toast(err.message || 'This file could not be read.'); }
        input.value = '';
      });
    }
  });
}

/** Who the tools act for on this page: the signed-in cart and, on a tyre page, its model and chosen tyres. */
export function pageContext(prefix, portalKey) {
  const s = getState();
  const myKey = portalKey === 'site' ? (s.persons.site || 'guest') : portalKey === 'trade' ? 'trade:' + s.persons.trade : null;
  const modelId = new URLSearchParams(location.search).get('model');
  let chosen = [];
  if (modelId) { try { const ui = JSON.parse(sessionStorage.getItem('tw-tyre:' + modelId) || 'null'); chosen = (ui && ui.sel) || []; } catch (e) { chosen = []; } }
  return { prefix, myKey, modelId, chosen };
}

export const TOOLS_CSS = `
  .dt{display:flex;flex-direction:column;gap:14px}
  .dt-group{display:flex;flex-direction:column;gap:8px}
  .dt-h{font:700 12px var(--font-body);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
  .dt-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
  .dt-row .in{flex:1 1 220px;min-width:0;min-height:40px;font-size:14px}
  .dt-btns{display:flex;flex-wrap:wrap;gap:8px}
  .dt-file{position:relative;cursor:pointer}
  .dt-file:focus-within{outline:3px solid var(--blue-300,#6C98FF);outline-offset:2px}
`;
