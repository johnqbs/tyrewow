// Report a problem (C8): choose the order and tyre, what the problem is, tell us more and add photos, then send.
// Sending creates a claim (logic/claims.js) that staff see on A10. Photos stay in the browser: the prototype
// shows them as thumbnails and records how many were added.
import { boot } from '../boot.js';
import { getState, write, now } from '../store.js';
import { orderById } from '../logic/orders.js';
import { problemChoices, reportableOrders, createClaim, claimMessages } from '../logic/claims.js';
import { esc, patch } from '../ui/dom.js';
import { url } from '../paths.js';
import { dateFull } from '../ui/format.js';
import { icon } from '../ui/icons.js';
import { signInPrompt } from '../ui/account.js';

boot();
const root = document.getElementById('page-root');
const form = { order: new URLSearchParams(location.search).get('order'), serial: null, problem: null, text: '' };
let photos = []; // { name, src }
let errs = {};
let sent = null;

const CHEV = icon('next', 14, 'style="color:#8793AD"');
const tyreLabel = (s, serial, dup) => {
  const t = s.tyres.find((x) => x.serial === serial);
  const m = s.catalogue.find((x) => x.id === t.modelId);
  return `${m.brand} ${m.model}, ${m.size}${dup ? ` (tyre ${serial.replace(/^TW-0*/, '')})` : ''}`;
};

function policy() {
  const row = (ico, text) => `<div class="rp-pol">${icon(ico, 20, 'style="color:#0049E2"')}<span>${text}</span></div>`;
  return `<section class="card pad" aria-labelledby="h-pol"><h2 class="d rp-h2" id="h-pol">Our returns policy</h2>
    <div class="rp-pols">${row('info', 'Fault-free tyres cannot be returned.')}${row('shield', 'Faulty tyres are checked by our team. If a fault is confirmed we put it right.')}${row('courier', "Return transport is at the customer's cost. [Exact policy to be confirmed.]")}</div></section>`;
}
function nextSteps() {
  const steps = ['You send this form', 'We review it, usually within [2 working days]', 'We contact you with the outcome'];
  return `<section class="card pad" aria-labelledby="h-rnext"><h2 class="d rp-h2" id="h-rnext">What happens next</h2>
    <div class="tl" style="margin-top:14px">${steps.map((x, i) => `<div class="it${sent ? (i === 0 ? ' done' : i === 1 ? ' now' : '') : i === 0 ? ' now' : ''}"><span class="dt">${sent && i === 0 ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}</span><div class="it-t">${esc(x)}</div></div>`).join('')}</div></section>`;
}

