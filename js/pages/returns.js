// A10 Returns and claims: the claims list and the chosen claim with the customer's words and photos beside the
// tyre passport (admin only). Approve, ask for the tyre back, decline or message the customer; each step emails the customer.
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { claimInfo, passport, decideClaim, CLAIM_BADGE } from '../logic/claims.js';
import { message } from '../data/templates.js';
import { esc, patch, delegate } from '../ui/dom.js';
import { url } from '../paths.js';
import { icon } from '../ui/icons.js';
import { dateShort, dateFull } from '../ui/format.js';
import { startOfDay, DAY } from '../logic/time.js';
import { photo } from '../ui/tyre-art.js';
import { openModal } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { monthLabel } from '../logic/providers.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
let selId = new URLSearchParams(location.search).get('id');
const fmt = (ms, full) => (full ? dateFull(ms) : dateShort(ms));
const who = (c) => `${c.first || ''} ${c.last ? String(c.last).charAt(0) + '.' : ''}`.trim();
const opened = (ms) => { const d = Math.round((startOfDay(now()) - startOfDay(ms)) / DAY); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; };

function detail(s, c) {
  const x = claimInfo(s, c);
  const open = !['Closed', 'Approved'].includes(c.status);
  const consign = x.tyre && x.tyre.owner === 'consignment';
  const shots = Math.max(0, c.photos || 0);
  return `<section class="card pad cl-d" aria-labelledby="h-claim">
    <div class="cl-dh"><div><h2 class="d" id="h-claim">Claim for ${esc(c.orderId)}</h2>
      <div class="muted" style="margin-top:6px">${esc(`${x.customer.first || ''} ${x.customer.last || ''}`.trim() || 'Customer')} · opened ${esc(opened(c.openedAt))}${x.n ? ` · tyre ${Math.max(1, x.k)} of ${x.n} in the order` : ''}</div></div>
      <span class="badge ${CLAIM_BADGE[c.status] || 'b-grey'}">${esc(c.status)}</span></div>
    <div class="cl-cols">
      <div><div class="lbl">Customer says</div><div class="cl-says">${esc(c.text || c.reason)}</div>
        <div class="mini" style="margin-top:6px">Problem chosen: ${esc(c.reason)}</div>
        <div class="lbl" style="margin-top:16px">Customer photos</div>
        <div class="cl-photos">${shots ? Array.from({ length: shots }, (_, i) => `<span class="cp">${photo(x.tyre || { serial: c.id, year: null }, i % 2 ? 'date' : 'whole', `Customer photo ${i + 1}`)}</span>`).join('') : '<span class="mini">No photos yet.</span>'}</div></div>
      <div><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="lbl">Tyre passport</span><span class="badge b-grey">${icon('lock', 13)}Admin only</span></div>
        <div class="cl-pass"><table class="t"><thead><tr><th>Field</th><th>Value</th></tr></thead><tbody>${passport(s, c, fmt).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div></div>
    </div>
    <div class="note" style="margin-top:18px">${icon('info', 18)}<span><strong>To confirm with the client:</strong> how to handle a return when the customer keeps one tyre of a pair and returns the other, and the exact rule for who pays return transport.${consign ? " This tyre was on consignment: if the claim is approved, the provider's payout for it is deducted on their next statement, if their agreement says so." : ''}</span></div>
    ${c.outcome ? `<div class="tip cl-out">${icon('check', 18)}<span>${esc(c.outcome)}${c.decidedAt ? ' ' + esc(dateShort(c.decidedAt)) + '.' : ''}</span></div>` : ''}
    <div class="cl-acts">${open ? `<button type="button" class="btn btn-primary btn-sm" data-action="approve" data-arg="${esc(c.id)}">${icon('check', 16)}Approve: replace or refund</button>
      ${c.status !== 'Awaiting return' ? `<button type="button" class="btn btn-ghost btn-sm" data-action="send-back" data-arg="${esc(c.id)}">${icon('truck', 16)}Ask customer to send the tyre back</button>` : ''}
      <button type="button" class="btn btn-danger btn-sm" data-action="decline" data-arg="${esc(c.id)}">Decline: fault-free tyre</button>` : ''}
      <button type="button" class="btn btn-ghost btn-sm" data-action="message" data-arg="${esc(c.id)}">${icon('mail', 16)}Message customer</button></div>
  </section>`;
}

