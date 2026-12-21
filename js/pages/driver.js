// A2 Driver app: one phone app for three jobs (BRIEF.md "Business logic 7 and 8").
// Sourcing: 1 pick the site and the job, 2 four photos, 3 check and grade, 4 tag and store (3 and 4 only for
// "List at this site"; tyres taken to the base are graded on A3). 5 Run summary. Collections: 6 the run's stops,
// 7 scan and check, 8 not as listed. Every action goes through write() and leaves an audit entry.
import { boot } from '../boot.js';
import { getState, subscribe, write, now, actor } from '../store.js';
import * as D from '../logic/driver.js';
import { collect, notAsListed } from '../logic/providers.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { dayMed, dayShort, time, plural } from '../ui/format.js';
import { photo, madeYear } from '../ui/tyre-art.js';
import { openModal } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { startOfDay } from '../logic/time.js';
import { message } from '../data/templates.js';
import { asset } from '../paths.js';

boot();
const phone = document.querySelector('.phone');
const root = document.getElementById('main');
const elTitle = document.getElementById('phone-title');
const elSub = document.getElementById('phone-sub');
const elRight = document.getElementById('phone-right');

const GRADES = ['A++', 'A+', 'A', 'B', 'C'];
const PATTERNS = [['Asymmetric', 'Asymmetric'], ['Directional', 'Directional'], ['Non-directional', 'Non-dir.']];
const TOP = ['start', 'collections', 'summary'];
const audit = (what) => ({ portal: 'driver', where: 'Driver app', what });

// ---------- UI state (kept for this tab) ----------
const blank = { screen: 'start', site: null, job: null, more: false, shot: 0, k: 0, draft: null, tagOk: false, errors: {},
  runId: null, stop: null, scanned: null, wrong: null, nal: null, reason: null, probPhoto: false, siteQ: '',
  signin: { step: 'pass', email: '', userId: null, code: null, errors: {} } };
let ui = Object.assign({}, blank, session.get('a2', {}));
if (!ui.signin) ui.signin = Object.assign({}, blank.signin);
const save = () => session.set('a2', ui);
const set = (o) => { Object.assign(ui, o); save(); render(); };

function siteNow(s) { return D.siteById(s, ui.site) || D.sitesFor(s)[0]; }
function jobNow(site) { return D.canListAt(site) ? (ui.job || 'list') : 'base'; }
function runNow(s) {
  const runs = D.driverRuns(s, now());
  return runs.find((r) => r.id === ui.runId) || runs[0] || null;
}
function newDraft(s) {
  const r = D.photoRead(s, ui.k);
  return { modelId: r.modelId, brand: r.brand, model: r.model, size: r.size, rating: r.rating, year: r.year, tread: r.tread.toFixed(1), pattern: r.pattern, grade: '', bay: '' };
}
const tyreText = (s, t) => {
  const m = s.catalogue.find((x) => x.id === t.modelId) || {};
  return `${m.brand} ${m.model}, ${m.size}, ${t.tread == null ? '' : Number(t.tread).toFixed(1) + ' mm, '}Made ${madeYear(t.year)}`;
};

// Deep links from the control page and for screenshots: ?screen=photos|check|tag|summary|collections|scan|nal
(function fromQuery() {
  const q = new URLSearchParams(location.search).get('screen');
  if (!q) return;
  const s = getState();
  ui = Object.assign({}, blank, { site: s.lastSite, job: 'list' });
  if (q === 'photos') Object.assign(ui, { screen: 'photos', shot: 1 });
  if (q === 'check' || q === 'tag') Object.assign(ui, { screen: q, shot: 4, draft: newDraft(s) });
  if (q === 'tag') {
    Object.assign(ui.draft, { grade: 'A+', bay: (D.siteById(s, s.lastSite).bays || []).slice(-1)[0] || '' });
    ui.tagOk = true;
  }
  if (q === 'summary' || q === 'collections') ui.screen = q;
  if (q === 'scan' || q === 'nal') {
    const run = runNow(s);
    const t = run && D.nextToScan(s, run, null);
    if (t) {
      Object.assign(ui, { screen: q, runId: run.id, stop: t.providerId, scanned: q === 'scan' ? t.serial : null, nal: q === 'nal' ? t.serial : null });
      if (q === 'nal') ui.wrong = D.wrongTagFor(s, run, t.providerId);
    } else ui.screen = 'collections';
  }
  save();
}());

// ---------- Pieces ----------
function head(title, sub, right = '') { elTitle.textContent = title; elSub.textContent = sub; elRight.innerHTML = right; }
const closeBtn = (label) => `<button type="button" class="iconbtn ph-x" data-action="cancel" aria-label="${esc(label)}">${icon('close', 20)}</button>`;
const backBtn = (label) => `<button type="button" class="iconbtn ph-x" data-action="back" aria-label="${esc(label)}">${icon('back', 20)}</button>`;
function tabs() {
  const t = [['start', 'Sourcing'], ['collections', 'Collections'], ['summary', 'Run summary']];
  return `<div class="seg d-tabs" role="tablist" aria-label="Driver app">${t.map(([k, l]) => `<button type="button" role="tab" aria-selected="${ui.screen === k}" class="${ui.screen === k ? 'on' : ''}" data-action="tab" data-arg="${k}">${l}</button>`).join('')}</div>`;
}
const opt = (on, action, arg, title, sub = '', extra = '') => `<button type="button" role="radio" aria-checked="${on}" class="opt${on ? ' on' : ''}" data-action="${action}" data-arg="${esc(arg)}">
  <span class="radio${on ? ' on' : ''}"></span><span class="o-t"><strong>${esc(title)}</strong>${sub ? `<span class="o-s">${esc(sub)}</span>` : ''}</span>${extra}</button>`;
