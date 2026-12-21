// Receiving and grading (A3) and the shared listing checks (BRIEF.md "Business logic 8").
// "Set Available" stays disabled until every check passes: tread above the minimum, made in or after the oldest
// year allowed, a complete catalogue model, owner and location, and all 4 photos. Rejects need an A14 reason.
import { priceOf, band } from './pricing.js';

export const PHOTO_SLOTS = [['side', 'Side'], ['tread', 'Tread'], ['date', 'Date stamp'], ['whole', 'Whole tyre']];
const SIZE_RE = /^(\d{3})\/(\d{2})R(\d{2})$/i;

/** Tyres waiting at the base, oldest named serials first. */
export function inspectionQueue(state) {
  return state.tyres.filter((t) => t.status === 'in-inspection')
    .sort((a, b) => (a.background ? 1 : 0) - (b.background ? 1 : 0) || (a.serial > b.serial ? 1 : -1));
}

/** The form's starting values: the saved draft, or what the photos and catalogue already tell us. */
export function draftFor(state, t) {
  const m = state.catalogue.find((x) => x.id === t.modelId) || {};
  const d = Object.assign({
    brand: m.brand || '', model: m.model || '', size: m.width ? `${m.width}/${m.profile}R${m.rim}` : '', rating: m.rating || '', pattern: m.pattern || '',
    tread: t.tread == null ? '' : String(t.tread), year: t.year == null ? '' : String(t.year), grade: t.grade || '',
    retail: '', trade: '', sourcePoint: t.sourcePoint || '', owner: t.owner === 'consignment' ? 'consignment' : 'tyrewow',
    providerId: t.providerId || '', keptAt: 'Base · ' + (t.bay && t.bay !== 'Receiving' ? t.bay : 'Rack B3'),
    photos: Object.assign({ whole: false, side: false, tread: false, date: false }, t.photos || {})
  }, t.draft || {});
  d.photos = Object.assign({}, d.photos);
  return d;
}

/** Prices from the A9 price rule for the tread entered, unless staff typed their own. */
export function draftPrices(state, d) {
  const tread = Number(d.tread);
  const ok = d.tread !== '' && !Number.isNaN(tread);
  const fake = { tread: ok ? tread : 0, modelId: null, priceOverride: null, tradeOverride: null };
  const b = band(state.settings, fake.tread);
  return {
    retail: d.retail !== '' ? Number(d.retail) : ok ? priceOf(state, fake) : null,
    trade: d.trade !== '' ? Number(d.trade) : ok ? priceOf(state, fake, { trade: true }) : null,
    rule: ok ? `From the price rule: ${d.size || 'this size'}, ${b.label.replace(/\[|\]/g, '')}. Change to override this tyre only.` : 'From the price rule, once the tread depth is entered.'
  };
}

/** The checks under the form. Each has ok, label; the photo check counts what is missing. */
export function listingChecks(state, d) {
  const min = state.settings.minTreadMm;
  const oldest = state.settings.oldestYear;
  const tread = Number(d.tread);
  const year = Number(d.year);
  const missing = PHOTO_SLOTS.filter(([k]) => !d.photos[k]);
  const have = 4 - missing.length;
  const out = [
    { key: 'tread', ok: d.tread !== '' && tread > min, label: d.tread === '' ? 'Tread depth not entered' : `Tread above [${min.toFixed(1)}] mm` + (tread > min ? '' : ': too low') },
    { key: 'year', ok: d.year !== '' && year >= oldest, label: d.year === '' ? 'Year made not entered' : `Made [${oldest}] or later` + (year >= oldest ? '' : ': too old') },
    { key: 'model', ok: !!(d.brand.trim() && d.model.trim() && SIZE_RE.test(d.size.trim()) && d.rating.trim() && d.pattern), label: 'Catalogue model complete' },
    { key: 'owner', ok: !!(d.owner && (d.owner !== 'consignment' || d.providerId) && d.keptAt.trim()), label: 'Owner and location' },
    { key: 'grade', ok: !!d.grade, label: d.grade ? 'Grade chosen' : 'Grade not chosen' },
    { key: 'photos', ok: missing.length === 0, label: missing.length === 0 ? 'All 4 photos' : missing.length === 1 ? `${missing[0][1]} photo missing (${have} of 4)` : `${missing.length} photos missing (${have} of 4)` }
  ];
  out.forEach((c) => { if (c.key === 'model' && !c.ok) c.label = 'Catalogue model incomplete'; if (c.key === 'owner' && !c.ok) c.label = 'Owner and location missing'; });
  return out;
}
export const canList = (state, d) => listingChecks(state, d).every((c) => c.ok);

