// Driver app (A2): sourcing runs (take to the base or list at the provider's site) and collections of sold tyres.
// BRIEF.md "Business logic 7 and 8": a tyre taken to the base arrives In inspection on A3; a tyre listed on site is graded
// on the phone and goes on sale after a short "processing photos" step. Collections: see js/logic/providers.js.
import { startOfDay } from './time.js';
import { band } from './pricing.js';

export const PROCESSING_MS = 5000;
export const PHOTO_STEPS = [
  ['whole', 'Whole', 'Whole tyre: stand it on the mat, fill the frame.'],
  ['side', 'Side wall', 'Side wall: fit the brand and size inside the circle.'],
  ['tread', 'Tread', 'Tread: hold the gauge in the centre groove.'],
  ['date', 'Date stamp', 'Date stamp: the four digits, close up.']
];
export const NOT_AS_LISTED = ['Damaged since listing', 'Not the tyre in the photos', 'Tread lower than listed'];

export const siteById = (state, id) => (state.sourcingSites || []).find((x) => x.id === id);
/** Sites for "Where are you?", the last used first. */
export function sitesFor(state) {
  const list = (state.sourcingSites || []).slice();
  return list.sort((a, b) => (a.id === state.lastSite ? -1 : b.id === state.lastSite ? 1 : 0));
}
export const canListAt = (site) => !!(site && site.providerId);

/** The next free serial for a new tag (TW-000862 onwards). */
export function nextSerial(state) {
  state.seq.serial = state.seq.serial || 862;
  let s;
  do { s = 'TW-' + String(state.seq.serial++).padStart(6, '0'); } while (state.tyres.some((t) => t.serial === s));
  return s;
}

/** What the photos "read" (the AI read on the board): a used catalogue model, made year and a typical tread. */
export function photoRead(state, k) {
  const used = state.catalogue.filter((m) => !m.isNew);
  const m = used[(k * 7 + 3) % used.length];
  const tread = [7.5, 6.5, 7.0, 6.0, 8.0][k % 5];
  return { modelId: m.id, brand: m.brand, model: m.model, size: `${m.width}/${m.profile}R${m.rim}`, rating: m.rating, pattern: m.pattern, year: [2022, 2021, 2023, 2020][k % 4], tread };
}

/** The serial the next tag will get, without taking it (shown on "Check and grade" and "Tag and store"). */
export function peekSerial(state) {
  let n = state.seq.serial || 862;
  let s;
  do { s = 'TW-' + String(n++).padStart(6, '0'); } while (state.tyres.some((t) => t.serial === s));
  return s;
}

/** How many good tyres this site has had today for a job, for "Listed here today" on screen 1. */
export function todayAtSite(state, siteId, now, job = null) {
  const d = startOfDay(now);
  return (state.sourcing || []).filter((x) => x.site === siteId && x.ok && (!job || x.job === job) && startOfDay(x.at) === d).length;
}

