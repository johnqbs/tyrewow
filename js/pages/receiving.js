// A3 Receiving and grading: the queue of tyres brought to the base and the grading form. "Set Available and next"
// stays disabled until every check passes (js/logic/receiving.js). Phones show the queue, or the chosen tyre with a Back link.
import { boot } from '../boot.js';
import { getState, subscribe, write, now } from '../store.js';
import { inspectionQueue, draftFor, draftPrices, listingChecks, canList, setAvailable, saveDraft, rejectTyre, rejectReasons, PHOTO_SLOTS } from '../logic/receiving.js';
import { esc, patch, delegate, session } from '../ui/dom.js';
import { url } from '../paths.js';
import { icon } from '../ui/icons.js';
import { dateFull, dateShort, money, plural } from '../ui/format.js';
import { photo, miniPhoto } from '../ui/tyre-art.js';
import { openModal } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { printSheet } from '../ui/print.js';

const { allowed } = boot();
const root = document.getElementById('page-root');
const q = new URLSearchParams(location.search);
let cur = q.get('serial');
let drafts = session.get('a3-drafts', {});
let attempted = false;
const GRADES = ['A++', 'A+', 'A', 'B', 'C'];
const PATTERNS = ['Asymmetric', 'Directional', 'Non-directional'];
const OK = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#0F5A22"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const short = (s, t) => { const m = s.catalogue.find((x) => x.id === t.modelId) || {}; return `${m.brand || 'Unknown'} ${m.width ? `${m.width}/${m.profile}R${m.rim}` : ''}`; };
const where = (t) => String(t.sourcePoint || '').replace(' Tyre Centre', '').replace(' Tyres', '').replace(' Auto', '');
function draft(s, t) { if (!drafts[t.serial]) drafts[t.serial] = draftFor(s, t); return drafts[t.serial]; }
const keep = () => session.set('a3-drafts', drafts);

function queue(s, list) {
  const shown = list.slice(0, 7);
  return `<section class="card a3-q" aria-labelledby="h-q"><h2 class="d" id="h-q">To inspect (${list.length})</h2>
    ${shown.map((t, i) => `<a class="a3-qi" href="${url('admin/receiving.html?serial=' + t.serial)}" data-action="pick" data-arg="${esc(t.serial)}"${t.serial === cur ? ' aria-current="true"' : ''}>
      <span class="qi-img">${miniPhoto()}</span><span class="qi-t"><strong>${esc(t.serial)}</strong><span class="qi-s">${esc(short(s, t))} · ${esc(where(t))}</span></span>
      <span class="badge ${i === 0 ? 'b-blue' : 'b-grey'}">${i === 0 ? 'Next' : t.draft ? 'Draft' : 'To do'}</span></a>`).join('')}
    ${list.length > shown.length ? `<div class="a3-more">${list.length - shown.length} more below</div>` : ''}
    ${list.length ? '' : '<div class="a3-more">Nothing to inspect. Tyres taken to the base in the driver app arrive here.</div>'}
  </section>`;
}

function pills(name, options, value, cls = '') {
  return `<div class="pills ${cls}" role="group" aria-label="${esc(name)}">${options.map((o) => `<button type="button" aria-pressed="${o === value}" data-action="set" data-arg="${esc(name.toLowerCase().startsWith('grade') ? 'grade' : 'pattern')}|${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
}

