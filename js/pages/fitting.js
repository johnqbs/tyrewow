// T7 Fitting jobs (installer shop): customers who chose this shop for fitting. The shop marks the tyres received,
// books the fitting with the customer and marks it fitted; each step emails the customer (A15) and shows on C7.
import { boot } from '../boot.js';
import { getState, subscribe, write, now, actor } from '../store.js';
import * as P from '../logic/partners.js';
import { orderById, orderReadyFrom } from '../logic/orders.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { dateShort, dayShort, dayMed, time } from '../ui/format.js';
import { openModal, confirmModal } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { addWorkingDays, fromNZ, nz, startOfDay, isWorkingDay, addDays } from '../logic/time.js';

boot();
const root = document.getElementById('page-root');
const audit = (what) => ({ portal: 'installer', who: actor('trade'), where: 'Fitting jobs', what });
let selId = new URLSearchParams(location.search).get('id');
const custOf = (s, o) => s.customers.find((c) => c.id === o.customerId) || o.contact || {};
const shortName = (c) => `${c.first || ''} ${c.last ? String(c.last).charAt(0) + '.' : ''}`.trim();
const ACTION = { arriving: ['receive', 'Mark received', 'btn-primary', 'box'], book: ['book', 'Book fitting', 'btn-ghost', 'calendar'], ready: ['fitted', 'Mark fitted', 'btn-ghost', 'check'] };

function when(s, o) {
  const st = P.jobStage(o);
  if (st === 'arriving') return `<span class="nw">Arrives ${esc(dayShort(P.arrivalDay(s, o)))}</span><div class="mini">Ready from ${esc(dayShort(orderReadyFrom(s, o)))}</div>`;
  if (st === 'book') return `<span class="nw">Received ${esc(dateShort(o.receivedAt || o.placedAt))}</span>`;
  if (st === 'ready') return `<span class="nw">${esc(dayShort(o.fitting.at))}, ${esc(time(o.fitting.at))}</span>`;
  return `<span class="nw">Fitted ${o.fittedAt ? esc(dateShort(o.fittedAt)) : ''}</span>`;
}

function detail(s, o) {
  const st = P.jobStage(o);
  const c = custOf(s, o);
  const fit = P.tyresToFit(s, o);
  const [label, cls] = P.JOB_BADGE[st];
  const arrive = P.arrivalDay(s, o);
  const idx = { arriving: 0, book: 1, ready: 2, fitted: 3 }[st];
  // Each step: done once the job is past it, current while the shop is on it.
  const step = (doneAt, nowAt, title, sub) => `<div class="it ${idx >= doneAt ? 'done' : idx === nowAt ? 'now' : ''}"><span class="dt">${idx >= doneAt ? icon('check', 14) : ''}</span><b>${esc(title)}</b>${sub ? `<div class="ss">${esc(sub)}</div>` : ''}</div>`;
  return `<section class="card pad jd" aria-labelledby="h-job">
    <h2 class="d" id="h-job">Job ${esc(o.id)}</h2>
    <div><span class="badge ${cls}">${label}</span></div>
    <div class="fact"><span class="lbl">Customer</span><strong>${esc(`${c.first || ''} ${c.last || ''}`.trim())}</strong><span class="muted">${esc(c.mobile || c.phone || '')}</span><span class="muted">${esc(c.email || '')}</span></div>
    <div class="fact"><span class="lbl">Tyres to fit</span>${fit.lines.map((l) => `<span>${esc(l)}</span>`).join('')}${fit.note ? `<span class="mini" style="margin-top:4px">${esc(fit.note)}</span>` : ''}</div>
    <div class="tl">
      <div class="it done"><span class="dt">${icon('check', 14)}</span><b>Order paid</b><div class="ss">${esc(dateShort(o.placedAt))}</div></div>
      ${step(1, 0, 'Tyres on their way to you', st === 'arriving' ? `Arriving ${dayMed(arrive)}. Book the fitting from that day; the customer was shown the same date.` : '')}
      ${step(1, -1, 'Mark received when they arrive', o.receivedAt ? 'Received ' + dateShort(o.receivedAt) : '')}
      ${step(2, 1, 'Book the fitting with the customer', o.fitting ? `${dayMed(o.fitting.at)}, ${time(o.fitting.at)}` : '')}
      ${step(3, 2, 'Mark fitted', o.fittedAt ? `Fitted ${dateShort(o.fittedAt)}. Tyrewow closes the order` : 'Tyrewow closes the order')}
    </div>
    ${ACTION[st] ? `<button type="button" class="btn ${ACTION[st][2] === 'btn-primary' ? 'btn-primary' : 'btn-navy'}" data-action="${ACTION[st][0]}" data-arg="${esc(o.id)}">${icon(ACTION[st][3], 18)}${ACTION[st][1]}</button>` : ''}
    <div class="note">${icon('info', 18)}<span><strong>Fitting fee:</strong> [fee and who collects it to be confirmed]</span></div>
  </section>`;
}

