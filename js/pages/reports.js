// A17 Reports: sales, stock and sourcing at a glance, with sample figures (logic/reports.js says which parts
// are live). Grades appear here because reports are staff only. Export CSV writes every table to one file.
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { currentStaff, can } from '../ui/shell-admin.js';
import * as R from '../logic/reports.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { money } from '../ui/format.js';
import { downloadText } from '../ui/download.js';
import { switchBtn } from '../ui/switch.js';
import { toast } from '../ui/toast.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
let period = session.get('a17-period', '30');
const n = (x) => Number(x).toLocaleString('en-NZ');
const usd = (x) => '$' + n(x);
const tile = (ico, label, value, sub) => `<div class="card pad stile"><span class="ti">${icon(ico, 20)}</span><div><div class="lbl">${esc(label)}</div><div class="d tv">${esc(value)}</div><div class="ts">${esc(sub)}</div></div></div>`;

function bars(list, color, label) {
  const max = Math.max(...list.map(([, v]) => v));
  return `<div class="rp-bars" role="img" aria-label="${esc(label)}: ${list.map(([k, v]) => `${k} ${v}`).join(', ')}">
    ${list.map(([k, v]) => `<div class="rp-bar"><span class="v">${v}</span><span class="b" style="height:${Math.round((v / max) * 170)}px;background:${color}"></span><span class="k">${esc(k)}</span></div>`).join('')}</div>`;
}
const seg = (on) => `<span class="rp-seg" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i${i < on ? ' class="on"' : ''}></i>`).join('')}</span>`;

function render() {
  if (!allowed) return;
  const s = getState();
  const rep = R.reportFor(s, period, now());
  const t = rep.tiles;
  const canX = can(currentStaff().role, 'reports', 'X');
  patch(root, `<div class="pg-head"><div><h1 class="d page-title">Reports</h1><div class="pg-sub">Sales, stock and sourcing at a glance. Sample figures.</div></div>
      ${canX ? `<div class="acts"><button type="button" class="btn btn-ghost btn-sm" data-action="export">${icon('download', 16)}Export CSV</button></div>` : ''}</div>
    <div class="chiprow" role="group" aria-label="Period" style="margin-bottom:18px">${R.PERIODS.map(([k, l]) => `<button type="button" class="chip${period === k ? ' on' : ''}" aria-pressed="${period === k}" data-action="period" data-arg="${k}">${esc(l)}</button>`).join('')}</div>
    ${period === 'custom' ? `<div class="card pad rp-custom"><div class="fld"><label for="rp-from">From</label><input class="in" id="rp-from" type="date" value="2025-10-12"></div><div class="fld"><label for="rp-to">To</label><input class="in" id="rp-to" type="date" value="2025-11-11"></div><p class="mini2" style="margin:0;align-self:center" data-demo-only>Sample figures: a custom range shows the 30-day sample.</p></div>` : ''}
    <div class="stiles">${tile('dollar', 'Sales (excl. GST)', usd(t.sales), `Retail ${usd(t.retail)}, trade ${usd(t.trade)}`)}${tile('box', 'Tyres sold', n(t.sold), `Retail ${t.soldR}, trade ${t.soldT}`)}${tile('layers', 'Tyres in stock', n(t.stock), `Average ${t.shelfDays} days on shelf`)}${tile('check', 'Kept after inspection', t.kept + '%', `Rejects: ${t.rejects}% of tyres taken`)}</div>
    <div class="rp-two">
      <section class="card pad" aria-labelledby="h-wk"><div class="rp-h"><h2 class="d" id="h-wk">Tyres sold per week</h2><span>Last 8 weeks</span></div>${bars(rep.weeks, '#0049E2', 'Tyres sold per week, last 8 weeks')}</section>
      <section class="card pad" aria-labelledby="h-age"><div class="rp-h"><h2 class="d" id="h-age">Stock ageing</h2><span>Days on the shelf</span></div>${bars(rep.ageing, '#12296B', 'Tyres by days on the shelf')}
        <p class="rp-note">${rep.over60} tyres over 60 days. Candidates for Clearance.</p></section>
    </div>
    <div class="rp-two">
      <section class="card pad" aria-labelledby="h-gr"><h2 class="d rp-h2" id="h-gr">Sales by grade (staff only)</h2>
        <div class="hscroll"><table class="t rp-t"><thead><tr><th>Grade</th><th class="r">Sold</th><th class="r">Average price</th><th class="r">Share</th></tr></thead><tbody>
          ${rep.grades.map((g) => `<tr><td><span class="rp-g">${seg(g.bar)}<strong class="d">${esc(g.grade)}</strong></span></td><td class="r">${g.sold}</td><td class="r">${money(g.avg)}</td><td class="r">${g.share}%</td></tr>`).join('')}</tbody></table></div></section>
      <section class="card pad" aria-labelledby="h-rt"><h2 class="d rp-h2" id="h-rt">Sourcing by retailer</h2>
        <div class="hscroll"><table class="t rp-t"><thead><tr><th>Retailer</th><th class="r">Tyres taken</th><th class="r">Kept</th><th class="r">Incentive due</th></tr></thead><tbody>
          ${rep.retailers.map((x) => `<tr><td><strong>${esc(x.name)}</strong></td><td class="r">${x.taken}</td><td class="r">${x.kept}%</td><td class="r">[TBC]</td></tr>`).join('')}</tbody></table></div></section>
    </div>
    <div class="rp-two rp-two-b">
      <section class="card rp-prov" aria-labelledby="h-pv"><div class="pad" style="padding-bottom:12px"><h2 class="d rp-h2" id="h-pv">Providers: stock and payouts</h2>
        <p class="mini2" style="margin:6px 0 0">Consignment tyres kept at provider sites, last 30 days. Days to collect is the average from sale to collection.</p></div>
        <div class="hscroll"><table class="t rp-t"><thead><tr><th>Provider</th><th class="r">At site</th><th class="r">Sold</th><th class="r">Days to collect</th><th class="r">Not found</th><th class="r">Payout</th></tr></thead><tbody>
          ${rep.providers.map((p) => `<tr><td><strong>${esc(p.name)}</strong></td><td class="r">${p.atSite}${p.hidden ? ' (hidden)' : ''}</td><td class="r">${p.sold}</td><td class="r">${p.days.toFixed(1)}</td><td class="r"${p.notFound ? ' style="color:var(--red)"' : ''}>${p.notFound}</td><td class="r">$[amount]</td></tr>`).join('')}</tbody></table></div></section>
      <section class="card pad rp-health" aria-labelledby="h-oh"><h2 class="d rp-h2" id="h-oh">Ordering health</h2><p class="mini2" style="margin:6px 0 14px">Watch these for stock and checkout problems. Last 30 days.</p>
        <div class="rp-hg">${rep.health.map(([l, v, sub]) => `<div class="rp-hi"><div class="lbl">${esc(l)}</div><div class="d">${esc(v)}</div><div class="mini2">${esc(sub)}</div></div>`).join('')}</div></section>
    </div>
    <section class="card pad rp-weekly" aria-label="Send this weekly"><span class="ico">${icon('mail', 20)}</span><div class="t"><strong>Send this weekly</strong><div class="mini2">Monday 7 am to the Owner and Finance roles, as a PDF and CSV.</div></div>
      ${can(currentStaff().role, 'reports', 'E') || currentStaff().role.id === 'Owner' ? switchBtn(s.settings.weeklyReport !== false, 'weekly', '', 'Send this weekly') : ''}
      ${canX ? `<button type="button" class="btn btn-ghost btn-sm" data-action="export">${icon('download', 16)}Export CSV</button>` : ''}</section>`);
}

delegate(root, {
  period(k) { period = k; session.set('a17-period', k); render(); },
  export() {
    const rep = R.reportFor(getState(), period, now());
    downloadText('tyrewow-report.csv', R.reportCsv(rep, R.PERIODS.find(([k]) => k === period)[1]));
    toast('Downloaded tyrewow-report.csv.');
  },
  weekly() {
    const on = getState().settings.weeklyReport === false;
    write((st) => { st.settings.weeklyReport = on; return { audit: { portal: 'admin', where: 'Settings', what: `Turned ${on ? 'on' : 'off'} the weekly report email`, detail: 'Monday 7 am to the Owner and Finance roles' } }; });
    toast(on ? 'The report is sent every Monday at 7 am.' : 'The weekly report is off.');
  }
});
subscribe(render);
render();
