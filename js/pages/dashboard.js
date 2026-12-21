// T3 Trade dashboard: what the signed-in trade account needs today, by role. Buyers see open orders, Deals and
// recent orders; installers see fitting jobs for their shop; providers see sold tyres to set aside and their stock.
// "?signin=<account>" signs that account in (the link in the T2 approval email).
import { boot } from '../boot.js';
import { getState, subscribe, write, now, actor, setPerson } from '../store.js';
import * as T from '../logic/trade.js';
import * as P from '../logic/partners.js';
import { setAside, runOf } from '../logic/providers.js';
import { startOfDay, nz } from '../logic/time.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { url } from '../paths.js';
import { money, dateShort, dayShort, dayMed, time, plural } from '../ui/format.js';
import { brandLogo, stockImage } from '../ui/tyre-art.js';
import { toast } from '../ui/toast.js';

const params = new URLSearchParams(location.search);
const signin = params.get('signin');
if (signin && getState().tradeAccounts.some((a) => a.id === signin && a.status !== 'Suspended') && getState().persons.trade !== signin) setPerson('trade', signin);
if (signin) history.replaceState(null, '', location.pathname);
boot();
const root = document.getElementById('page-root');
const modelOf = (s, t) => s.catalogue.find((m) => m.id === t.modelId) || {};
const custOf = (s, o) => s.customers.find((c) => c.id === o.customerId) || o.contact || {};
const shortName = (c) => `${c.first || ''} ${c.last ? String(c.last).charAt(0) + '.' : ''}`.trim();

function statusBadge(s, o) {
  const st = T.tradeStatus(s, o);
  if (st.key === 'preparing' && st.ready) return `<span class="badge b-amber">Ready from ${esc(dateShort(st.ready))}</span>`;
  return `<span class="badge ${st.cls}">${st.check ? icon('check', 14) : ''}${esc(st.label)}</span>`;
}

function soldWhen(t) {
  const at = t.soldAt || now();
  if (startOfDay(at) !== startOfDay(now())) return `on ${dayShort(at)}`;
  return nz(at).h < 12 ? 'this morning' : 'this afternoon';
}
const byText = (ms) => (startOfDay(ms) === startOfDay(now()) ? time(ms) : `${time(ms)} ${dayShort(ms)}`);

function providerAlert(s, acc) {
  if (!acc.roles.includes('Provider') || !acc.providerId) return '';
  const waiting = P.toSetAside(s, acc.providerId, now()).filter((t) => t.status === 'awaiting-provider');
  if (!waiting.length) return '';
  const first = waiting[0];
  const by = waiting.map((t) => t.setAsideBy).filter(Boolean).sort((a, b) => a - b)[0];
  const late = by && by <= now();
  const one = waiting.length === 1;
  const head = `${waiting.length} of your tyres sold ${soldWhen(first)}. Please set ${one ? 'it' : 'them'} aside${by ? ` by ${byText(by)}` : ''}.`;
  const lines = waiting.map((t) => { const m = modelOf(s, t); return `${t.serial} ${m.brand} ${m.model}, ${P.sizeOf(m)}, ${t.bay}`; }).join('; ');
  const run = runOf(s, first.serial);
  let collect = '';
  if (run) {
    const others = P.toSetAside(s, acc.providerId, now()).filter((t) => t.status === 'set-aside' && run.stops.includes(t.serial)).length;
    collect = ` We collect ${one ? 'it' : 'them'} on ${dayMed(run.day)}${others ? ` with the ${plural(others, 'tyre')} already set aside` : ''}.`;
  }
  return `<div class="card t3-alert" role="${late ? 'alert' : 'status'}"><span class="ico">${icon('bell', 20)}</span>
    <div class="t"><strong>${esc(head)}</strong><div class="s">${esc(lines)}.${esc(collect)}</div></div>
    ${one ? `<button type="button" class="btn btn-primary" data-action="set-aside" data-arg="${esc(first.serial)}">${icon('check', 18)}Set aside</button>` : ''}
    <a class="btn btn-ghost" href="${url('trade/provider.html')}">Open my stock</a></div>`;
}

const tile = (ico, label, value, sub) => `<div class="card pad t3-tile"><span class="ti">${icon(ico, 20)}</span><div><div class="lbl">${esc(label)}</div><div class="d tv">${esc(value)}</div><div class="ts">${esc(sub)}</div></div></div>`;