function render() {
  const s = getState();
  const acc = P.accountOf(s);
  const shop = acc && acc.shopId ? P.shopById(s, acc.shopId) : null;
  if (!shop) {
    patch(root, `<div class="pt-head"><div><h1 class="d page-title">Fitting jobs</h1></div></div>
      <div class="note">${icon('info', 18)}<span>${esc(acc ? acc.name : 'This account')} is not an installer partner, so it has no fitting jobs. Choose an installer shop in the demo bar, such as Mt Roskill Tyres.</span></div>`);
    return;
  }
  const jobs = P.shopJobs(s, shop.id);
  const stats = P.shopStats(s, shop, now());
  const counts = Object.fromEntries(P.JOB_TABS.map(([k]) => [k, jobs.filter((o) => P.jobStage(o) === k).length]));
  // No chip chosen: every open job, with the chosen job's stage lit (as on the board). A chip filters the table.
  const tab = session.get('t7-tab', null);
  const shown = tab ? jobs.filter((o) => P.jobStage(o) === tab) : jobs.filter((o) => P.jobStage(o) !== 'fitted');
  if (!jobs.some((o) => o.id === selId)) selId = (shown[0] || {}).id || null;
  const lit = tab || (jobs.find((o) => o.id === selId) ? P.jobStage(jobs.find((o) => o.id === selId)) : null);
  const o = jobs.find((x) => x.id === selId);
  patch(root, `<div class="pt-head"><div><h1 class="d page-title">Fitting jobs</h1>
      <div class="pt-lead">Customers who chose ${esc(shop.name)} as their fitting shop. Tyrewow delivers the tyres to you.</div></div>
      ${shop.active ? '' : '<span class="badge b-grey">Paused: not in the checkout shop list</span>'}</div>
    <div class="ptiles" style="margin-top:0">
      <div class="card pad ptile"><span class="ti">${icon('truck', 20)}</span><div><div class="lbl">Arriving</div><div class="d tv">${stats.arriving}</div><div class="ts">Tyres on the way</div></div></div>
      <div class="card pad ptile"><span class="ti">${icon('wrench', 20)}</span><div><div class="lbl">To fit</div><div class="d tv">${stats.toFit}</div><div class="ts">Jobs waiting</div></div></div>
      <div class="card pad ptile"><span class="ti">${icon('check', 20)}</span><div><div class="lbl">Fitted this month</div><div class="d tv">${stats.fitted}</div></div></div>
    </div>
    <div class="jchips" role="group" aria-label="Show jobs">${P.JOB_TABS.map(([k, l]) => `<button type="button" class="chip${lit === k ? ' on' : ''}" aria-pressed="${tab === k}" data-action="tab" data-arg="${k}">${l}${k === 'fitted' ? '' : ` (${counts[k]})`}</button>`).join('')}</div>
    <div class="jobs-wrap">
      <section class="card jl" aria-label="Jobs"><div class="hscroll"><table class="t"><thead><tr><th>Order</th><th>Customer</th><th>Tyres</th><th>Status</th><th>When</th><th class="r"><span class="sr-only">Action</span></th></tr></thead><tbody>
        ${shown.map((j) => { const st = P.jobStage(j); const [lb, cl] = P.JOB_BADGE[st]; const a = ACTION[st];
          return `<tr class="${j.id === selId ? 'sel' : ''}"><td><a class="rowlink nw" href="?id=${esc(j.id)}" data-action="open" data-arg="${esc(j.id)}"${j.id === selId ? ' aria-current="true"' : ''}>${esc(j.id)}</a></td><td><span class="nw">${esc(shortName(custOf(s, j)))}</span></td>
            <td><span class="nw">${esc(P.jobTyresText(s, j))}</span></td><td><span class="badge ${cl}">${lb}</span></td><td>${when(s, j)}</td>
            <td class="r">${a ? `<button type="button" class="btn ${a[2]} btn-sm" data-action="${a[0]}" data-arg="${esc(j.id)}">${icon(a[3], 15)}${a[1]}</button>` : ''}</td></tr>`; }).join('') || `<tr><td colspan="6" class="muted">${tab === 'fitted' ? 'No fitted jobs in the demo yet.' : 'No jobs right now.'}</td></tr>`}
      </tbody></table></div></section>
      ${o ? detail(s, o) : ''}
    </div>`);
}