const chip = (on, action, arg, label) => `<button type="button" class="chip d-chip${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-action="${action}" data-arg="${esc(arg)}">${esc(label)}</button>`;
const err = (m) => (m ? `<div class="d-err" role="alert">${icon('warn', 15)}<span>${esc(m)}</span></div>` : '');
const thumbs = (t, cls = '') => `<div class="d-thumbs ${cls}">${D.PHOTO_STEPS.map(([k, l]) => `<span class="th"><span class="tb">${photo(t, k, l)}</span>${esc(l)}</span>`).join('')}</div>`;

// ---------- Screens ----------
// "Where are you?": the last used sites, Show all sites, and a search by name or area for a long list.
function siteList(s) {
  const site = siteNow(s);
  const q = ui.siteQ.trim();
  if (q) {
    const found = D.searchSites(s, q);
    if (!found.length) return `<p class="d-none" role="status">No shops match “${esc(q)}”. Check the spelling, or search by suburb.</p>
      <button type="button" class="linkbtn d-more" data-action="site-clear">Clear the search</button>`;
    return `<p class="d-found" role="status">${plural(found.length, 'shop')} found${found.includes(site) ? '' : ` · chosen now: <strong>${esc(site.name)}</strong>`}</p>
      <div class="d-opts" role="radiogroup" aria-labelledby="l-site">${found.map((x) => opt(x.id === site.id, 'site', x.id, x.name, [x.kind, x.area].filter(Boolean).join(' · '), x.id === s.lastSite ? '<span class="badge b-blue">Last used</span>' : '')).join('')}</div>`;
  }
  const sites = D.sitesFor(s);
  let shown = ui.more ? sites : sites.slice(0, 3);
  if (!shown.includes(site)) shown = shown.concat([site]);
  return `<div class="d-opts" role="radiogroup" aria-labelledby="l-site">${shown.map((x) => opt(x.id === site.id, 'site', x.id, x.name, x.kind, x.id === s.lastSite ? '<span class="badge b-blue">Last used</span>' : '')).join('')}</div>
    ${sites.length > shown.length ? `<button type="button" class="linkbtn d-more" data-action="more">Show all sites (${sites.length})</button>` : ''}`;
}

function screenStart(s) {
  const site = siteNow(s);
  const job = jobNow(site);
  head('Sourcing run', dayMed(now()), accountBtn(s));
  const n = D.todayAtSite(s, site.id, now(), job);
  const hint = job === 'list'
    ? `Tyres stay with ${site.name} until they sell. The provider is paid for each tyre when it is collected.`
    : site.providerId
      ? `Tyres go to the base and are graded at receiving. ${site.name} still owns them until they sell.`
      : `${site.name} is a retailer: Tyrewow buys its tyres outright, so they can only be taken to the base. They are graded at receiving.`;
  return `${tabs()}
    <div class="lbl" id="l-site">Where are you?</div>
    <form class="d-search" role="search" data-form="site-search" aria-label="Search shops">
      <span class="d-search-i" aria-hidden="true">${icon('search', 18)}</span>
      <input id="d-site-q" type="search" placeholder="Search shops by name or suburb" value="${esc(ui.siteQ)}" autocomplete="off" enterkeyhint="search" aria-describedby="d-site-h">
      <span id="d-site-h" class="sr-only">The list below changes as you type. Pick a shop to choose it.</span></form>
    <div id="d-site-list" class="d-site-list">${siteList(s)}</div>
    <div class="lbl" id="l-job" style="margin-top:4px">What happens to these tyres?</div>
    <div class="jobs" role="radiogroup" aria-labelledby="l-job">
      <button type="button" role="radio" aria-checked="${job === 'base'}" class="job${job === 'base' ? ' on' : ''}" data-action="job" data-arg="base">${icon('truck', 22)}Take to the base</button>
      <button type="button" role="radio" aria-checked="${job === 'list'}" class="job${job === 'list' ? ' on' : ''}" data-action="job" data-arg="list"${D.canListAt(site) ? '' : ' aria-disabled="true"'}>${icon('tag', 22)}List at this site</button>
    </div>
    <p class="d-hint">${esc(hint)}</p>
    <div class="phone-foot">
      <div class="d-row"><span class="muted">${job === 'list' ? 'Listed here today' : 'Taken to the base today'}</span><strong>${plural(n, 'tyre')}</strong></div>
      <button type="button" class="btn btn-primary btn-block" data-action="add">${icon('plus', 20)}Add tyre</button>
    </div>`;
}

function screenPhotos(s) {
  const site = siteNow(s);
  const i = Math.min(ui.shot, 3);
  const [kind, label, tip] = D.PHOTO_STEPS[i];
  head('Take the photos', site.name, `<span class="badge b-blue">Photo ${i + 1} of 4</span>${closeBtn('Cancel this tyre')}`);
  return `<div class="cam" aria-live="polite">
      <div class="cam-tip">${icon('camera', 18)}<span>${esc(tip)}</span></div>
      <div class="cam-guide g-${kind}"><div class="cam-obj"></div></div>
    </div>
    <div class="phone-foot dark">
      <div class="d-thumbs dk">${D.PHOTO_STEPS.map(([k, l], j) => `<span class="th${j < ui.shot ? ' done' : j === i ? ' cur' : ''}"><span class="tb">${j < ui.shot ? icon('check', 18) : ''}</span>${esc(l)}</span>`).join('')}</div>
      <div class="shut-row"><button type="button" class="linkbtn on-dark" data-action="reject">Reject</button>
        <button type="button" class="shutter" data-action="shoot" aria-label="Take photo ${i + 1} of 4: ${esc(label)}"></button><span class="shut-sp"></span></div>
    </div>`;
}

