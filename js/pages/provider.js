// T6 My stock and payouts (provider portal): sold tyres to set aside within the provider's working hours,
// the tyres kept at the site with the 14-day stock check, monthly statements and message settings.
// Providers see only their own tyres and payouts: never customer details or Tyrewow's sale price.
import { boot } from '../boot.js';
import { getState, subscribe, write, now, actor } from '../store.js';
import * as P from '../logic/partners.js';
import { setAside, cannotFind, confirmStock, statementCount, monthLabel, notFoundMessage } from '../logic/providers.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { dateShort, dayShort, dayMed, time, plural, money } from '../ui/format.js';
import { stockImage } from '../ui/tyre-art.js';
import { openModal, confirmModal } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { printSheet } from '../ui/print.js';
import { switchRow } from '../ui/switch.js';
import { startOfDay } from '../logic/time.js';

boot();
const root = document.getElementById('page-root');
const where = 'My stock and payouts';
const audit = (what) => ({ portal: 'provider', who: actor('trade'), where, what });
const modelOf = (s, t) => s.catalogue.find((m) => m.id === t.modelId) || {};
const payout = (t) => (t.payout == null ? '$[payout]' : money(t.payout));
const soldText = (t) => (startOfDay(t.soldAt) === startOfDay(now()) ? `sold today ${time(t.soldAt)}` : `sold ${dateShort(t.soldAt)}`);
const daysText = (days) => days.map((d) => dayMed(d)).join(' and ');

function saRow(s, t) {
  const m = modelOf(s, t);
  let right;
  if (t.status === 'awaiting-provider') {
    const late = t.setAsideBy && t.setAsideBy <= now();
    const by = !t.setAsideBy ? '' : startOfDay(t.setAsideBy) === startOfDay(now()) ? time(t.setAsideBy) : `${time(t.setAsideBy)} ${dayShort(t.setAsideBy)}`;
    right = `<div class="sa-acts">${by ? `<span class="badge b-red">${late ? 'Late: was due ' + esc(by) : 'By ' + esc(by)}</span>` : ''}
      <button type="button" class="btn btn-primary" data-action="set-aside" data-arg="${esc(t.serial)}">${icon('check', 18)}Set aside</button>
      <button type="button" class="btn btn-ghost" data-action="not-found" data-arg="${esc(t.serial)}">Cannot find it</button></div>`;
  } else if (t.status === 'set-aside') {
    right = `<span class="sa-done">${icon('check', 18)}Set aside ${esc(dateShort(t.setAsideAt))}, ${esc(time(t.setAsideAt))}</span>`;
  } else {
    right = `<span class="sa-gone">${icon('warn', 18)}Reported not found. Tyrewow is offering the customer another tyre.</span>`;
  }
  return `<div class="sa-row"><div class="sa-img">${stockImage(52)}</div>
    <div class="sa-t"><strong>${esc(t.serial)} · ${esc(m.brand)} ${esc(m.model)}</strong>
      <div class="sub">${esc(P.sizeOf(m))} · ${Number(t.tread).toFixed(1)} mm · <b>${esc(t.bay)}</b> · ${esc(soldText(t))}</div></div>${right}</div>`;
}

