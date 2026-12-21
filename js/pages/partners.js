// A7 Partners and payouts: monthly provider statements (draft, approved, paid) with the bank payment file,
// the chosen statement's lines and adjustments, providers on consignment, the retailer incentive and installer shops.
// Approving needs Approve on Statements (Finance, Owner); the bank file needs Export (A12).
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import * as P from '../logic/partners.js';
import { approveStatement, markPaid, bankFileCsv, statementCount, monthLabel, monthKey } from '../logic/providers.js';
import { currentStaff, can } from '../ui/shell-admin.js';
import { esc, patch, delegate } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { dateShort, plural } from '../ui/format.js';
import { openModal } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { printSheet } from '../ui/print.js';
import { downloadText } from '../ui/download.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
const q = new URLSearchParams(location.search);
const audit = (what) => ({ portal: 'admin', where: 'Partners and payouts', what });
let month = q.get('month') || null;
let selId = q.get('statement');
const role = () => currentStaff().role;
const tile = (ico, lbl, val, sub) => `<div class="card pad ptile"><span class="ti">${icon(ico, 20)}</span><div style="min-width:0"><div class="lbl">${esc(lbl)}</div><div class="d tv">${esc(val)}</div><div class="ts">${sub}</div></div></div>`;

function statementCard(s, st, r) {
  const p = P.providerById(s, st.providerId);
  const lines = P.statementLines(s, st);
  const name = P.monthName(st.month);
  const n = statementCount(st);
  const adj = st.adjustments.length;
  const canApprove = can(r, 'statements', 'A');
  return `<section class="card pad mt18" aria-labelledby="h-stm" id="stm">
    <div class="stm-h"><h2 class="d" id="h-stm">Statement: ${esc(p.name)}, ${esc(name)}</h2><span class="badge ${P.STATEMENT_BADGE[st.status]}">${esc(st.status)}</span></div>
    <div class="pg-sub" style="font-size:13.5px;margin-top:4px">${plural(n, 'tyre')} collected in ${esc(name)}. Each line links to the tyre passport: photos, inspection and the collection scan.</div>
    <div class="stm-body">
      <div class="card"><div class="hscroll"><table class="t tc"><thead><tr><th>Tyre</th><th>Sold</th><th>Collected</th><th class="r">Payout</th></tr></thead><tbody>
        ${lines.length ? lines.map((l) => `<tr><td><a class="nw rowlink" href="${url('admin/inventory.html?serial=' + l.serial)}">${esc(l.model ? `${l.model.brand} ${l.model.model}` : l.serial)}</a><div class="mini nw">${esc(l.serial)} · ${esc(l.size)} · ${l.tyre ? Number(l.tyre.tread).toFixed(1) + ' mm' : ''}</div></td>
          <td><span class="nw">${l.soldAt ? esc(dateShort(l.soldAt)) : '–'}</span></td><td><span class="nw">${l.collectedAt ? esc(dateShort(l.collectedAt)) : '–'}</span></td><td class="r">${l.payout == null ? '$[payout]' : esc(String(l.payout))}</td></tr>`).join('')
          : `<tr><td colspan="4" class="muted">${plural(n, 'line')} from the payout records. The demo data has the line detail for Mt Roskill Tyres' October statement only.</td></tr>`}
        ${st.adjustments.map((a) => `<tr class="ded"><td><strong>Deduction</strong><div class="mini">${esc(a.serial ? a.serial + ', ' : '')}${esc(a.serial ? a.reason.replace(/^./, (c) => c.toLowerCase()) : a.reason)}</div></td><td></td><td></td><td class="r"><span class="amt nw">– $[payout]</span></td></tr>`).join('')}
      </tbody></table></div></div>
      <div class="stm-side">
        <div class="fact"><span class="lbl">Total for ${esc(name)}</span><span class="d">$[amount]</span><span class="mini">${plural(n, 'tyre')}${adj ? `, less ${adj} ${adj === 1 ? 'deduction' : 'deductions'}` : ''}</span></div>
        <div class="mini" style="font-size:13px;line-height:1.5">GST on payouts follows the provider's GST registration and the consignment agreement [to confirm with the accountant].</div>
        ${st.status === 'Draft' ? (canApprove ? `<button type="button" class="btn btn-primary btn-sm" data-action="approve" data-arg="${esc(st.id)}">${icon('check', 16)}Approve statement</button>` : `<span class="mini">Finance approves statements.</span>`) : ''}
        ${st.status === 'Approved' && can(r, 'statements', 'E') ? `<button type="button" class="btn btn-primary btn-sm" data-action="paid" data-arg="${esc(st.id)}">${icon('dollar', 16)}Mark paid</button>` : ''}
        ${st.status === 'Paid' ? `<div class="tip" style="font-size:13px;padding:10px 12px">${icon('check', 16)}<span>Paid ${esc(dateShort(st.paidAt))}, reference ${esc(st.reference)}.</span></div>` : ''}
        ${st.status === 'Draft' && (can(r, 'statements', 'E') || can(r, 'partners', 'E')) ? `<button type="button" class="btn btn-ghost btn-sm" data-action="adjust" data-arg="${esc(st.id)}">${icon('plus', 16)}Add adjustment</button>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" data-action="pdf" data-arg="${esc(st.id)}">${icon('download', 16)}Download PDF</button>
      </div>
    </div></section>`;
}

function render() {
  const s = getState();
  const r = role();
  const t = now();
  const months = P.statementMonths(s, t);
  if (!month || !months.includes(month)) month = P.defaultMonth(s, t);
  const name = P.monthName(month);
  const sts = P.monthStatements(s, month);
  if (!sts.some((x) => x.id === selId)) selId = (sts.find((x) => x.adjustments.length) || sts[0] || {}).id;
  const sel = sts.find((x) => x.id === selId);
  const tiles = P.partnersTiles(s, month, t);
  const prev = P.previousMonthNote(s, month);
  const prevText = !prev ? '' : prev.all ? `${prev.name}: ${prev.n}, ${prev.n.startsWith('1 ') ? '' : 'all '}paid${prev.one ? ' on ' + dateShort(prev.one) : ''}${prev.ref ? ` (reference ${prev.ref})` : ''}. ` : `${prev.name}: ${prev.n}, ${prev.paid} paid. `;
  const hiddenText = tiles.hidden.map((h) => `${h.n} hidden at ${h.provider.name}`).join(', ');
  const inc = P.retailerIncentive(s, month);
  const isCurrent = month === months[0] && !s.statements.some((x) => x.month === month);
  patch(root, `<div class="a7-head"><div><h1 class="d page-title">Partners and payouts</h1>
      <div class="pg-sub">Who keeps tyres for us until they sell, who we take tyres from, and which shops fit them. Everything needed to pay providers and retailers.</div></div>
      <div class="fld"><label for="a7m">Statement month</label><select class="in" id="a7m">${months.map((k) => `<option value="${k}"${k === month ? ' selected' : ''}>${esc(monthLabel(k))}${k === months[0] && !s.statements.some((x) => x.month === k) ? ' (so far)' : ''}</option>`).join('')}</select></div></div>
    <div class="ptiles" style="margin-top:0">
      ${tile('invoice', 'Statements to approve', tiles.toApprove, esc(name))}
      ${tile('truck', `Collected in ${name}`, tiles.collected, 'Payout due $[amount]')}
      ${tile('box', 'Sold, to collect', tiles.sold, `At ${plural(tiles.soldSites, 'provider site')}`)}
      ${tile('store', 'Tyres at provider sites', tiles.atSites, hiddenText ? 'Plus ' + esc(hiddenText) : 'None hidden')}
    </div>
    <div class="cols" style="margin-top:16px">
      <div class="c3"><section class="card" style="overflow:hidden" aria-labelledby="h-sts">
        <div class="cardh"><div><h2 class="d" id="h-sts">Provider statements, ${esc(monthLabel(month))}</h2>
          <div class="s">One statement per provider per month. A payout is earned when the tyre is collected from the provider.</div>
          ${can(r, 'statements', 'A') || can(r, 'statements', 'X') ? `<div class="acts under">${can(r, 'statements', 'A') ? `<button type="button" class="btn btn-ghost btn-sm" data-action="approve-checked">${icon('check', 16)}Approve all checked</button>` : ''}
            ${can(r, 'statements', 'X') ? `<button type="button" class="btn btn-primary btn-sm" data-action="bank-file">${icon('bank', 16)}Export bank payment file</button>` : ''}</div>` : ''}</div></div>
        <div class="hscroll"><table class="t"><thead><tr><th>Provider</th><th class="r">Tyres collected</th><th>Adjustments</th><th class="r">Payout</th><th>Status</th><th class="r"><span class="sr-only">Review</span></th></tr></thead><tbody>
          ${sts.map((x) => { const p = P.providerById(s, x.providerId); const on = x.id === selId;
            return `<tr class="${on ? 'sel' : ''}"><td><strong class="nw">${esc(p.name)}</strong>${on ? '<div class="mini">Selected below</div>' : ''}</td><td class="r">${statementCount(x)}</td><td><span class="nw">${P.adjustmentText(x)}</span></td><td class="r">$[amount]</td>
              <td><span class="badge ${P.STATEMENT_BADGE[x.status]}">${esc(x.status)}</span>${x.status === 'Paid' && x.reference ? `<div class="mini">${esc(x.reference)}</div>` : ''}</td>
              <td class="r"><button type="button" class="btn ${on ? 'btn-primary' : 'btn-ghost'} btn-sm" data-action="review" data-arg="${esc(x.id)}">Review</button></td></tr>`; }).join('')
            || `<tr><td colspan="6" class="muted">${isCurrent ? `No statements yet: ${esc(name)}'s statements are made on the 1st of next month from the payout lines (${plural(s.payoutLines.filter((l) => monthKey(l.at) === month).length, 'line')} so far).` : 'No statements for this month.'}</td></tr>`}
        </tbody></table></div>
        <div class="cardf">${esc(prevText)}Payment is made from the bank; the system makes the payment file and records the reference.</div>
      </section></div>
      <div class="c2"><section class="card pad" aria-labelledby="h-how"><h2 class="d" id="h-how" style="font-size:24px">How settlement works</h2>
        <div class="steps4">
          <div class="st"><span class="n">1</span><div><strong>Payout lines</strong><div class="ss">Each tyre collected from a provider adds a line at its agreed payout, fixed when the tyre was listed.</div></div></div>
          <div class="st"><span class="n on">2</span><div><strong>Draft statement</strong><div class="ss">On the 1st of the month, one statement per provider. Staff check it and add any adjustment, with a reason.</div></div></div>
          <div class="st"><span class="n">3</span><div><strong>Approved</strong><div class="ss">Finance approves. The provider sees the statement in their portal.</div></div></div>
          <div class="st"><span class="n">4</span><div><strong>Paid</strong><div class="ss">Export the bank payment file, pay from the bank, then mark Paid with the date and reference. The provider is told by email.</div></div></div>
        </div>
        <div class="tip" style="margin-top:16px">${icon('info', 18)}<span>Payout rule, settlement period and when a payout is earned are settings on Pricing, Deals and rules (A9).</span></div>
      </section></div>
    </div>
    ${sel ? statementCard(s, sel, r) : ''}
    <section class="card mt18" style="overflow:hidden" aria-labelledby="h-prov">
      <div class="cardh"><div><h2 class="d" id="h-prov">Providers (consignment)</h2><div class="s">Businesses whose tyres we sell and pay for when they sell. Each has a portal login (Provider role, set up in Trade accounts).</div></div>
        <div class="acts"><a class="btn btn-ghost btn-sm" href="${url('admin/trade-accounts.html')}">${icon('plus', 16)}Add provider</a></div></div>
      <div class="hscroll"><table class="t"><thead><tr><th>Provider</th><th>Tyres with us</th><th>Sold, to collect</th><th>Last stock check</th><th>Reliability</th><th>Status</th></tr></thead><tbody>
        ${P.providerRows(s, t).map((x) => `<tr><td><strong class="nw">${esc(x.provider.name)}</strong><div class="mini nw">${esc(x.provider.area)}${x.provider.kind && x.provider.kind !== 'provider' ? ' · ' + esc(x.provider.kind) : ''}</div></td>
          <td>${x.hidden && !x.site ? `<span class="nw bad">${x.hidden} hidden</span>` : `<span class="nw">${x.site} at site</span>${x.hidden ? `<div class="mini bad">${x.hidden} hidden</div>` : ''}`}${x.base ? `<div class="mini">${x.base} at the base</div>` : ''}</td>
          <td>${x.toCollect}</td><td><span class="nw${x.overdue ? ' bad' : ''}">${esc(dateShort(x.lastCheck))}${x.overdue ? ' (late)' : ''}</span></td><td><span class="nw${x.provider.reliability.notFound ? ' bad' : ''}">${esc(x.reliability)}</span></td>
          <td><span class="badge ${x.status[1]}">${esc(x.status[0])}</span></td></tr>`).join('')}
      </tbody></table></div>
      <div class="cardf">Providers confirm their stock every ${s.settings.stockCheckDays} days. Tyres not confirmed are hidden from the shop until they are. Ending a provider hides all their unsold tyres at once.</div>
    </section>
    <div class="cols">
      <div class="c3"><section class="card" style="overflow:hidden" aria-labelledby="h-inc">
        <div class="cardh"><div><h2 class="d" id="h-inc">Retailer incentive, ${esc(name)}</h2><div class="s">For tyres Tyrewow takes or buys outright. Separate from provider payouts.</div>
          ${can(r, 'partners', 'X') ? `<div class="acts under"><button type="button" class="btn btn-ghost btn-sm" data-action="inc-sheet">${icon('download', 16)}Export payout sheet</button></div>` : ''}</div></div>
        <div class="hscroll"><table class="t"><thead><tr><th>Retailer</th><th class="r">Taken</th><th class="r">Rejected</th><th class="r">Due</th><th class="r"><span class="sr-only">Paid</span></th></tr></thead><tbody>
          ${inc.map((x) => `<tr><td><strong class="nw">${esc(x.name)}</strong><div class="mini">${esc(x.area)}</div></td><td class="r">${x.taken}</td><td class="r">${x.rejected}</td>
            <td class="r"><strong class="nw">$[amount]</strong><div class="mini nw">at $[rate] per tyre</div></td>
            <td class="r">${x.paidAt ? `<span class="badge b-green">Paid ${esc(dateShort(x.paidAt))}</span>` : can(r, 'partners', 'E') ? `<button type="button" class="btn btn-ghost btn-sm" data-action="inc-paid" data-arg="${esc(x.site)}">Mark paid</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No tyres taken from retailers this month yet.</td></tr>'}
        </tbody></table></div>
        <div class="cardf">Counts come from the driver's sourcing runs (A2). The incentive rule and rate are set with the client.</div>
      </section></div>
      <div class="c2"><section class="card" style="overflow:hidden" aria-labelledby="h-shops">
        <div class="cardh"><div><h2 class="d" id="h-shops">Installer shops</h2><div class="s">Shown in the shop list at checkout. Fitting fee [TBC].</div></div></div>
        <div class="hscroll"><table class="t"><thead><tr><th>Shop</th><th class="r">Jobs</th><th class="r">Fitted</th><th>Status</th></tr></thead><tbody>
          ${P.installerRows(s, t).map((x) => `<tr><td><strong class="nw">${esc(x.shop.name)}</strong><div class="mini">${esc(x.shop.area)}</div></td><td class="r">${x.stats.jobs}</td><td class="r">${x.stats.fitted}</td><td><span class="badge ${x.status[1]}">${x.status[0]}</span></td></tr>`).join('')}
        </tbody></table></div>
      </section></div>
    </div>`);
}

// ---------- Actions ----------
function statementPdf(s, st) {
  const p = P.providerById(s, st.providerId);
  const lines = P.statementLines(s, st);
  const rows = lines.length ? lines.map((l) => `<tr><td>${esc(l.serial)}</td><td>${esc(l.model ? `${l.model.brand} ${l.model.model}` : '')}, ${esc(l.size)}</td><td>${l.soldAt ? esc(dateShort(l.soldAt)) : ''}</td><td>${l.collectedAt ? esc(dateShort(l.collectedAt)) : ''}</td><td>$[payout]</td></tr>`).join('')
    : `<tr><td colspan="5">${statementCount(st)} tyres. [Line detail from the payout records]</td></tr>`;
  printSheet(`Statement ${p.name}, ${monthLabel(st.month)}`, `<p>${esc(p.address || '')} · ${esc(st.status)}</p>
    <table><thead><tr><th>Serial</th><th>Tyre</th><th>Sold</th><th>Collected</th><th>Payout</th></tr></thead><tbody>${rows}
    ${st.adjustments.map((a) => `<tr><td>Deduction</td><td colspan="3">${esc(a.serial ? a.serial + ', ' : '')}${esc(a.reason)}</td><td>– $[payout]</td></tr>`).join('')}</tbody></table>
    <p><strong>Total: $[amount]</strong></p><p>GST on payouts follows the provider's GST registration and the consignment agreement [to confirm with the accountant].</p>`);
}
function approve(ids) {
  const done = write((st) => {
    const msgs = [];
    const ok = ids.filter((id) => { const x = st.statements.find((y) => y.id === id); return x && x.status === 'Draft'; });
    ok.forEach((id) => { const m = approveStatement(st, id, now()); if (m) msgs.push(m); });
    return { result: ok, audit: audit(`Approved ${plural(ok.length, 'statement')}: ${ok.join(', ')}`), messages: msgs };
  });
  toast(done.length ? `${plural(done.length, 'statement')} approved. Each provider can now see it and is emailed.` : 'No statements were ticked.');
}
delegate(root, {
  review: (id) => { selId = id; const u = new URL(location.href); u.searchParams.set('statement', id); history.replaceState(null, '', u); render(); const el = document.getElementById('stm'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  approve: (id) => approve([id]),
  'approve-checked': () => {
    const s = getState();
    const drafts = P.monthStatements(s, month).filter((x) => x.status === 'Draft');
    if (!drafts.length) { toast(`No draft statements for ${monthLabel(month)}.`); return; }
    const m = openModal({
      title: 'Approve checked statements', sub: `${monthLabel(month)}. Untick any statement that still needs checking.`,
      body: `<div class="ck-list">${drafts.map((x) => `<label class="ck-row"><input type="checkbox" value="${esc(x.id)}" checked><span><strong>${esc(P.providerById(s, x.providerId).name)}</strong><span class="mini"> · ${plural(statementCount(x), 'tyre')}${x.adjustments.length ? ', ' + P.adjustmentText(x) : ''}</span></span></label>`).join('')}</div>`,
      actions: [{ label: 'Cancel' }, { label: 'Approve', cls: 'btn-primary', onClick: (close) => {
        const ids = Array.from(m.el.querySelectorAll('.ck-row input:checked')).map((i) => i.value);
        close(); approve(ids);
      } }]
    });
  },
  'bank-file': () => {
    const s = getState();
    const ids = s.statements.filter((x) => x.month === month && x.status === 'Approved').map((x) => x.id);
    if (!ids.length) { toast('Approve statements first: the payment file includes approved statements only.'); return; }
    downloadText(`tyrewow-payments-${month}.csv`, bankFileCsv(s, ids), 'text/csv');
    write(() => ({ audit: audit(`Exported the bank payment file for ${monthLabel(month)} (${plural(ids.length, 'statement')})`) }));
    toast(`Bank payment file for ${plural(ids.length, 'statement')} downloaded. Pay from the bank, then mark each one paid.`);
  },
  paid: (id) => {
    const s = getState(); const st = s.statements.find((x) => x.id === id);
    const m = openModal({
      title: 'Mark paid', sub: `${P.providerById(s, st.providerId).name}, ${monthLabel(st.month)}`,
      body: `<div class="fld"><label for="ref">Bank reference</label><input class="in" id="ref" value="SET-${esc(st.month)}"><span class="hint">The provider is emailed with this reference.</span></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Mark paid', cls: 'btn-primary', onClick: (close) => {
        const ref = m.el.querySelector('#ref').value.trim();
        if (!ref) { m.el.querySelector('#ref').setAttribute('aria-invalid', 'true'); return; }
        write((x) => { const msg = markPaid(x, id, ref, now()); return { audit: audit(`Marked ${id} paid, reference ${ref}`), messages: msg ? [msg] : [] }; });
        close(); toast('Marked paid. The provider is emailed.');
      } }]
    });
  },
  adjust: (id) => {
    const s = getState(); const st = s.statements.find((x) => x.id === id);
    const m = openModal({
      title: 'Add adjustment', sub: `${P.providerById(s, st.providerId).name}, ${monthLabel(st.month)}`,
      body: `<div class="fld"><label for="adj-s">Tyre serial (if it is about one tyre)</label><input class="in" id="adj-s" placeholder="TW-000000" autocomplete="off"></div>
        <div class="fld" style="margin-top:12px"><label for="adj-r">Reason</label><textarea class="in" id="adj-r" rows="3"></textarea><span class="hint">The provider sees this reason on their statement. The amount stays $[payout] until the client sets payouts.</span></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Add adjustment', cls: 'btn-primary', onClick: (close) => {
        const serial = m.el.querySelector('#adj-s').value.trim().toUpperCase();
        const reason = m.el.querySelector('#adj-r').value.trim();
        if (!reason) { m.el.querySelector('#adj-r').setAttribute('aria-invalid', 'true'); return; }
        write((x) => { P.addStatementAdjustment(x, id, serial, reason); return { audit: audit(`Added an adjustment to ${id}: ${reason}`) }; });
        close(); toast('Adjustment added.');
      } }]
    });
  },
  pdf: (id) => { const s = getState(); statementPdf(s, s.statements.find((x) => x.id === id)); },
  'inc-paid': (site) => {
    write((st) => { const r = P.markIncentivePaid(st, month, site, now()); return { audit: audit(`Marked the ${monthLabel(month)} retailer incentive paid: ${r.name}`) }; });
    toast('Retailer incentive marked paid.');
  },
  'inc-sheet': () => {
    const rows = [['Retailer', 'Month', 'Taken', 'Rejected', 'Due', 'Paid']].concat(P.retailerIncentive(getState(), month).map((x) => [x.name, monthLabel(month), x.taken, x.rejected, '[amount]', x.paidAt ? dateShort(x.paidAt) : '']));
    downloadText(`tyrewow-retailer-incentive-${month}.csv`, rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
    toast('Payout sheet downloaded.');
  }
});
root.addEventListener('change', (e) => {
  if (e.target.id === 'a7m') { month = e.target.value; selId = null; const u = new URL(location.href); u.searchParams.set('month', month); u.searchParams.delete('statement'); history.replaceState(null, '', u); render(); return; }
});

if (allowed) { render(); subscribe(render); }