function screenCheck(s) {
  const d = ui.draft;
  const e = ui.errors || {};
  head('Check and grade', 'Read from the photos. Fix anything wrong.', closeBtn('Cancel this tyre'));
  const read = (lbl, val, arg) => `<button type="button" class="read" data-action="edit-read" data-arg="${arg}" aria-label="${esc(lbl)}: ${esc(val)}. Change"><span class="r-t"><span class="lbl">${esc(lbl)}</span><strong>${esc(val)}</strong></span>${icon('pen', 16)}</button>`;
  return `<div class="d-serial"><div><div class="lbl">Serial (auto)</div><strong>${esc(D.peekSerial(s))}</strong></div><span class="badge b-blue">AI read</span></div>
    <div class="reads">${read('Brand', d.brand, 'model')}${read('Size', `${d.size} ${d.rating}`, 'model')}${read('Model', d.model, 'model')}${read('Made', madeYear(d.year), 'year')}</div>
    <label class="lbl" for="d-tread">Tread depth (measured)</label>
    <div class="d-tread"><input class="in" id="d-tread" type="text" inputmode="decimal" value="${esc(d.tread)}"${e.tread ? ' aria-invalid="true" aria-describedby="e-tread"' : ''}><span class="u">mm</span><span class="mini">Minimum to list: [${s.settings.minTreadMm.toFixed(1)}] mm</span></div>
    ${e.tread ? `<div id="e-tread">${err(e.tread)}</div>` : ''}
    <div class="lbl" id="l-pat">Tread pattern</div>
    <div class="d-chips" role="radiogroup" aria-labelledby="l-pat">${PATTERNS.map(([v, l]) => chip(d.pattern === v, 'pattern', v, l)).join('')}</div>${err(e.pattern)}
    <div class="lbl" id="l-grade">Grade (staff only)</div>
    <div class="d-chips" role="radiogroup" aria-labelledby="l-grade">${GRADES.map((g) => chip(d.grade === g, 'grade', g, g)).join('')}</div>${err(e.grade)}
    <div class="phone-foot"><div class="two">
      <button type="button" class="btn btn-good" data-action="good">${icon('check', 20)}Good</button>
      <button type="button" class="btn btn-line" data-action="reject">Reject</button></div></div>`;
}

function screenTag(s) {
  const site = siteNow(s);
  const d = ui.draft;
  const e = ui.errors || {};
  const serial = D.peekSerial(s);
  head('Tag and store', `${site.name} · listing here`, closeBtn('Cancel this tyre'));
  return `<div class="lbl">1 · Fit the serial tag</div>
    <div class="d-tagc${ui.tagOk ? ' ok' : ''}">${icon('tag', 22)}<div class="tc-t"><strong>${esc(serial)}</strong><div class="mini">${ui.tagOk ? 'Tag scanned and matched' : 'Fit the tag on the tyre, then scan it.'}</div></div>
      ${ui.tagOk ? `<span class="tc-ok">${icon('check', 20)}</span>` : `<button type="button" class="btn btn-ghost btn-sm" data-action="scan-tag">${icon('scan', 16)}Scan tag</button>`}</div>
    ${err(e.tag)}
    <label class="lbl" for="d-bay" style="margin-top:2px">2 · Where is it kept?</label>
    <input class="in" id="d-bay" type="text" value="${esc(d.bay)}" placeholder="Bay or rack"${e.bay ? ' aria-invalid="true"' : ''}>
    <div class="d-chips" role="radiogroup" aria-label="Bays at this site">${(site.bays || []).map((b) => chip(d.bay === b, 'bay', b, b)).join('')}<button type="button" class="chip d-chip" data-action="add-bay">${icon('plus', 14)}Add bay</button></div>
    ${err(e.bay)}
    <div class="lbl" style="margin-top:2px">3 · Agreed payout</div>
    <div class="payout"><strong>$[payout]</strong><div class="mini">${esc(D.payoutRuleText(s, d))} Shown to the provider in their portal.</div></div>
    <p class="d-hint">On sale once the photos are processed. Customers never see where it is kept.</p>
    <div class="phone-foot"><button type="button" class="btn btn-primary btn-block" data-action="save">${icon('check', 20)}Save, list and next tyre</button></div>`;
}

function screenSummary(s) {
  const r = D.runSummary(s, now());
  head('Run summary', dayMed(now()), accountBtn(s));
  const row = (g) => `<div class="sumrow"><div><strong>${esc(g.site ? g.site.name : '')}</strong><div class="mini">${esc(g.note)}</div></div><span class="d">${g.good}</span></div>`;
  return `${tabs()}
    <div class="bigcount"><span class="d">${r.total}</span><span class="muted">tyres sourced</span></div>
    <div class="lbl d-lh">${icon('truck', 15)}Taken to the base · ${r.baseCount}</div>
    ${r.base.map(row).join('') || '<p class="mini" style="margin:0">None yet today.</p>'}
    <div class="lbl d-lh" style="margin-top:2px">${icon('store', 15)}Listed at provider sites · ${r.listCount}</div>
    ${r.list.map(row).join('') || '<p class="mini" style="margin:0">None yet today.</p>'}
    <div class="tip d-tip">${icon('info', 18)}<span>Base tyres go to receiving and grading (A3). Tyres listed on site show in the provider's portal. Counts feed the retailer incentive (A7).</span></div>
    <div class="phone-foot">${r.finished
      ? `<div class="d-done">${icon('check', 18)}<span>Run finished at ${esc(time(s.sourcingFinishedAt))}.</span></div><span class="btn btn-block" aria-disabled="true">Run finished</span>`
      : `<button type="button" class="btn btn-primary btn-block" data-action="finish">${icon('check', 20)}Finish run</button>`}</div>`;
}