function render() {
  const s = getState();
  const me = s.customers.find((c) => c.id === s.persons.site);
  if (!me) { patch(root, signInPrompt('Report a problem', 'orders')); return; }
  const orders = reportableOrders(s, me.id);
  if (!orders.length) { patch(root, `<h1 class="d acc-h1">Report a problem</h1><div class="card pad acc-prompt"><p>You have no orders to report a problem with.</p><a class="btn btn-primary" href="${url('site/account/orders.html')}">My orders</a></div>`); return; }
  if (!orders.some((o) => o.id === form.order)) form.order = orders[0].id;
  const o = orderById(s, form.order);
  if (!o.lines.some((l) => l.serial === form.serial)) form.serial = o.lines[0].serial;
  const names = o.lines.map((l) => tyreLabel(s, l.serial, false));
  const crumbs = `<nav class="rp-crumbs" aria-label="Breadcrumb"><a href="${url('site/account/orders.html')}">My orders</a>${CHEV}<a href="${url('site/account/orders.html?id=' + encodeURIComponent(o.id))}">${esc(o.id)}</a>${CHEV}<span aria-current="page">Report a problem</span></nav>`;
  const main = sent ? `<section class="card pad rp-main rp-sent" aria-labelledby="h-rp" tabindex="-1" id="rp-done">
      <h1 class="d rp-h1" id="h-rp">Report sent</h1>
      <div class="okline"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="flex:none;display:block;margin-top:1px"><circle cx="12" cy="12" r="11" fill="#1FAE46"/><path d="M7 12.5l3 3 7-7" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span>We have your report about the ${esc(tyreLabel(s, sent.serial, false))} from order ${esc(sent.orderId)}. We review it, usually within [2 working days], and contact you with the outcome.</span></div>
      <div class="row" style="gap:10px"><a class="btn btn-primary" href="${url('site/account/orders.html?id=' + encodeURIComponent(sent.orderId))}">Back to my orders</a><a class="btn btn-ghost" href="${url('site/index.html#shop')}">Continue shopping</a></div>
    </section>`
    : `<form class="card pad rp-main" id="rp-form" novalidate aria-labelledby="h-rp">
      <h1 class="d rp-h1" id="h-rp">Report a problem</h1>
      <div class="frow">
        <div class="fld" style="flex:1 1 260px"><label for="rp-order">Order</label>
          <div class="sel-wrap"><select class="in" id="rp-order">${orders.map((x) => `<option value="${esc(x.id)}"${x.id === form.order ? ' selected' : ''}>${esc(x.id)} (${esc(dateFull(x.placedAt))})</option>`).join('')}</select>${icon('chevdown', 18)}</div></div>
        <div class="fld" style="flex:1 1 300px"><label for="rp-tyre">Tyre</label>
          <div class="sel-wrap"><select class="in" id="rp-tyre">${o.lines.map((l, i) => `<option value="${esc(l.serial)}"${l.serial === form.serial ? ' selected' : ''}>${esc(tyreLabel(s, l.serial, names.filter((n) => n === names[i]).length > 1))}</option>`).join('')}</select>${icon('chevdown', 18)}</div></div>
      </div>
      <fieldset class="rp-probs" aria-describedby="e-problem"${errs.problem ? ' aria-invalid="true"' : ''}><legend>What is the problem?</legend>
        ${problemChoices(s).map((p, i) => `<label class="rp-prob${form.problem === p ? ' is-on' : ''}"><input class="sr" type="radio" name="problem" value="${esc(p)}" id="rp-p${i}"${form.problem === p ? ' checked' : ''}><span class="radio${form.problem === p ? ' on' : ''}" aria-hidden="true"></span><span>${esc(p)}</span></label>`).join('')}
        <span class="err" id="e-problem"${errs.problem ? '' : ' hidden'}>${errs.problem ? esc(errs.problem) : ''}</span>
      </fieldset>
      <div class="fld"><label for="rp-text">Tell us more</label><textarea class="in" id="rp-text">${esc(form.text)}</textarea></div>
      <div class="rp-photos"><div class="rp-lbl" id="l-photos">Photos</div>
        <label class="rp-drop"><input class="sr" type="file" id="rp-file" accept="image/*" multiple aria-labelledby="l-photos rp-dropt">${icon('upload', 24, 'style="color:#0049E2"')}<span id="rp-dropt">Add photos of the tyre and the problem</span></label>
        ${photos.length ? `<ul class="rp-thumbs" aria-label="Photos added">${photos.map((p, i) => `<li><img src="${p.src}" alt="Photo ${i + 1}: ${esc(p.name)}" width="72" height="72"><button type="button" class="iconbtn" data-remove="${i}" aria-label="Remove photo ${i + 1}">${icon('close', 14)}</button></li>`).join('')}</ul><div class="mini">${photos.length === 1 ? '1 photo added' : photos.length + ' photos added'}</div>` : ''}
      </div>
      <button type="submit" class="btn btn-primary rp-send">${icon('arrow', 18)}Send to Tyrewow</button>
    </form>`;
  patch(root, `${crumbs}<div class="rp-cols">${main}<div class="rp-side">${policy()}${nextSteps()}</div></div>`);
}

root.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'rp-order') { form.order = el.value; form.serial = null; render(); }
  if (el.id === 'rp-tyre') form.serial = el.value;
  if (el.name === 'problem') { form.problem = el.value; delete errs.problem; render(); }
  if (el.id === 'rp-file') {
    [...el.files].filter((f) => f.type.startsWith('image/')).forEach((f) => photos.push({ name: f.name, src: URL.createObjectURL(f) }));
    render();
  }
});
root.addEventListener('input', (e) => { if (e.target.id === 'rp-text') form.text = e.target.value; });
root.addEventListener('click', (e) => {
  const r = e.target.closest('[data-remove]');
  if (r) { const [p] = photos.splice(+r.dataset.remove, 1); URL.revokeObjectURL(p.src); render(); document.getElementById('rp-file').focus(); }
});
root.addEventListener('submit', (e) => {
  e.preventDefault();
  errs = {};
  if (!form.problem) errs.problem = 'Choose what the problem is.';
  if (Object.keys(errs).length) { render(); document.getElementById('rp-p0').focus(); return; }
  const s = getState();
  const me = s.customers.find((c) => c.id === s.persons.site);
  sent = write((st) => {
    const c = createClaim(st, { orderId: form.order, serial: form.serial, customerId: me.id, problem: form.problem, text: form.text.trim(), photos: photos.length }, now());
    return { result: c, audit: { portal: 'site', where: 'Report a problem', what: `Claim ${c.id} sent for ${c.serial} on ${c.orderId}: ${c.reason}` }, messages: claimMessages(st, c) };
  });
  render();
  document.getElementById('rp-done').focus();
});

render();