function dealCard(s, c) {
  const m = c.model;
  const href = url(`trade/shop.html?size=${encodeURIComponent(T.sizeOf(m))}&filter=deals`);
  return `<a class="card pad dealc" href="${href}" aria-label="${esc(`${c.label}: ${m.brand} ${m.model} ${T.sizeOf(m)}, ${money(c.trade)} plus GST`)}">
    <div class="top">${brandLogo(m.brand, 30)}<span class="badge b-amber">${icon('tag', 14)}${esc(c.label)}</span></div>
    <div class="mid"><div class="timg">${stockImage(58)}</div><div><div class="d sz">${esc(T.sizeOf(m))} ${esc(m.rating || '')}</div><div class="nm">${esc(m.brand)} ${esc(m.model)}</div></div></div>
    <div class="bot"><span><span class="d price-l">${money(c.trade)}</span> <span class="gst">+ GST</span></span>${c.retail > c.trade ? `<span class="was">Retail ${money(c.retail)}</span>` : ''}</div></a>`;
}

function render() {
  const s = getState();
  const acc = P.accountOf(s);
  if (!acc) {
    patch(root, `<h1 class="d page-title">Trade dashboard</h1><div class="note mt18">${icon('info', 18)}<span>No trade account is signed in. Choose one in the demo bar, or <a href="${url('trade/apply.html')}">apply for a trade account</a>.</span></div>`);
    return;
  }
  const r = acc.roles;
  const buyer = r.includes('Buyer');
  const installer = r.includes('Installer') && acc.shopId;
  const provider = r.includes('Provider') && acc.providerId;
  const tiles = T.dashboardTiles(s, acc, now(), { shopJobs: P.shopJobs, providerView: P.providerView });
  const badges = [buyer ? '<span class="badge b-navy">Trade buyer</span>' : '', r.includes('Installer') ? `<span class="badge b-blue">${icon('wrench', 14)}Installer partner</span>` : '', r.includes('Provider') ? '<span class="badge b-amber">Provider</span>' : ''].join('');
  const last = buyer ? T.lastOrderModels(s, acc.id) : null;
  const tileHtml = [
    buyer ? tile('box', 'Open orders', tiles.open.n, tiles.open.ready ? `Ready from ${dayShort(tiles.open.ready)}` : 'Nothing on the way') : '',
    installer ? tile('wrench', 'Fitting jobs waiting', tiles.jobs, 'For your shop') : '',
    buyer ? tile('tag', 'Deals live', tiles.deals, 'Trade only') : '',
    provider ? tile('dollar', 'My tyres with Tyrewow', tiles.stock, 'At your site, unsold') : ''
  ].join('');
  const deals = buyer ? T.dealCards(s).slice(0, 3) : [];
  const orders = buyer ? T.tradeOrders(s, acc.id).slice(0, 4) : [];
  const jobs = installer ? P.shopJobs(s, acc.shopId).filter((o) => o.status !== 'Fitted').slice(0, 3) : [];

  let ordersCard = '';
  if (buyer) {
    ordersCard = `<section class="card o" aria-labelledby="h-ro"><div class="cardh2"><h2 class="d" id="h-ro">Recent orders</h2><a href="${url('trade/orders.html')}">All orders</a></div>
      <div class="hscroll"><table class="t"><thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Status</th><th class="r">Total</th></tr></thead><tbody>
      ${orders.map((o) => `<tr><td><a class="rowlink" href="${url('trade/orders.html?id=' + encodeURIComponent(o.id))}">${esc(o.id)}</a></td><td class="nw">${esc(dateShort(o.placedAt))}</td><td class="nw">${esc(plural(T.orderCount(o), 'tyre'))}</td><td>${statusBadge(s, o)}</td><td class="r">${money(T.orderMoney(s, o).total)}</td></tr>`).join('')
        || `<tr><td colspan="5" class="muted">No orders yet. <a href="${url('trade/shop.html')}">Shop trade prices</a>.</td></tr>`}
      </tbody></table></div></section>`;
  }
  let jobsCard = '';
  if (installer) {
    jobsCard = `<section class="card pad j" aria-labelledby="h-fj"><div class="secth"><h2 class="d" id="h-fj" style="font-size:26px">Fitting jobs</h2><a href="${url('trade/fitting-jobs.html')}">All jobs</a></div>
      <div style="margin-top:8px">${jobs.map((o) => { const b = P.JOB_BADGE[P.jobStage(o)]; const n = o.lines.filter((l) => !l.refunded).length;
        const sizes = Array.from(new Set(o.lines.filter((l) => !l.refunded).map((l) => P.sizeOf(modelOf(s, s.tyres.find((t) => t.serial === l.serial) || {}))))).join(', ');
        return `<a class="jobl" href="${url('trade/fitting-jobs.html?id=' + encodeURIComponent(o.id))}"><div><div class="n">${esc(o.id)} · ${esc(shortName(custOf(s, o)))}</div><div class="s">${esc(plural(n, 'tyre'))}, ${esc(sizes)}</div></div><span class="badge ${b[1]}">${esc(b[0])}</span></a>`; }).join('')
        || '<p class="muted" style="margin:10px 0 0;font-size:14px">No fitting jobs waiting. Tyrewow customers who choose your shop at checkout appear here.</p>'}</div></section>`;
  }

  let strip = '';
  if (provider) {
    const v = P.providerView(s, acc.providerId, now());
    const st = v.statements.slice(0, 2);
    const fact = (l, val) => `<div class="f"><span class="lbl">${esc(l)}</span><strong>${esc(val)}</strong></div>`;
    const stText = (x) => { const k = P.providerStatementStatus(x); return `$[amount] · ${k.paid ? 'paid ' + (x.paidAt ? dateShort(x.paidAt) : '') : k.label.toLowerCase()}`.trim(); };
    strip = `<section class="card stockstrip" aria-labelledby="h-ms"><div class="hd"><div style="flex:1 1 320px"><h2 class="d" id="h-ms">My stock and payouts</h2>
        <div class="tr-sub" style="margin-top:4px">You are paid for each tyre when Tyrewow collects it.</div></div>
        <a class="btn btn-ghost btn-sm" href="${url('trade/provider.html')}">${icon('store', 16)}Open my stock and payouts</a></div>
      <div class="sfacts">${fact('Listed at your site', plural(v.stock.length, 'tyre'))}
        ${fact('Sold, to collect', v.toCollect.length ? `${v.toCollect.length}${v.days.length ? ' · ' + v.days.map((d) => dayMed(d)).join(', ') : ''}` : 'None')}
        ${fact('Next stock check', v.overdue ? `Overdue since ${dateShort(v.due)}` : `By ${dateShort(v.due)}`)}
        ${st.map((x, i) => fact(i === 0 ? `${P.monthName(x.month)} statement` : P.monthName(x.month), stText(x))).join('')}</div></section>`;
  }

  patch(root, `<div class="t3-head"><div><h1 class="d tr-h1">Welcome, ${esc(acc.name)}</h1>
      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">${badges}</div></div>
      ${buyer ? `<div class="acts"><a class="btn btn-primary" href="${url('trade/shop.html')}">${icon('search', 18)}Shop trade prices</a>
        <button type="button" class="btn btn-ghost" data-action="reorder"${last ? '' : ' aria-disabled="true"'}>${icon('refresh', 18)}Reorder last order</button></div>` : ''}</div>
    ${providerAlert(s, acc)}
    ${tileHtml ? `<div class="t3-tiles">${tileHtml}</div>` : ''}
    ${buyer ? `<section style="margin-top:28px" aria-labelledby="h-deals"><div class="secth"><h2 class="d" id="h-deals">Deals for you today</h2><a href="${url('trade/shop.html?deals=1')}">See all Deals</a></div>
      ${deals.length ? `<div class="dealrow">${deals.map((c) => dealCard(s, c)).join('')}</div>` : '<p class="muted" style="margin:10px 0 0">No Deals today. New Deals are added most weeks.</p>'}</section>` : ''}
    ${ordersCard || jobsCard ? `<div class="t3-two">${ordersCard}${jobsCard}</div>` : ''}
    ${strip}`);
}

delegate(root, {
  'set-aside': (serial) => {
    const run = write((st) => ({ result: setAside(st, serial, now()), audit: { portal: 'provider', who: actor('trade'), where: 'Trade dashboard', what: `Set aside ${serial}` } }));
    toast(run ? `${serial} set aside. We collect it on ${dayMed(run.day)}.` : `${serial} is already set aside.`);
  },
  reorder: () => {
    const r = write((st) => { const x = T.reorderLast(st, P.accountOf(st), now()); return { result: x, audit: x.ok ? { portal: 'trade', who: actor('trade'), where: 'Trade dashboard', what: `Reorder last order ${x.order.id}: ${x.added} tyres held` } : null }; });
    if (!r.ok) { toast(r.reason === 'none' ? 'There is no earlier order to repeat yet.' : `None of the tyres from ${r.order.id} are available now.`); return; }
    session.set('t8-flash', T.reorderMessage(r));
    location.href = url('trade/shop.html');
  }
});

render();
subscribe(render);