function stopCard(s, g, k) {
  const x = D.stopInfo(s, g);
  const late = x.by && x.by <= now();
  let line;
  if (x.status === 'waiting') line = `<div class="st-s bad">${icon('warn', 15)}${x.ready.length ? `${x.ready.length} set aside, ${x.waiting.length} not set aside yet` : 'Not set aside yet'}</div>`;
  else if (x.status === 'done') line = `<div class="st-s ok">${icon('check', 15)}${x.done.some((t) => t.rejectedAtPickup) ? `Done: ${x.done.filter((t) => t.status === 'collected').length} collected, ${x.done.filter((t) => t.rejectedAtPickup).length} rejected at pickup` : 'Collected'}</div>`;
  else line = `<div class="st-s ok">${icon('check', 15)}Set aside by the provider</div>`;
  const sub = x.status === 'waiting'
    ? `${x.bays} · ${x.ordersText}. Call before you go: the provider's window ${late ? 'ended' : 'ends'} ${x.by ? time(x.by) : 'today'}.`
    : `${x.bays} · ${x.ordersText}${x.hours ? ' · open ' + x.hours : ''}`;
  const open = x.ready.length && x.status !== 'done';
  return `<div class="stop${open ? ' can' : ''}">
    <div class="st-h"><strong>${esc(g.provider.name)}</strong><span class="d">${g.tyres.length}</span></div>
    ${line}<div class="mini">${esc(sub)}</div>
    ${open ? `<button type="button" class="linkbtn st-go" data-action="open-stop" data-arg="${esc(g.provider.id)}" aria-label="Collect from ${esc(g.provider.name)}">Collect here</button>` : ''}
  </div>`;
}

function screenCollections(s) {
  const runs = D.driverRuns(s, now());
  const run = runNow(s);
  const groups = D.runCollections(s, run);
  const n = groups.reduce((a, g) => a + g.tyres.length, 0);
  head('Collections', run ? `${dayMed(run.day)} · ${plural(n, 'tyre')}` : 'No runs planned', accountBtn(s));
  const today = startOfDay(now());
  const ready = run && D.nextToScan(s, run, null);
  return `${tabs()}
    ${runs.length > 1 ? `<div class="d-chips" role="radiogroup" aria-label="Collection run">${runs.map((r) => chip(run && r.id === run.id, 'run', r.id, startOfDay(r.day) === today ? 'Today' : dayShort(r.day))).join('')}</div>` : ''}
    <p class="d-hint">Sold tyres kept at provider sites. Collect them first, then they are checked and packed at the base.</p>
    ${groups.map((g, k) => stopCard(s, g, k)).join('') || '<p class="mini" style="margin:0">Nothing to collect on this run yet. Sold tyres join it when the provider sets them aside.</p>'}
    <div class="phone-foot">${ready
      ? `<button type="button" class="btn btn-primary btn-block" data-action="start-coll">${icon('scan', 20)}Start collections</button>`
      : `<span class="mini" style="text-align:center">${groups.length ? 'Nothing set aside is left to collect on this run.' : 'Nothing to collect yet.'}</span><span class="btn btn-block" aria-disabled="true">${icon('scan', 20)}Start collections</span>`}</div>`;
}

function stopCount(s, run, providerId) {
  const g = D.runCollections(s, run).find((x) => x.provider.id === providerId);
  if (!g) return { k: 0, n: 0, g: null };
  const x = D.stopInfo(s, g);
  const n = x.ready.length + x.done.length;
  return { k: Math.min(n, x.done.length + 1), n, g };
}

function screenScan(s) {
  const run = runNow(s);
  const { k, n, g } = stopCount(s, run, ui.stop);
  const pname = g ? g.provider.name : '';
  head('Scan and check', `${pname} · ${k} of ${n}`, backBtn('Back to collections'));
  const res = ui.scanned ? D.scanResult(s, run, ui.scanned) : null;
  const t = res && res.tyre;
  let box = '';
  if (res && res.kind === 'ok') box = `<div class="res ok"><div class="res-h">${icon('check', 17)}In this collection</div><div class="res-b"><strong>${esc(t.serial)}</strong> ${esc(tyreText(s, t))} · order ${esc(t.orderId)}</div></div>`;
  else if (res && res.kind === 'waiting') box = `<div class="res warn"><div class="res-h">${icon('warn', 17)}Not set aside yet</div><div class="res-b">${esc(res.serial)} is on this run, but the provider has not set it aside, so it cannot be collected yet.</div></div>`;
  else if (res && res.kind === 'collected') box = `<div class="res ok"><div class="res-h">${icon('check', 17)}Already collected</div><div class="res-b">${esc(res.serial)} was collected ${esc(time(t.collectedAt))}.</div></div>`;
  else if (res) box = `<div class="res bad"><div class="res-h">${icon('warn', 17)}Wrong tyre</div><div class="res-b">${esc(res.serial || 'That tag')} is not in this collection, so it could not be marked collected.</div></div>`;
  const ok = res && res.kind === 'ok';
  return `<div class="scanner"><div class="sc-frame">${ui.scanned ? `<div class="sc-tag"><span class="bars"></span><span>${esc(ui.scanned)}</span></div>` : `<span class="sc-hint">${icon('scan', 22)}Point the camera at the tag</span>`}</div></div>
    <div aria-live="polite">${box}</div>
    ${ok ? `<div class="lbl">Check it against the listing photos</div>${thumbs(t, 'lt')}` : `
      <form class="d-type" data-form="type"><label class="lbl" for="d-serial">Or type the serial</label>
        <div class="d-type-r"><input class="in" id="d-serial" type="text" autocomplete="off" placeholder="TW-000000" value=""><button type="submit" class="btn btn-ghost">Check</button></div></form>
      <button type="button" class="demo-chip d-wrong" data-demo-only data-action="scan-wrong">${icon('play', 14)}Demo: scan a wrong tag</button>`}
    <div class="phone-foot">${ok
      ? `<div class="two"><button type="button" class="btn btn-good" data-action="collected">${icon('check', 20)}Collected</button><button type="button" class="btn btn-line" data-action="nal">Not as listed</button></div>`
      : `<button type="button" class="btn btn-primary btn-block" data-action="scan-next">${icon('scan', 20)}Scan next tag</button>`}</div>`;
}