/** "Racks P1 to P3", "Racks 1 and 2", "Bay 1": the bays a group of tyres sits in, as the boards write them. */
export function bayText(bays) {
  const list = Array.from(new Set((bays || []).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!list.length) return '';
  if (list.length === 1) return list[0];
  const m = list.map((b) => /^(Rack|Bay) (\S+)$/.exec(b));
  if (m.every((x) => x && x[1] === m[0][1])) {
    const word = m[0][1] + 's';
    const ids = m.map((x) => x[2]);
    const num = ids.map((x) => Number(String(x).replace(/^\D+/, '')));
    const pre = ids.map((x) => String(x).replace(/\d+$/, ''));
    const run = list.length > 2 && pre.every((x) => x === pre[0]) && num.every((n, i) => i === 0 || n === num[i - 1] + 1);
    if (run) return `${word} ${ids[0]} to ${ids[ids.length - 1]}`;
    return `${word} ${ids.slice(0, -1).join(', ')} and ${ids[ids.length - 1]}`;
  }
  return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
}

/** Take to the base: the tyre arrives In inspection on A3 with its 4 photos; grading happens there. */
export function takeToBase(state, siteId, read, now) {
  const site = siteById(state, siteId);
  const serial = nextSerial(state);
  const t = {
    serial, modelId: read.modelId, tread: null, year: read.year, grade: null,
    owner: site.providerId ? 'consignment' : 'tyrewow', providerId: site.providerId, location: 'base', bay: 'Receiving',
    status: 'in-inspection', priceOverride: null, tradeOverride: null, payout: null,
    photos: { whole: true, side: true, tread: true, date: true }, listedAt: null, confirmedAt: null, orderId: null, holdId: null,
    background: false, sourcedAt: now, sourcePoint: site.name, history: [], listedBy: null
  };
  state.tyres.push(t);
  state.sourcing.push({ at: now, site: siteId, job: 'base', ok: true, serial, bay: null });
  state.lastSite = siteId;
  return t;
}

/** List at this site: graded on the phone, tagged, kept in the provider's bay; on sale after the photos are processed. */
export function listAtSite(state, siteId, draft, who, now) {
  const site = siteById(state, siteId);
  const t = {
    serial: nextSerial(state), modelId: draft.modelId, tread: Number(draft.tread), year: Number(draft.year), grade: draft.grade,
    owner: 'consignment', providerId: site.providerId, location: 'site', bay: draft.bay,
    status: 'processing', processingUntil: now + PROCESSING_MS, priceOverride: null, tradeOverride: null, payout: null,
    photos: { whole: true, side: true, tread: true, date: true }, listedAt: now, confirmedAt: now, orderId: null, holdId: null,
    background: false, sourcedAt: now, sourcePoint: site.name, history: [], listedBy: who
  };
  state.tyres.push(t);
  if (site.bays && !site.bays.includes(draft.bay)) site.bays.push(draft.bay);
  state.sourcing.push({ at: now, site: siteId, job: 'list', ok: true, serial: t.serial, bay: draft.bay });
  state.lastSite = siteId;
  return t;
}
export function rejectOnSite(state, siteId, job, reason, now) {
  state.sourcing.push({ at: now, site: siteId, job, ok: false, serial: null, bay: null, reason });
  state.lastSite = siteId;
}

/** The checks on "Check and grade": tread above the listing minimum and a grade chosen. */
export function gradeErrors(state, d) {
  const e = {};
  const tr = Number(d.tread);
  if (d.tread === '' || Number.isNaN(tr)) e.tread = 'Enter the measured tread depth.';
  else if (tr <= state.settings.minTreadMm) e.tread = `Below the minimum to list ([${state.settings.minTreadMm.toFixed(1)}] mm). Reject it, or take it to the base.`;
  if (!d.pattern) e.pattern = 'Choose the tread pattern.';
  if (!d.grade) e.grade = 'Choose a grade.';
  return e;
}
export const payoutRuleText = (state, d) => {
  const b = band(state.settings, Number(d.tread) || 0);
  return `From the payout rule for ${d.size}, ${b.label}.`;
};

/** Run summary (screen 5): today's tyres by job and site. */
export function runSummary(state, now) {
  const d = startOfDay(now);
  const today = (state.sourcing || []).filter((x) => startOfDay(x.at) === d);
  const group = (job) => {
    const by = {};
    today.filter((x) => x.job === job).forEach((x) => {
      const g = by[x.site] = by[x.site] || { site: siteById(state, x.site), good: 0, rejected: 0, bays: new Set() };
      if (x.ok) g.good++; else g.rejected++;
      if (x.bay) g.bays.add(x.bay);
    });
    return Object.values(by);
  };
  const base = group('base').map((g) => Object.assign(g, { note: g.rejected ? `${g.good} good, ${g.rejected} rejected` : `${g.good} good` }));
  const list = group('list').map((g) => Object.assign(g, { note: [bayText(Array.from(g.bays)), g.rejected ? `${g.rejected} rejected` : ''].filter(Boolean).join(', ') || `${g.good} listed` }));
  const sum = (gs) => gs.reduce((a, g) => a + g.good, 0);
  return { base, list, baseCount: sum(base), listCount: sum(list), total: sum(base) + sum(list), finished: state.sourcingFinishedAt && startOfDay(state.sourcingFinishedAt) === d };
}

/** Collections (screen 6): the chosen run's stops grouped by provider, with how many are set aside. */
export function runCollections(state, run) {
  const out = [];
  if (!run) return out;
  run.stops.forEach((serial) => {
    const t = state.tyres.find((x) => x.serial === serial);
    if (!t || !['set-aside', 'awaiting-provider', 'collected'].includes(t.status) && !(t.status === 'withdrawn' && t.rejectedAtPickup)) return;
    let g = out.find((x) => x.provider.id === t.providerId);
    if (!g) { g = { provider: state.providers.find((p) => p.id === t.providerId), tyres: [] }; out.push(g); }
    g.tyres.push(t);
  });
  return out;
}
/** Runs the driver can open: today's, then the next ones with tyres on them. */
export function driverRuns(state, now) {
  const d = startOfDay(now);
  return state.runs.filter((r) => startOfDay(r.day) >= d && (startOfDay(r.day) === d || r.stops.length)).sort((a, b) => a.day - b.day);
}

/** One provider's stop on a collection run: what the driver sees on Collections (screen 6). */
export function stopInfo(state, g) {
  const p = g.provider || {};
  const waiting = g.tyres.filter((t) => t.status === 'awaiting-provider');
  const ready = g.tyres.filter((t) => t.status === 'set-aside');
  const done = g.tyres.filter((t) => t.status === 'collected' || t.rejectedAtPickup);
  const orders = Array.from(new Set(g.tyres.map((t) => t.orderId).filter(Boolean)));
  const ordersText = (orders.length > 1 ? 'orders ' : 'order ') + orders.join(', ');
  const bays = bayText(g.tyres.map((t) => t.bay));
  const hours = String(p.hours || '').replace(/^[^,]*,\s*/, '');
  let status = 'ready';
  if (waiting.length) status = 'waiting';
  else if (!ready.length) status = 'done';
  const by = waiting.map((t) => t.setAsideBy).filter(Boolean).sort((a, b) => a - b)[0] || null;
  return { status, waiting, ready, done, orders, ordersText, bays, hours, by };
}

/** The next set-aside tyre to scan at a provider on this run (Scan and check, screen 7). */
export function nextToScan(state, run, providerId) {
  return runCollections(state, run).filter((g) => !providerId || g.provider.id === providerId)
    .flatMap((g) => g.tyres).find((t) => t.status === 'set-aside') || null;
}
/** The provider stop to open after this one: the first with a set-aside tyre left. */
export function nextStop(state, run) {
  const g = runCollections(state, run).find((x) => x.tyres.some((t) => t.status === 'set-aside'));
  return g ? g.provider.id : null;
}

/** What a scanned tag means: in this collection, not set aside yet, already collected, or the wrong tyre. */
export function scanResult(state, run, serial) {
  const s = String(serial || '').trim().toUpperCase();
  const t = state.tyres.find((x) => x.serial === s);
  if (!run || !t || !run.stops.includes(s)) return { kind: 'wrong', serial: s, tyre: t || null };
  if (t.status === 'set-aside') return { kind: 'ok', serial: s, tyre: t };
  if (t.status === 'awaiting-provider') return { kind: 'waiting', serial: s, tyre: t };
  if (t.status === 'collected') return { kind: 'collected', serial: s, tyre: t };
  return { kind: 'wrong', serial: s, tyre: t };
}

/** A serial for the "scan a wrong tag" demo button: a tyre at the same provider that is not on the run. */
export function wrongTagFor(state, run, providerId) {
  const t = state.tyres.find((x) => x.providerId === providerId && !run.stops.includes(x.serial) && x.status === 'available' && !x.background)
    || state.tyres.find((x) => !run.stops.includes(x.serial) && x.status === 'available');
  return t ? t.serial : 'TW-000818';
}

/** Finish run (screen 5): stamps the day's sourcing run as finished. */
export function finishRun(state, now) {
  state.sourcingFinishedAt = now;
  return runSummary(state, now);
}

/** Who can open the driver app: the user's own A11 switch when set, otherwise their role's A12 data rule
 *  (on for Owner and Driver). Disabled users cannot sign in. */
export function canUseDriverApp(state, u) {
  if (!u || u.status === 'Disabled') return false;
  if (typeof u.driverApp === 'boolean') return u.driverApp;
  const role = state.roles.find((r) => r.id === u.role);
  return !!(role && role.data && role.data.driverApp);
}
export function driverUser(state) {
  const u = state.staff.find((x) => x.id === state.persons.driver) || null;
  return { user: u, allowed: canUseDriverApp(state, u) };
}

// ---------- Sign-in (added 21 Dec 2026 at the client's request) ----------
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/**
 * Driver app sign-in with a Tyrewow staff email. The prototype does not check passwords, but one must be typed.
 * Returns { ok: true, user, twoStep } or { ok: false, errors: { email?, password? } }.
 */
export function driverSignIn(state, email, password) {
  const e = String(email || '').trim().toLowerCase();
  const errors = {};
  if (!e) errors.email = 'Enter your email.';
  else if (!EMAIL.test(e)) errors.email = 'Enter an email like name@example.co.nz.';
  if (!String(password || '')) errors.password = 'Enter your password.';
  if (errors.email) return { ok: false, errors };
  const user = state.staff.find((u) => String(u.email || '').toLowerCase() === e);
  if (!user) errors.email = 'No Tyrewow staff account uses this email.';
  else if (user.status === 'Disabled') errors.email = 'This account is turned off. Ask the Owner to turn it on in Users.';
  else if (!canUseDriverApp(state, user)) errors.email = 'This account cannot use the driver app. Only the Owner, Operations and Driver roles can, or staff given driver app access in Users.';
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, user, twoStep: !!user.twoStep };
}
/** The second step of a two-step sign-in: the 6-digit code that was texted (or emailed when there is no mobile). */
export function checkSignInCode(expected, entered) {
  const v = String(entered || '').replace(/\s+/g, '');
  if (!v) return 'Enter the 6-digit code.';
  if (!/^\d{6}$/.test(v)) return 'The code is 6 numbers.';
  if (v !== String(expected)) return 'That code is not right. Check the message and try again.';
  return '';
}
/** Where the code goes, shown without the full number: "021 ••• 0000", or the email when there is no mobile. */
export function codeDestination(user) {
  if (user.mobile) { const d = user.mobile.replace(/\s+/g, ''); return { channel: 'Text', to: user.mobile, shown: d.slice(0, 3) + ' ••• ' + d.slice(-4) }; }
  return { channel: 'Email', to: user.email, shown: user.email };
}

// ---------- "Where are you?" search ----------
/** Sites whose name, kind or area holds every word typed, in the app's usual order (last used first). */
export function searchSites(state, q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const list = sitesFor(state);
  if (!words.length) return list;
  return list.filter((x) => { const hay = [x.name, x.kind, x.area || ''].join(' ').toLowerCase(); return words.every((w) => hay.includes(w)); });
}