function render() {
  const s = getState();
  if (!selId || !s.claims.some((c) => c.id === selId)) selId = (s.claims[0] || {}).id;
  const c = s.claims.find((x) => x.id === selId);
  patch(root, `<div class="pg-head"><div><h1 class="d">Returns and claims</h1>
    <div class="pg-sub">Fault-free tyres cannot be returned. Faulty tyres are reviewed here, with the tyre passport beside the customer's photos.</div></div></div>
    <section class="card cl-list" aria-label="Claims">${s.claims.map((x) => { const i = claimInfo(s, x);
      return `<a class="cl-it" href="${url('admin/returns.html?id=' + x.id)}" data-action="open" data-arg="${esc(x.id)}"${x.id === selId ? ' aria-current="true"' : ''}>
        <div class="c1"><strong>${esc(x.orderId)} · ${esc(who(i.customer))}</strong><span class="badge ${CLAIM_BADGE[x.status] || 'b-grey'}">${esc(x.status)}</span></div>
        <div class="c2">${esc(x.status === 'Closed' && x.outcome ? x.outcome : `${i.modelName}. ${x.reason.replace(/\.$/, '')}.`)}</div></a>`; }).join('') || '<p class="muted" style="margin:0">No claims.</p>'}</section>
    ${c ? detail(s, c) : ''}`);
}

// ---------- Actions ----------
const audit = (what) => ({ portal: 'admin', where: 'Returns and claims', what });
function email(st, c, status) {
  const x = claimInfo(st, c);
  return message(st, 'claim-update', x.customer.email || x.customer.first, { order_no: c.orderId, customer_name: x.customer.first || '', claim_status: status });
}
function decide(id, decision, label, customerStatus) {
  const r = write((st) => {
    const out = decideClaim(st, id, decision, now(), (ms) => dateShort(ms));
    const m = email(st, out.claim, customerStatus);
    return { result: out, audit: audit(`${label} claim ${id}`), messages: m ? [m] : [] };
  });
  const st = r && r.statement;
  const p = st && st.id ? getState().statements.find((x) => x.id === st.id) : null;
  toast(`${label} The customer is emailed.${p ? ` The deduction is on the provider's ${monthLabel(p.month)} statement.` : st && st.pending ? " The deduction goes on the provider's next statement." : ''}`);
}
delegate(root, {
  open: (id, el, e) => { e.preventDefault(); selId = id; const u = new URL(location.href); u.searchParams.set('id', id); history.replaceState(null, '', u); render(); },
  approve: (id) => {
    const m = openModal({
      title: 'Approve the claim', sub: id,
      body: `<fieldset style="border:0;padding:0;margin:0"><legend class="lbl" style="margin-bottom:8px">What the customer gets</legend>
        <label style="display:flex;gap:10px;align-items:center;min-height:40px"><input type="radio" name="rem" value="replace" checked> A replacement tyre (next best match)</label>
        <label style="display:flex;gap:10px;align-items:center;min-height:40px"><input type="radio" name="rem" value="refund"> A refund for this tyre</label></fieldset>`,
      actions: [{ label: 'Cancel' }, { label: 'Approve', cls: 'btn-primary', onClick: (close) => {
        const v = m.el.querySelector('input[name=rem]:checked').value;
        close(); decide(id, v, v === 'replace' ? 'Approved with a replacement:' : 'Approved with a refund:', v === 'replace' ? 'approved, a replacement tyre is on its way' : 'approved, your refund is on its way');
      } }]
    });
  },
  'send-back': (id) => decide(id, 'send-back', 'Asked for the tyre back:', 'please send the tyre back so we can check it. We will email the return details'),
  decline: (id) => decide(id, 'decline', 'Declined:', 'declined. Our check found the tyre is fault-free'),
  message: (id) => {
    const s = getState(); const c = s.claims.find((x) => x.id === id); const x = claimInfo(s, c);
    const m = openModal({
      title: 'Message ' + (`${x.customer.first || ''} ${x.customer.last || ''}`.trim() || 'customer'), sub: x.customer.email,
      body: `<div class="fld"><label for="cm">Message</label><textarea class="in" id="cm" rows="5">Hi ${esc(x.customer.first || '')}, about your claim for order ${esc(c.orderId)}: </textarea></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Send email', cls: 'btn-primary', onClick: (close) => {
        const text = m.el.querySelector('#cm').value.trim();
        write(() => ({ audit: audit(`Emailed the customer about claim ${id}`), messages: [{ template: 'staff', to: x.customer.email || x.customer.first, channel: 'Email', subject: `Your claim for order ${c.orderId}`, text }] }));
        close(); toast('Email sent. See the Outbox.');
      } }]
    });
  }
});

if (allowed) { render(); subscribe(render); }