function slots(from) {
  const out = [];
  let d = startOfDay(from);
  while (out.length < 5) {
    if (isWorkingDay(d)) [9, 10, 13, 15].forEach((h) => { const p = nz(d); const t = fromNZ(p.y, p.m, p.d, h); if (t > now()) out.push(t); });
    d = addDays(d, 1);
  }
  return out.slice(0, 12);
}

delegate(root, {
  tab: (k) => { session.set('t7-tab', session.get('t7-tab', null) === k ? null : k); selId = null; render(); },
  open: (id, el, e) => { e.preventDefault(); selId = id; history.replaceState(null, '', '?id=' + encodeURIComponent(id)); render(); },
  receive: async (id) => {
    const s = getState();
    const o = orderById(s, id);
    if (o.status !== 'Dispatched') {
      const ok = await confirmModal({ title: `Mark ${id} received?`, text: `Tyrewow has not marked this order dispatched yet. Only mark it received if the tyres are at your shop.`, ok: 'Mark received' });
      if (!ok) return;
    }
    write((st) => ({ audit: audit(`Marked ${id} received`), messages: P.markReceived(st, id, now()) }));
    selId = id;
    toast(`${id} received. The customer is emailed; book the fitting with them.`);
  },
  book: (id) => {
    const s = getState();
    const o = orderById(s, id);
    const c = custOf(s, o);
    const opts = slots(Math.max(now(), o.receivedAt || 0));
    const m = openModal({
      title: `Book the fitting for ${id}`, sub: `${`${c.first || ''} ${c.last || ''}`.trim()} · ${c.mobile || c.phone || ''}`,
      body: `<div class="fld"><label for="slot">Fitting time</label><select class="in" id="slot">${opts.map((t) => `<option value="${t}">${esc(dayMed(t))}, ${esc(time(t))}</option>`).join('')}</select>
        <span class="hint">Agree the time with the customer first. It shows on their order.</span></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Book fitting', cls: 'btn-primary', onClick: (close) => {
        const at = Number(m.el.querySelector('#slot').value);
        write((st) => { P.bookFitting(st, id, at, now()); return { audit: audit(`Booked the fitting for ${id}: ${dayShort(at)}, ${time(at)}`) }; });
        close(); selId = id; render();
        toast(`Fitting booked for ${dayMed(at)}, ${time(at)}.`);
      } }]
    });
  },
  fitted: (id) => {
    write((st) => ({ audit: audit(`Marked ${id} fitted`), messages: P.markFitted(st, id, now()) }));
    selId = id; render();
    toast(`${id} fitted. Tyrewow closes the order and the customer is emailed.`);
  }
});

render();
subscribe(render);