/** Find the catalogue model for the brand, model and size entered, or add it (A8 keeps the completeness rule). */
export function catalogueModel(state, d) {
  const [, w, p, r] = d.size.trim().toUpperCase().match(SIZE_RE) || [];
  const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  let m = state.catalogue.find((x) => !x.isNew && same(x.brand, d.brand) && same(x.model, d.model) && x.width === +w && x.profile === +p && x.rim === +r);
  if (!m) {
    const id = [d.brand, d.model.replace(/[^a-z0-9]/gi, ''), w, p + 'r' + r].join('-').toLowerCase();
    m = { id, brand: d.brand.trim(), model: d.model.trim(), width: +w, profile: +p, rim: +r, size: `${w}/${p}R${r}`, rating: d.rating.trim(), pattern: d.pattern, isNew: false, year: null, newPrice: null, image: 'assets/tyre-representative.jpg', addedAt: Date.now() };
    state.catalogue.push(m);
  }
  return m;
}

/** "Kept at": "Base · Rack B3" or "Penrose Tyre Centre · Rack P3". */
export function parseKeptAt(state, text) {
  const [where, bay = ''] = String(text).split('·').map((x) => x.trim());
  const p = state.providers.find((x) => x.name.toLowerCase() === String(where).toLowerCase());
  return p ? { location: 'site', providerId: p.id, bay: bay || 'Bay 1' } : { location: 'base', providerId: null, bay: bay || 'Receiving' };
}

/** A3 "Set Available and next": the tyre goes on sale with its grade, prices, owner and location. */
export function setAvailable(state, serial, d, now) {
  const t = state.tyres.find((x) => x.serial === serial);
  if (!t || !canList(state, d)) return null;
  const m = catalogueModel(state, d);
  const where = parseKeptAt(state, d.keptAt);
  const rule = { retail: priceOf(state, { tread: Number(d.tread), modelId: m.id, priceOverride: null }), trade: priceOf(state, { tread: Number(d.tread), modelId: m.id, tradeOverride: null }, { trade: true }) };
  Object.assign(t, {
    modelId: m.id, tread: Number(d.tread), year: Number(d.year), grade: d.grade,
    priceOverride: d.retail !== '' && Number(d.retail) !== rule.retail ? Number(d.retail) : null,
    tradeOverride: d.trade !== '' && Number(d.trade) !== rule.trade ? Number(d.trade) : null,
    owner: d.owner, providerId: d.owner === 'consignment' ? d.providerId : where.providerId, location: where.location, bay: where.bay,
    sourcePoint: d.sourcePoint, photos: Object.assign({}, d.photos), status: 'available', listedAt: now, gradedAt: now, background: false
  });
  delete t.draft;
  return t;
}
export function saveDraft(state, serial, d) {
  const t = state.tyres.find((x) => x.serial === serial);
  if (t) t.draft = JSON.parse(JSON.stringify(d));
  return t;
}
/** A3 "Reject and scrap": off sale with an A14 reason (and a note for "Other"). */
export function rejectTyre(state, serial, reason, note, now) {
  const t = state.tyres.find((x) => x.serial === serial);
  if (!t) return null;
  t.status = 'withdrawn';
  t.rejectReason = reason + (note ? ': ' + note : '');
  t.rejectedAt = now;
  delete t.draft;
  const r = ((state.masterLists || {})['reject-reasons'] || []).find((x) => x.name === reason);
  if (r) r.used = (r.used || 0) + 1;
  return t;
}
export const rejectReasons = (state) => ((state.masterLists || {})['reject-reasons'] || []).filter((r) => r.active !== false).map((r) => r.name);