function screenNal(s) {
  const t = s.tyres.find((x) => x.serial === ui.nal);
  const p = t && s.providers.find((x) => x.id === t.providerId);
  head('Not as listed', `${ui.nal} · ${p ? p.name : ''}`, backBtn('Back to scan and check'));
  const e = ui.errors || {};
  return `${ui.wrong ? `<div class="d-alert"><strong>${icon('warn', 15)}Wrong tag scanned before this</strong>${esc(ui.wrong)} is not in this collection, so it could not be marked collected.</div>` : ''}
    <div class="lbl" id="l-nal">What is wrong with ${esc(ui.nal)}?</div>
    <div class="d-opts" role="radiogroup" aria-labelledby="l-nal">${D.NOT_AS_LISTED.map((r) => opt(ui.reason === r, 'reason', r, r)).join('')}</div>${err(e.reason)}
    <button type="button" class="addphoto${ui.probPhoto ? ' on' : ''}" data-action="prob-photo">${icon(ui.probPhoto ? 'check' : 'camera', 18)}${ui.probPhoto ? 'Photo of the problem added' : 'Add a photo of the problem'}</button>
    <p class="d-hint">The tyre stays with the provider and earns no payout. Staff are alerted to offer the customer the next best match.</p>
    <div class="phone-foot"><button type="button" class="btn btn-navy btn-block" data-action="reject-pickup">${icon('x', 20)}Reject at pickup</button></div>`;
}

// ---------- Sign-in (added 21 Dec 2026) ----------
function accountBtn(s) {
  const u = D.driverUser(s).user;
  if (!u) return '';
  return `<button type="button" class="d-acct" data-action="account" aria-label="Signed in as ${esc(u.name)}. Account and sign out">${esc(u.initials || u.name.slice(0, 2))}</button>`;
}
const fieldErr = (id, m) => `<span class="err" id="e-${id}"${m ? '' : ' hidden'}>${m ? esc(m) : ''}</span>`;
function screenSignIn(s) {
  const si = ui.signin;
  const e = si.errors || {};
  head('Driver app', 'Sign in');
  const demo = ['tama', 'mere', 'kiri'].map((id) => s.staff.find((u) => u.id === id)).filter(Boolean);
  return `<div class="d-signin">
      <img class="d-logo" src="${asset('logo-tyrewow.png')}" alt="Tyrewow, Certified Used Tyres" width="196" height="69">
      <h1 class="d">Sign in</h1>
      <p class="d-hint">Use your Tyrewow staff email. The Owner, Operations and Driver roles can use the driver app, and anyone given driver app access in Users.</p>
      <form id="d-signin" data-form="signin" novalidate>
        <div class="fld"><label for="d-email">Email</label>
          <input class="in" id="d-email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" value="${esc(si.email)}" aria-describedby="e-d-email"${e.email ? ' aria-invalid="true"' : ''}>${fieldErr('d-email', e.email)}</div>
        <div class="fld"><label for="d-pass">Password</label>
          <input class="in" id="d-pass" type="password" autocomplete="current-password" aria-describedby="e-d-pass"${e.password ? ' aria-invalid="true"' : ''}>${fieldErr('d-pass', e.password)}</div>
        <p class="d-hint">Forgot your password? Ask the Owner to reset it in Admin, Users.</p>
        <button type="submit" class="btn btn-primary btn-block d-big">${icon('key', 20)}Sign in</button>
      </form>
      <div class="d-demo" data-demo-only><div class="lbl">Demo: this prototype does not check passwords. Fill in</div>
        <div class="d-demo-people">${demo.map((u) => `<button type="button" class="demo-chip" data-action="signin-as" data-arg="${esc(u.email)}">${esc(u.name)} (${esc(u.role)})</button>`).join('')}</div></div>
    </div>`;
}
function screenCode(s) {
  const si = ui.signin;
  const u = s.staff.find((x) => x.id === si.userId);
  const dest = D.codeDestination(u);
  head('Driver app', 'Two-step sign-in');
  return `<div class="d-signin">
      <span class="d-lock" aria-hidden="true">${icon('lock', 28)}</span>
      <h1 class="d">Enter your code</h1>
      <p class="d-hint">${dest.channel === 'Text' ? 'We texted' : 'We emailed'} a 6-digit code to <strong>${esc(dest.shown)}</strong>. It works for 10 minutes.</p>
      <form id="d-code-f" data-form="code" novalidate>
        <div class="fld"><label for="d-code">Code</label>
          <input class="in d-code" id="d-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-describedby="e-d-code"${si.errors.code ? ' aria-invalid="true"' : ''}>${fieldErr('d-code', si.errors.code)}</div>
        <div class="row" style="gap:16px;flex-wrap:wrap">
          <button type="button" class="linkbtn" data-action="resend">Send a new code</button>
          <button type="button" class="linkbtn" data-action="other-account">Use another account</button></div>
        <button type="submit" class="btn btn-primary btn-block d-big">${icon('check', 20)}Verify and sign in</button>
      </form>
      <div class="d-demo" data-demo-only><div class="lbl">Demo: the code is in the Outbox</div><span class="d-demo-code">${esc(si.code)}</span></div>
    </div>`;
}
function sendCode(u) {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const dest = D.codeDestination(u);
  write((st) => {
    const m = message(st, 'sign-in-code', dest.to, { code, staff_name: u.name.split(' ')[0] }, { channel: dest.channel, force: true });
    return { messages: m ? [m] : [], audit: { portal: 'driver', who: u.name, where: 'Driver app', what: `Sign-in code sent by ${dest.channel === 'Text' ? 'text' : 'email'}` } };
  });
  return code;
}
function finishSignIn(u) {
  write((st) => { st.persons.driver = u.id; return { audit: { portal: 'driver', who: u.name, where: 'Driver app', what: 'Signed in on the driver app' } }; });
  ui.signin = Object.assign({}, blank.signin);
  set({ screen: 'start', siteQ: '' });
  toast(`Signed in as ${u.name}.`);
}
function signOut() {
  const s = getState();
  const u = D.driverUser(s).user;
  write((st) => { st.persons.driver = 'signed-out'; return { audit: { portal: 'driver', who: u ? u.name : 'Driver', where: 'Driver app', what: 'Signed out of the driver app' } }; });
  ui = Object.assign({}, blank, { k: ui.k, signin: Object.assign({}, blank.signin, { email: u ? u.email : '' }) });
  save(); render();
  const f = document.getElementById('d-pass'); if (f) f.focus();
}