function render() {
  const s = getState();
  const acc = P.accountOf(s);
  if (!acc || !acc.providerId) {
    patch(root, `<div class="pt-head"><div><h1 class="d page-title">My stock and payouts</h1></div></div>
      <div class="note">${icon('info', 18)}<span>${esc(acc ? acc.name : 'This account')} is not a provider, so there is no stock with Tyrewow to show. Choose a provider account in the demo bar, such as Mt Roskill Tyres.</span></div>`);
    return;
  }
  const v = P.providerView(s, acc.providerId, now());
  const p = v.provider;
  const prefs = P.prefsOf(p);
  const contact = acc.contact || p.contact || {};
  const showAll = session.get('t6-all', false);
  const rows = showAll ? v.stock : v.stock.slice(0, 6);
  const lastName = P.monthName(v.lastKey);
  const n = v.stock.length;
  const note = P.deductionNote(s, v.statements);
  patch(root, `<div class="pt-head"><div><h1 class="d page-title">My stock and payouts</h1>
      <div class="pt-lead">Tyres ${esc(p.name)} keeps for Tyrewow until they sell. When one sells, set it aside; we collect it and pay you for it in your monthly statement.</div></div>
      <span class="badge b-amber pt-badge">${icon('store', 15)}Provider</span></div>
    ${v.overdue ? `<div class="pt-alert" role="alert">${icon('warn', 22)}<div class="t"><strong>Stock check overdue</strong>Your stock check was due ${esc(dateShort(v.due))}. ${v.hidden ? `${plural(v.hidden, 'tyre')} ${v.hidden === 1 ? 'is' : 'are'} hidden from the shop until you confirm ${v.hidden === 1 ? 'it is' : 'they are'} still here.` : 'Please confirm your tyres are still here.'}</div>
      <button type="button" class="btn btn-primary" data-action="confirm">${icon('check', 18)}Confirm all ${n} still here</button></div>` : ''}
    <section class="card pad sa-card" aria-labelledby="h-sa">
      <div class="sa-h"><span class="ico">${icon('clock', 20)}</span><div style="flex:1"><h2 class="d" id="h-sa">To set aside</h2>
        <div class="s">Please put these tyres aside within ${s.settings.setAsideHours} work hours of the sale.${v.days.length ? ` We collect them on ${esc(daysText(v.days))}.` : ''}</div></div>
</div>
      ${v.sold.length ? `<div class="sa-list">${v.sold.map((t) => saRow(s, t)).join('')}</div>` : '<p class="sa-empty">Nothing to set aside. We text you when one of your tyres sells.</p>'}
    </section>
    <div class="ptiles">
      <div class="card pad ptile"><span class="ti">${icon('box', 20)}</span><div><div class="lbl">Listed with Tyrewow</div><div class="d tv">${n}</div><div class="ts${v.hidden ? ' bad' : ''}">${v.hidden ? `${v.hidden} hidden until you confirm` : 'At your site, unsold'}</div></div></div>
      <div class="card pad ptile"><span class="ti">${icon('truck', 20)}</span><div><div class="lbl">Sold, to collect</div><div class="d tv">${v.toCollect.length}</div><div class="ts">${v.days.length ? 'Collection ' + esc(v.days.map((d) => dayShort(d)).join(', ')) : 'Nothing to collect'}</div></div></div>
      <div class="card pad ptile"><span class="ti">${icon('check', 20)}</span><div><div class="lbl">Collected in ${esc(lastName)}</div><div class="d tv">${v.lastCount}</div><div class="ts">On your ${esc(lastName)} statement</div></div></div>
      <div class="card pad ptile"><span class="ti">${icon('calendar', 20)}</span><div><div class="lbl">Next stock check</div><div class="d tv">${v.overdue ? 'Overdue' : esc(dateShort(v.due))}</div><div class="ts${v.overdue ? ' bad' : ''}">${v.overdue ? 'Was due ' + esc(dateShort(v.due)) : 'Last confirmed ' + esc(dateShort(p.lastCheck))}</div></div></div>
    </div>
    <section class="card mt18" style="overflow:hidden" aria-labelledby="h-stock">
      <div class="cardh"><div><h2 class="d" id="h-stock">My tyres with Tyrewow</h2>
        <div class="s">Please confirm these every ${s.settings.stockCheckDays} days, next by ${esc(dateShort(v.due))}. Tyres not confirmed are hidden from the shop until you do.</div></div>
        <div class="acts"><button type="button" class="btn btn-primary btn-sm" data-action="confirm"${n ? '' : ' aria-disabled="true"'}>${icon('check', 16)}Confirm all ${n} still here</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="gone"${n ? '' : ' aria-disabled="true"'}>A tyre is no longer here</button></div></div>
      <div class="hscroll"><table class="t tc"><thead><tr><th>Tyre</th><th>Tread</th><th>Kept at</th><th>Listed</th><th class="r">Your payout</th><th>Status</th></tr></thead><tbody>
        ${rows.map((t) => { const m = modelOf(s, t); const b = P.STOCK_BADGE[t.status];
          return `<tr><td><strong class="nw">${esc(m.brand)} ${esc(m.model)}</strong><div class="mini nw">${esc(t.serial)} · ${esc(P.sizeOf(m))} ${esc(m.rating || '')}</div></td>
            <td><span class="nw">${Number(t.tread).toFixed(1)} mm</span><div class="mini">Made ${esc(t.year)}</div></td><td>${esc(t.bay)}</td>
            <td><span class="nw">${t.listedAt ? esc(dateShort(t.listedAt)) : '–'}</span></td><td class="r">${esc(payout(t))}</td><td><span class="badge ${b[1]}">${b[0]}</span></td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">No tyres at your site yet.</td></tr>'}
      </tbody></table></div>
      <div class="cardf">${n > 6 ? `Showing ${rows.length} of ${n}. ` : ''}Your payout for each tyre was agreed when it was listed and does not change.${n > 6 ? ` <button type="button" class="linkbtn" style="min-height:0" data-action="all">${showAll ? 'Show fewer' : 'Show all ' + n}</button>` : ''}</div>
    </section>
    <div class="cols">
      <div class="c3"><section class="card" style="overflow:hidden" aria-labelledby="h-st">
        <div class="cardh"><div><h2 class="d" id="h-st">Statements</h2><div class="s">One statement a month for the tyres we collected. Paid to your bank account.</div></div></div>
        <div class="hscroll"><table class="t tc"><thead><tr><th>Month</th><th class="r">Tyres</th><th class="r">Payout</th><th>Status</th><th class="r"><span class="sr-only">Download</span></th></tr></thead><tbody>
          ${v.statements.map((st) => { const x = P.providerStatementStatus(st); const adj = st.adjustments.length;
            return `<tr><td><strong>${esc(monthLabel(st.month))}</strong></td><td class="r">${statementCount(st)}${adj ? `<div class="mini">${adj} ${adj === 1 ? 'deduction' : 'deductions'}</div>` : ''}</td><td class="r">$[amount]</td>
              <td><span class="badge ${x.cls}">${x.paid && st.paidAt ? 'Paid ' + esc(dateShort(st.paidAt)) : x.label}</span>${x.paid && st.reference ? `<div class="mini">Ref ${esc(st.reference)}</div>` : ''}</td>
              <td class="r"><button type="button" class="btn btn-ghost btn-sm" data-action="pdf" data-arg="${esc(st.id)}">${icon('download', 15)}PDF</button></td></tr>`; }).join('') || '<tr><td colspan="5" class="muted">Your first statement comes after your first tyre is collected.</td></tr>'}
        </tbody></table></div>
        <div class="cardf">${esc(note)}${note ? ' ' : ''}Bank account: ${p.bank ? '••• ' + esc(p.bank) : 'not added yet'}.${p.bankPending ? ' New account waiting for Finance to check.' : ''} <button type="button" class="linkbtn" style="min-height:0" data-action="bank">${p.bank ? 'Change' : 'Add'}</button></div>
      </section></div>
      <div class="c2"><section class="card pad" aria-labelledby="h-msg"><h2 class="d" id="h-msg" style="font-size:22px">Messages</h2>
        ${switchRow(prefs.textSold, 'pref', 'textSold', 'Text me when a tyre sells', `${contact.phone || contact.mobile || '[mobile]'}. Also by email and here in the portal.`)}
        ${switchRow(prefs.emailStatement, 'pref', 'emailStatement', 'Email me when a statement is ready or paid', contact.email || '[email address]')}
        ${switchRow(prefs.remindCheck, 'pref', 'remindCheck', 'Remind me when the stock check is due', '3 days before, and when late.')}
      </section></div>
    </div>
    <div class="tip mt18">${icon('lock', 18)}<span>You see only your own tyres and your payout. Customer details and Tyrewow's sale price are not shown.</span></div>`);
}

function statementPdf(s, st) {
  const p = P.providerById(s, st.providerId);
  const lines = P.statementLines(s, st);
  const rows = lines.length ? lines.map((l) => `<tr><td>${esc(l.serial)}</td><td>${esc(l.model ? l.model.brand + ' ' + l.model.model : '')}, ${esc(l.size)}</td><td>${l.collectedAt ? esc(dateShort(l.collectedAt)) : ''}</td><td>${l.payout == null ? '$[payout]' : esc(money(l.payout))}</td></tr>`).join('')
    : `<tr><td colspan="4">${statementCount(st)} tyres collected. [Line detail from the payout records]</td></tr>`;
  const ded = st.adjustments.map((a) => `<tr><td>Deduction</td><td colspan="2">${esc(a.serial ? a.serial + ', ' : '')}${esc(a.reason)}</td><td>– $[payout]</td></tr>`).join('');
  printSheet(`Statement ${monthLabel(st.month)}`, `<p><strong>${esc(p.name)}</strong><br>${esc(p.address || '')}</p>
    <table><thead><tr><th>Serial</th><th>Tyre</th><th>Collected</th><th>Payout</th></tr></thead><tbody>${rows}${ded}</tbody></table>
    <p><strong>Total for ${esc(monthLabel(st.month))}: $[amount]</strong>${st.reference ? `<br>Paid ${esc(dateShort(st.paidAt))}, reference ${esc(st.reference)}` : ''}</p>
    <p>GST on payouts follows your GST registration and the consignment agreement [to confirm with the accountant].</p>`);
}

delegate(root, {
  'set-aside': (serial) => {
    const run = write((st) => { const r = setAside(st, serial, now()); return { result: r, audit: audit(`Set aside ${serial}`) }; });
    toast(run ? `${serial} set aside. We collect it on ${dayMed(run.day)}.` : `${serial} is already set aside.`);
  },
  'not-found': async (serial) => {
    const ok = await confirmModal({ title: `Cannot find ${serial}?`, text: 'Tyrewow staff are told at once and offer the customer the next best match. It is noted on your record, so please look again before you confirm.', ok: 'I cannot find it', danger: true });
    if (!ok) return;
    write((st) => { cannotFind(st, serial, now()); const m = notFoundMessage(st, serial); return { audit: audit(`Cannot find ${serial}`), messages: m ? [m] : [] }; });
    toast('Thanks. Tyrewow staff are offering the customer another tyre.');
  },
  confirm: () => {
    const s = getState();
    const acc = P.accountOf(s);
    const n = write((st) => { const k = confirmStock(st, acc.providerId, now()); return { result: k, audit: audit(`Confirmed all tyres still here${k ? ` (${k} back on the shop)` : ''}`) }; });
    const v = P.providerView(getState(), acc.providerId, now());
    toast(`Thanks. ${plural(v.stock.length, 'tyre')} confirmed${n ? `, ${n} back on the shop` : ''}. Next check by ${dateShort(v.due)}.`);
  },
  gone: () => {
    const s = getState();
    const acc = P.accountOf(s);
    const stock = P.siteStock(s, acc.providerId);
    const m = openModal({
      title: 'A tyre is no longer here', sub: 'It comes off the shop at once.',
      body: `<div class="fld"><label for="gone-t">Which tyre?</label><select class="in" id="gone-t">${stock.map((t) => { const md = modelOf(s, t); return `<option value="${esc(t.serial)}">${esc(t.serial)} · ${esc(md.brand)} ${esc(md.model)}, ${esc(P.sizeOf(md))} (${esc(t.bay)})</option>`; }).join('')}</select></div>
        <fieldset style="border:0;padding:0;margin:14px 0 0"><legend class="lbl" style="margin-bottom:8px">What happened?</legend>${P.PROVIDER_GONE.map((r, i) => `<label style="display:flex;gap:10px;align-items:center;min-height:40px"><input type="radio" name="gone-r" value="${esc(r)}"${i ? '' : ' checked'}> ${esc(r)}</label>`).join('')}</fieldset>`,
      actions: [{ label: 'Cancel' }, { label: 'Take it off the shop', cls: 'btn-primary', onClick: (close) => {
        const serial = m.el.querySelector('#gone-t').value;
        const reason = m.el.querySelector('input[name=gone-r]:checked').value;
        write((st) => { P.noLongerHere(st, serial, reason, now()); return { audit: audit(`Reported ${serial} no longer here: ${reason}`) }; });
        close(); toast(`${serial} is off the shop. Tyrewow staff can see why.`);
      } }]
    });
  },
  all: () => { session.set('t6-all', !session.get('t6-all', false)); render(); },
  pdf: (id) => { const s = getState(); statementPdf(s, s.statements.find((x) => x.id === id)); },
  bank: () => {
    const s = getState();
    const acc = P.accountOf(s);
    const m = openModal({
      title: 'Bank account for payouts', sub: 'Finance checks a new account before the next payout.',
      body: `<div class="fld"><label for="bk">Bank account number</label><input class="in" id="bk" inputmode="numeric" autocomplete="off" placeholder="00-0000-0000000-00"></div>
        <div class="fld" style="margin-top:12px"><label for="gstn">GST number</label><input class="in" id="gstn" autocomplete="off" placeholder="000-000-000"></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Send to Finance', cls: 'btn-primary', onClick: (close) => {
        const v = m.el.querySelector('#bk').value.replace(/\D/g, '');
        if (v.length < 8) { m.el.querySelector('#bk').setAttribute('aria-invalid', 'true'); return; }
        write((st) => { const p = P.providerById(st, acc.providerId); p.bankPending = v.slice(-4); return { audit: audit('Sent a new bank account to Finance') }; });
        close(); toast('Sent. Finance checks it before your next payout.');
      } }]
    });
  },
  pref: (k) => {
    const s = getState();
    const acc = P.accountOf(s);
    write((st) => { const p = P.providerById(st, acc.providerId); const prefs = P.prefsOf(p); prefs[k] = !prefs[k]; p.prefs = prefs; return { audit: audit(`Message setting changed: ${k}`) }; });
  }
});

render();
subscribe(render);