function form(s, t) {
  const d = draft(s, t);
  const pr = draftPrices(s, d);
  const checks = listingChecks(s, d);
  const err = (k) => attempted && !checks.find((c) => c.key === k).ok;
  const fake = Object.assign({}, t, { year: d.year || t.year, tread: Number(d.tread) || t.tread });
  return `<section class="card pad a3-f" aria-labelledby="h-t">
    <a class="back-link a5-back" href="${url('admin/receiving.html')}" data-action="back">${icon('back', 16)}To inspect</a>
    <div class="a3-fh"><div><h2 class="d" id="h-t">${esc(t.serial)}</h2><div class="muted" style="margin-top:6px">Received ${esc(dateShort(t.sourcedAt))} from ${esc(t.sourcePoint || 'a sourcing run')}</div></div>
      <span class="badge b-grey">${icon('lock', 13)}Serial, owner, source and grade are staff only</span></div>
    <div><div class="lbl" style="margin-bottom:8px">Actual photos on the standard grey background</div>
      <div class="a3-photos">${PHOTO_SLOTS.map(([k, label]) => `<div class="ph">${d.photos[k]
        ? `<button type="button" class="pbox" data-action="photo" data-arg="${k}" aria-label="${esc(label)} photo taken. Retake">${photo(fake, k === 'date' ? 'date' : k)}<span class="okk">${OK}</span></button>`
        : `<button type="button" class="pbox need" data-action="photo" data-arg="${k}">${icon('camera', 20)}Take photo</button>`}
        <span class="pl">${esc(label)}${d.photos[k] ? '' : ' (needed)'}</span></div>`).join('')}</div></div>
    <div class="a3-grid3">
      <div class="fld"><label for="d-brand">Brand</label><input class="in${err('model') && !d.brand ? ' invalid' : ''}" id="d-brand" data-f="brand" value="${esc(d.brand)}"></div>
      <div class="fld"><label for="d-model">Model</label><input class="in${err('model') && !d.model ? ' invalid' : ''}" id="d-model" data-f="model" value="${esc(d.model)}"></div>
      <div class="fld"><label for="d-size">Size</label><input class="in${err('model') && !/^\d{3}\/\d{2}R\d{2}$/i.test(d.size) ? ' invalid' : ''}" id="d-size" data-f="size" value="${esc(d.size)}" placeholder="195/65R15"></div>
    </div>
    <div class="fld"><label for="d-rating">Load and speed index</label><input class="in" id="d-rating" data-f="rating" value="${esc(d.rating)}" placeholder="91H"></div>
    <div class="a3-grid2">
      <div class="fld"><span class="lbl" style="margin-bottom:2px">Tread pattern type (required)</span>${pills('Tread pattern type', PATTERNS, d.pattern)}</div>
      <div class="fld"><label for="d-tread">Tread depth (mm, required)</label><input class="in${err('tread') ? ' invalid' : ''}" id="d-tread" data-f="tread" inputmode="decimal" value="${esc(d.tread)}" style="max-width:244px"><span class="hint">Legal minimum is 1.5 mm</span></div>
    </div>
    <div class="fld" style="max-width:244px"><label for="d-year">Made (year)</label><input class="in${err('year') ? ' invalid' : ''}" id="d-year" data-f="year" inputmode="numeric" value="${esc(d.year)}"><span class="hint">Read from the date stamp. Edit if wrong.</span></div>
    <div class="fld"><span class="lbl" style="margin-bottom:2px">Grade (required)</span><div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">${pills('Grade', GRADES, d.grade, 'grades')}<span class="muted" style="font-size:14px">Staff only. Never shown to customers or trade accounts.</span></div></div>
    <div class="a3-grid3b">
      <div class="fld"><label for="d-retail">Retail price (excl. GST)</label><input class="in" id="d-retail" data-f="retail" inputmode="decimal" value="${esc(d.retail !== '' ? d.retail : pr.retail == null ? '' : pr.retail.toFixed(2))}"><span class="hint">${esc(pr.rule)}</span></div>
      <div class="fld"><label for="d-trade">Trade price (excl. GST)</label><input class="in" id="d-trade" data-f="trade" inputmode="decimal" value="${esc(d.trade !== '' ? d.trade : pr.trade == null ? '' : pr.trade.toFixed(2))}"></div>
      <div class="fld"><label for="d-src">Source point</label><input class="in" id="d-src" data-f="sourcePoint" value="${esc(d.sourcePoint)}"></div>
    </div>
    <div class="fld"><label for="d-date">Date sourced</label><input class="in" id="d-date" value="${esc(dateFull(t.sourcedAt))}" readonly></div>
    <div class="owner-box"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><span class="lbl">Owner and location (required)</span><span class="mini">Decides whether a payout is due when it sells, and how it reaches the customer</span></div>
      <div class="a3-grid2">
        <div class="fld"><span style="font:600 13px var(--font-body);color:var(--navy)">Owner</span><div class="seg" role="group" aria-label="Owner" style="align-self:flex-start">
          <button type="button" class="${d.owner === 'tyrewow' ? 'on' : ''}" aria-pressed="${d.owner === 'tyrewow'}" data-action="set" data-arg="owner|tyrewow">Tyrewow (bought)</button><button type="button" class="${d.owner === 'consignment' ? 'on' : ''}" aria-pressed="${d.owner === 'consignment'}" data-action="set" data-arg="owner|consignment">Consignment</button></div>
          <span class="hint">${d.owner === 'consignment' ? 'Consignment: the provider is paid only when the tyre sells.' : 'Bought: Tyrewow owns it, so no payout is due.'}</span></div>
        <div class="fld"><label for="d-prov">Provider</label><select class="in${err('owner') && d.owner === 'consignment' && !d.providerId ? ' invalid' : ''}" id="d-prov" data-f="providerId"${d.owner === 'consignment' ? '' : ' disabled'}><option value="">Choose a provider</option>${s.providers.map((p) => `<option value="${p.id}"${p.id === d.providerId ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
        <div class="fld"><label for="d-kept">Kept at</label><input class="in${err('owner') && !d.keptAt.trim() ? ' invalid' : ''}" id="d-kept" data-f="keptAt" value="${esc(d.keptAt)}"><span class="hint">Base, or a provider site and bay</span></div>
        <div class="fld"><span style="font:600 13px var(--font-body);color:var(--navy)">Agreed payout</span><div style="min-height:44px;display:flex;align-items:center;font:700 18px var(--font-body)">${d.owner === 'consignment' ? '$[payout]' : 'None'}</div><span class="hint">${d.owner === 'consignment' ? 'From the payout rule, fixed now and shown to the provider.' : 'Tyrewow owns this tyre.'}</span></div>
      </div></div>
    <div class="a3-acts" style="flex-direction:column;align-items:stretch" id="a3-checks">${checksBlock(s, d)}</div>
  </section>`;
}


function checksBlock(s, d) {
  const checks = listingChecks(s, d);
  const ready = canList(s, d);
  const photoMissing = checks.find((c) => c.key === 'photos');
  return `<div class="lbl">Checks before it can be sold</div>
      <div class="checks" aria-live="polite">${checks.map((c) => `<span class="${c.ok ? 'ok' : 'no'}">${icon(c.ok ? 'check' : 'x', 16)}${esc(c.label)}</span>`).join('')}</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px">
        <button type="button" class="btn btn-danger btn-sm" data-action="reject">Reject and scrap</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="draft">Save draft</button>
        ${ready ? `<button type="button" class="btn btn-primary btn-sm" data-action="list">${icon('arrow', 16)}Set Available and next</button>`
          : `<button type="button" class="btn btn-dis btn-sm" aria-disabled="true" data-action="list" title="${esc(photoMissing.ok ? 'Complete the checks first' : 'Take the ' + PHOTO_SLOTS.filter(([k]) => !d.photos[k]).map(([, l]) => l.toLowerCase()).join(' and ') + ' photo first')}">${icon('arrow', 16)}Set Available and next</button>`}
      </div>`;
}

function render() {
  const s = getState();
  const list = inspectionQueue(s);
  if (!cur || !list.some((t) => t.serial === cur)) cur = matchMedia('(max-width:767px)').matches && !q.get('serial') ? null : (list[0] || {}).serial || null;
  const t = cur && list.find((x) => x.serial === cur);
  patch(root, `<div class="pg-head"><div><h1 class="d">Receiving and grading</h1>
    <div class="pg-sub">Check each tyre brought to the base, record who owns it and where it is kept, then set it Available. Tyres listed at a provider site are checked and graded on the phone (A2) instead.</div></div></div>
    <div class="pg-acts" style="margin:-6px 0 20px"><button type="button" class="btn btn-ghost btn-sm" data-action="labels">${icon('invoice', 16)}Print serial labels</button></div>
    <div class="a3${t && new URLSearchParams(location.search).get('serial') ? ' has-detail' : ''}">${queue(s, list)}${t ? form(s, t) : '<section class="card pad"><p class="muted" style="margin:0">Choose a tyre to inspect.</p></section>'}</div>`);
}

// ---------- Actions ----------
const audit = (what) => ({ portal: 'admin', where: 'Receiving and grading', what });
function goNext(after) {
  const list = inspectionQueue(getState());
  cur = (list.find((x) => x.serial !== after) || {}).serial || null;
  attempted = false;
  const u = new URL(location.href); if (cur) u.searchParams.set('serial', cur); else u.searchParams.delete('serial'); history.replaceState(null, '', u);
}
delegate(root, {
  pick: (serial, el, e) => { e.preventDefault(); cur = serial; attempted = false; const u = new URL(location.href); u.searchParams.set('serial', serial); history.pushState(null, '', u); render(); window.scrollTo(0, matchMedia('(max-width:767px)').matches ? 0 : window.scrollY); },
  back: (a, el, e) => { e.preventDefault(); cur = null; const u = new URL(location.href); u.searchParams.delete('serial'); history.pushState(null, '', u); render(); },
  photo: (k) => { const d = drafts[cur]; if (!d) return; d.photos[k] = true; keep(); render(); toast(`${PHOTO_SLOTS.find(([x]) => x === k)[1]} photo taken.`); },
  set: (arg) => { const [k, v] = arg.split('|'); const d = drafts[cur]; d[k] = v; if (k === 'owner' && v === 'tyrewow') d.providerId = ''; keep(); render(); },
  draft: () => { const d = drafts[cur]; write((st) => { saveDraft(st, cur, d); return { audit: audit(`Saved a draft for ${cur}`) }; }); toast(`Draft saved for ${cur}.`); },
  list: (a, el) => {
    const s = getState(); const d = drafts[cur];
    if (!canList(s, d)) { attempted = true; render(); const first = root.querySelector('.invalid'); if (first) first.focus(); toast('Complete the checks first: ' + listingChecks(s, d).filter((c) => !c.ok).map((c) => c.label.toLowerCase()).join(', ') + '.'); return; }
    const serial = cur;
    const t = write((st) => { const r = setAvailable(st, serial, d, now()); return { result: r, audit: audit(`Graded ${serial} (${d.grade}) and set it Available`) }; });
    delete drafts[serial]; keep();
    goNext(serial); render();
    toast(t ? `${serial} is on sale now.${cur ? ' Next: ' + cur + '.' : ''}` : 'Could not list this tyre.');
  },
  reject: () => {
    const s = getState(); const serial = cur;
    const reasons = rejectReasons(s);
    const m = openModal({
      title: 'Reject and scrap ' + serial, sub: 'The tyre leaves the stock. Staff only.',
      body: `<div class="fld"><label for="rj">Reason</label><select class="in" id="rj">${reasons.map((r) => `<option>${esc(r)}</option>`).join('')}</select></div>
        <div class="fld" style="margin-top:12px"><label for="rj-n">Note <span class="opt-l">(required for Other)</span></label><textarea class="in" id="rj-n" rows="3"></textarea><span class="ferr" id="rj-e" hidden>Add a note for "Other".</span></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Reject and scrap', cls: 'btn-navy', onClick: (close) => {
        const r = m.el.querySelector('#rj').value; const note = m.el.querySelector('#rj-n').value.trim();
        if (/^Other/.test(r) && !note) { m.el.querySelector('#rj-e').hidden = false; m.el.querySelector('#rj-n').focus(); return; }
        write((st) => { rejectTyre(st, serial, r, note, now()); return { audit: audit(`Rejected ${serial}: ${r}${note ? ' (' + note + ')' : ''}`) }; });
        delete drafts[serial]; keep(); close(); goNext(serial); render(); toast(`${serial} rejected: ${r}.`);
      } }]
    });
  },
  labels: () => { const s = getState(); printSheet('Serial labels', `<div class="tags">${inspectionQueue(s).map((t) => `<div class="tagcard"><span class="bars" aria-hidden="true">|||| ||| |||| || |||</span><strong>${esc(t.serial)}</strong><span class="mini">${esc(short(s, t))}</span></div>`).join('')}</div>`); }
});
root.addEventListener('input', (e) => {
  const k = e.target.dataset.f;
  if (!k || !cur) return;
  const d = drafts[cur];
  d[k] = e.target.value; keep();
  // Update the checks, the rule prices and the buttons without redrawing the field being typed in.
  const s = getState();
  const pr = draftPrices(s, d);
  const r = document.getElementById('d-retail'); const tr = document.getElementById('d-trade');
  if (r && d.retail === '' && e.target !== r) { r.value = pr.retail == null ? '' : pr.retail.toFixed(2); r.nextElementSibling.textContent = pr.rule; }
  if (tr && d.trade === '' && e.target !== tr) tr.value = pr.trade == null ? '' : pr.trade.toFixed(2);
  if (attempted) e.target.classList.remove('invalid');
  patch(document.getElementById('a3-checks'), checksBlock(s, d));
});
root.addEventListener('change', (e) => { if (e.target.id === 'd-prov' && cur) { drafts[cur].providerId = e.target.value; keep(); render(); } });
window.addEventListener('popstate', () => { cur = new URLSearchParams(location.search).get('serial'); render(); });

if (allowed) { render(); subscribe(() => { drafts = session.get('a3-drafts', drafts); render(); }); }