function render() {
  const s = getState();
  const who = D.driverUser(s);
  if (!who.user) {
    phone.classList.remove('dark');
    patch(root, ui.signin.step === 'code' && ui.signin.userId ? screenCode(s) : screenSignIn(s));
    const foot0 = root.querySelector('.phone-foot');
    document.body.style.setProperty('--foot-h', (foot0 ? foot0.offsetHeight + 8 : 0) + 'px');
    return;
  }
  phone.classList.toggle('dark', ui.screen === 'photos' && who.allowed);
  if (!who.allowed) {
    head('Driver app', who.user ? who.user.name : '');
    patch(root, `<div class="note">${icon('lock', 18)}<span>${esc(who.user ? `${who.user.name} (${who.user.role})` : 'This person')} cannot open the driver app. Only the Owner, Operations and Driver roles can. Choose another person in the demo bar.</span></div>
      <button type="button" class="btn btn-ghost btn-block" style="margin-top:12px" data-action="signout">${icon('logout', 18)}Sign out</button>`);
    return;
  }
  if ((ui.screen === 'check' || ui.screen === 'tag') && !ui.draft) ui.screen = 'start';
  if ((ui.screen === 'scan' || ui.screen === 'nal') && !runNow(s)) ui.screen = 'collections';
  if (ui.screen === 'nal' && !s.tyres.some((t) => t.serial === ui.nal)) ui.screen = 'scan';
  const map = { start: screenStart, photos: screenPhotos, check: screenCheck, tag: screenTag, summary: screenSummary, collections: screenCollections, scan: screenScan, nal: screenNal };
  patch(root, (map[ui.screen] || screenStart)(s));
  const foot = root.querySelector('.phone-foot');
  document.body.style.setProperty('--foot-h', (foot ? foot.offsetHeight + 8 : 0) + 'px');
}

// ---------- Actions ----------
function goStart(msg) { set({ screen: 'start', shot: 0, draft: null, tagOk: false, errors: {} }); if (msg) toast(msg); }
function pickReason(title, onPick) {
  const s = getState();
  const reasons = (s.masterLists['reject-reasons'] || []).filter((r) => r.active).map((r) => r.name);
  const m = openModal({
    title, sub: siteNow(s).name,
    body: `<fieldset style="border:0;padding:0;margin:0"><legend class="lbl" style="margin-bottom:8px">Reason</legend>${reasons.map((r, i) => `<label class="d-rr"><input type="radio" name="rr" value="${esc(r)}"${i ? '' : ' checked'}> ${esc(r)}</label>`).join('')}</fieldset>`,
    actions: [{ label: 'Cancel' }, { label: 'Reject tyre', cls: 'btn-navy', onClick: (close) => { const v = m.el.querySelector('input[name=rr]:checked'); close(); onPick(v ? v.value : reasons[0]); } }]
  });
}
function afterCollection(msg) {
  const s = getState();
  const run = runNow(s);
  const more = D.nextToScan(s, run, ui.stop);
  if (more) { set({ screen: 'scan', scanned: null, nal: null, reason: null, probPhoto: false, errors: {} }); toast(msg); return; }
  const nextP = D.nextStop(s, run);
  if (nextP) {
    const p = s.providers.find((x) => x.id === nextP);
    set({ screen: 'scan', stop: nextP, scanned: null, wrong: null, nal: null, reason: null, probPhoto: false, errors: {} });
    toast(`${msg} Next stop: ${p ? p.name : ''}.`);
    return;
  }
  set({ screen: 'collections', scanned: null, wrong: null, nal: null, reason: null, probPhoto: false, errors: {} });
  toast(`${msg} Nothing set aside is left on this run.`);
}
function scan(serial) {
  const s = getState();
  const run = runNow(s);
  const r = D.scanResult(s, run, serial);
  const o = { scanned: r.serial || String(serial || '').trim() };
  if (r.kind === 'wrong') o.wrong = o.scanned;
  if (r.kind === 'ok' && r.tyre.providerId !== ui.stop) o.stop = r.tyre.providerId;
  set(o);
}

delegate(phone, {
  tab: (k) => set({ screen: k, errors: {} }),
  site: (id) => {
    const s = getState();
    const site = D.siteById(s, id);
    const fromSearch = !!ui.siteQ.trim();
    set({ site: id, job: D.canListAt(site) ? ui.job : 'base', siteQ: '', more: fromSearch ? false : ui.more });
    if (fromSearch) { const j = document.getElementById('l-job'); if (j) j.scrollIntoView({ block: 'start', behavior: 'smooth' }); const b = root.querySelector('.job.on'); if (b) b.focus({ preventScroll: true }); }
  },
  more: () => set({ more: true }),
  'site-clear': () => { set({ siteQ: '' }); const q = document.getElementById('d-site-q'); if (q) q.focus(); },
  'signin-as': (email) => { ui.signin = Object.assign({}, ui.signin, { email, errors: {} }); save(); render(); const p = document.getElementById('d-pass'); if (p) p.focus(); },
  resend: () => { const u = getState().staff.find((x) => x.id === ui.signin.userId); if (!u) return; ui.signin.code = sendCode(u); ui.signin.errors = {}; save(); render(); toast('We sent a new code.'); },
  'other-account': () => { ui.signin = Object.assign({}, blank.signin); save(); render(); },
  signout: () => signOut(),
  account: () => {
    const u = D.driverUser(getState()).user;
    if (!u) return;
    openModal({ title: u.name, sub: `${u.role} · ${u.email}`, body: '<p class="d-hint">Sign out when you hand this phone to someone else. Tyres you have added stay on the run.</p>',
      actions: [{ label: 'Cancel' }, { label: 'Sign out', cls: 'btn-navy', onClick: (close) => { close(); signOut(); } }] });
  },
  job: (j) => set({ job: j }),
  add: () => { const s = getState(); const site = siteNow(s); set({ screen: 'photos', shot: 0, site: site.id, job: jobNow(site), draft: null, tagOk: false, errors: {} }); },
  shoot: () => {
    const shot = ui.shot + 1;
    if (shot < 4) { set({ shot }); return; }
    const s = getState();
    const site = siteNow(s);
    if (jobNow(site) === 'base') {
      const t = write((st) => {
        const r = D.photoRead(st, ui.k);
        const tyre = D.takeToBase(st, site.id, r, now());
        return { result: tyre, audit: audit(`Took ${tyre.serial} from ${site.name} to the base`) };
      });
      ui.k++;
      goStart(`${t.serial} is on its way to the base. It arrives In inspection on Receiving and grading.`);
      return;
    }
    set({ shot: 4, screen: 'check', draft: newDraft(s), errors: {} });
  },
  reject: () => {
    const s = getState();
    const site = siteNow(s);
    const job = jobNow(site);
    pickReason('Reject this tyre', (reason) => {
      write((st) => { D.rejectOnSite(st, site.id, job, reason, now()); return { audit: audit(`Rejected a tyre at ${site.name}: ${reason}`) }; });
      ui.k++;
      goStart(`Rejected: ${reason}. It stays at ${site.name}.`);
    });
  },
  cancel: () => goStart(),
  back: () => {
    if (ui.screen === 'nal') set({ screen: 'scan', errors: {} });
    else set({ screen: 'collections', scanned: null, errors: {} });
  },
  'edit-read': (what) => {
    const s = getState();
    const d = ui.draft;
    if (what === 'year') {
      const m = openModal({
        title: 'Made', sub: 'Read from the date stamp',
        body: `<div class="fld"><label for="d-year">Year made</label><input class="in" id="d-year" type="text" inputmode="numeric" value="${esc(d.year)}"></div>`,
        actions: [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: (close) => { const y = Number(m.el.querySelector('#d-year').value); if (y > 1990 && y < 2100) { d.year = y; save(); } close(); render(); } }]
      });
      return;
    }
    const used = s.catalogue.filter((x) => !x.isNew).slice().sort((a, b) => `${a.brand} ${a.model} ${a.size}`.localeCompare(`${b.brand} ${b.model} ${b.size}`));
    const m = openModal({
      title: 'Brand, model and size', sub: 'Read from the side wall photo',
      body: `<div class="fld"><label for="d-model">Tyre</label><select class="in" id="d-model">${used.map((x) => `<option value="${esc(x.id)}"${x.id === d.modelId ? ' selected' : ''}>${esc(`${x.brand} ${x.model}, ${x.size} ${x.rating}`)}</option>`).join('')}</select></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: (close) => {
        const x = s.catalogue.find((c) => c.id === m.el.querySelector('#d-model').value);
        if (x) Object.assign(d, { modelId: x.id, brand: x.brand, model: x.model, size: x.size, rating: x.rating, pattern: x.pattern || d.pattern });
        save(); close(); render();
      } }]
    });
  },
  pattern: (v) => { ui.draft.pattern = v; delete ui.errors.pattern; save(); render(); },
  grade: (v) => { ui.draft.grade = v; delete ui.errors.grade; save(); render(); },
  good: () => {
    const errors = D.gradeErrors(getState(), ui.draft);
    if (Object.keys(errors).length) { set({ errors }); const f = root.querySelector('[aria-invalid="true"], .d-err'); if (f && f.focus) f.focus(); return; }
    set({ screen: 'tag', tagOk: false, errors: {} });
  },
  'scan-tag': () => { delete ui.errors.tag; set({ tagOk: true }); },
  bay: (b) => { ui.draft.bay = b; delete ui.errors.bay; save(); render(); },
  'add-bay': () => { ui.draft.bay = ''; save(); render(); const el = root.querySelector('#d-bay'); el.focus(); },
  save: () => {
    const errors = {};
    if (!ui.tagOk) errors.tag = 'Scan the tag first, so the serial matches the tyre.';
    if (!String(ui.draft.bay || '').trim()) errors.bay = 'Enter where the tyre is kept, or pick a bay.';
    if (Object.keys(errors).length) { set({ errors }); return; }
    const s = getState();
    const site = siteNow(s);
    const d = Object.assign({}, ui.draft, { bay: ui.draft.bay.trim() });
    const t = write((st) => {
      const tyre = D.listAtSite(st, site.id, d, actor('driver'), now());
      return { result: tyre, audit: audit(`Listed ${tyre.serial} at ${site.name}, ${tyre.bay}`) };
    });
    ui.k++;
    set({ screen: 'photos', shot: 0, draft: null, tagOk: false, errors: {} });
    toast(`${t.serial} saved at ${t.bay}. Processing the photos: it goes on sale in a few seconds.`);
  },
  finish: () => {
    const r = write((st) => { const out = D.finishRun(st, now()); return { result: out, audit: audit(`Finished the sourcing run: ${out.total} tyres sourced`) }; });
    toast(`Run finished: ${plural(r.total, 'tyre')} sourced today.`);
  },
  run: (id) => set({ runId: id }),
  'start-coll': () => {
    const s = getState();
    const run = runNow(s);
    const t = D.nextToScan(s, run, null);
    if (t) set({ screen: 'scan', runId: run.id, stop: t.providerId, scanned: null, wrong: null, errors: {} });
  },
  'open-stop': (pid) => { const run = runNow(getState()); set({ screen: 'scan', runId: run.id, stop: pid, scanned: null, wrong: null, errors: {} }); },
  'scan-next': () => {
    const s = getState();
    const t = D.nextToScan(s, runNow(s), ui.stop) || D.nextToScan(s, runNow(s), null);
    if (t) scan(t.serial);
  },
  'scan-wrong': () => { const s = getState(); scan(D.wrongTagFor(s, runNow(s), ui.stop)); },
  collected: () => {
    const s = getState();
    const run = runNow(s);
    const serial = ui.scanned;
    const r = write((st) => {
      const out = collect(st, run.id, serial, now());
      return out.ok ? { result: out, audit: audit(`Collected ${serial}`) } : { result: out };
    });
    if (!r.ok) { set({ wrong: serial }); toast(`Wrong tyre: ${serial} is not in this collection.`); return; }
    afterCollection(`${serial} collected. Payout line added.`);
  },
  nal: () => set({ screen: 'nal', nal: ui.scanned, reason: null, probPhoto: false, errors: {} }),
  reason: (r) => { delete ui.errors.reason; set({ reason: r }); },
  'prob-photo': () => set({ probPhoto: !ui.probPhoto }),
  'reject-pickup': () => {
    if (!ui.reason) { set({ errors: { reason: 'Choose what is wrong with the tyre.' } }); return; }
    const serial = ui.nal;
    const reason = ui.reason;
    write((st) => { notAsListed(st, serial, reason, now()); return { audit: audit(`Rejected ${serial} at pickup: ${reason}`) }; });
    ui.wrong = null;
    afterCollection(`${serial} rejected at pickup. Staff are alerted.`);
  }
});

// Typing keeps the caret: the tread and bay fields update the draft without a re-render.
root.addEventListener('input', (e) => {
  if (e.target.id === 'd-tread' && ui.draft) { ui.draft.tread = e.target.value.trim(); save(); }
  if (e.target.id === 'd-bay' && ui.draft) { ui.draft.bay = e.target.value; root.querySelectorAll('[data-action="bay"]').forEach((c) => { const on = c.dataset.arg === e.target.value.trim(); c.classList.toggle('on', on); c.setAttribute('aria-checked', on); }); save(); }
});
// The shop search filters as you type; only the list re-renders, so the caret stays where it is.
root.addEventListener('input', (e) => {
  if (e.target.id !== 'd-site-q') return;
  ui.siteQ = e.target.value; save();
  patch(document.getElementById('d-site-list'), siteList(getState()));
});
root.addEventListener('submit', (e) => {
  const f = e.target.dataset.form;
  if (f === 'site-search') { e.preventDefault(); const first = root.querySelector('#d-site-list [data-action="site"]'); if (first && ui.siteQ.trim()) first.click(); return; }
  if (f === 'signin') {
    e.preventDefault();
    const email = document.getElementById('d-email').value;
    const r = D.driverSignIn(getState(), email, document.getElementById('d-pass').value);
    if (!r.ok) {
      ui.signin = Object.assign({}, ui.signin, { email, errors: r.errors }); save(); render();
      const bad = document.getElementById(r.errors.email ? 'd-email' : 'd-pass'); if (bad) bad.focus();
      return;
    }
    if (r.twoStep) { ui.signin = { step: 'code', email, userId: r.user.id, code: sendCode(r.user), errors: {} }; save(); render(); document.getElementById('d-code').focus(); return; }
    finishSignIn(r.user);
    return;
  }
  if (f === 'code') {
    e.preventDefault();
    const msg = D.checkSignInCode(ui.signin.code, document.getElementById('d-code').value);
    if (msg) { ui.signin.errors = { code: msg }; save(); render(); document.getElementById('d-code').focus(); return; }
    const u = getState().staff.find((x) => x.id === ui.signin.userId);
    if (u) finishSignIn(u);
    return;
  }
  if (f !== 'type') return;
  e.preventDefault();
  const v = e.target.querySelector('#d-serial').value.trim();
  if (v) scan(v);
});

render();
subscribe(render);
