// Matching: one function for the whole app (BRIEF.md "Business logic 1"; requirements 15 and 16 Dec).
// bestSet() picks the tyres for a model and quantity. The home card total, the tyre page default
// selection, Add to cart and the trade shop all use it, so the price never changes between steps.

/** Tyres that can be sold with this model: same width, profile, rim and tread pattern (A9, locked);
 *  same load and speed rating while A9 says so; Available, or held by this cart (holdId).
 *  trade: the trade shop also sees Deal tyres, which retail customers never see. */
export function candidates(state, modelId, { holdId = null, exclude = [], trade = false } = {}) {
  const m = state.catalogue.find((x) => x.id === modelId);
  if (!m) return [];
  const same = new Set(state.catalogue.filter((x) => x.width === m.width && x.profile === m.profile && x.rim === m.rim
    && x.pattern === m.pattern && x.isNew === m.isNew && (!state.settings.matchRating || x.rating === m.rating)).map((x) => x.id));
  return state.tyres.filter((t) => same.has(t.modelId) && (!t.background || (trade && t.deal && state.settings.deals !== false)) && !exclude.includes(t.serial)
    && (t.status === 'available' || (holdId && t.status === 'held' && t.holdId === holdId)));
}

const brandOf = (state, t) => (state.catalogue.find((m) => m.id === t.modelId) || {}).brand;

// Tie-break: tread depth (deepest first), then base before provider sites, newest year, lowest price, serial.
export function compareTyres(a, b) {
  return (b.tread || 0) - (a.tread || 0)
    || (a.location === 'base' ? 0 : 1) - (b.location === 'base' ? 0 : 1)
    || (b.year || 0) - (a.year || 0)
    || (a.priceOverride || 0) - (b.priceOverride || 0)
    || (a.serial < b.serial ? -1 : a.serial > b.serial ? 1 : 0);
}
const spread = (ts) => ts.length > 1 ? Math.max(...ts.map((t) => t.tread)) - Math.min(...ts.map((t) => t.tread)) : 0;

/** Pick a run of n from tyres sorted deepest first. A9 "How the set is picked":
 *  'deepest' = the deepest run whose spread is within the warning (default); 'smallest' = smallest spread.
 *  On a tie, the deeper run. If no run is within the warning, the smallest spread. */
export function pickRun(sorted, n, settings) {
  const runs = [];
  for (let i = 0; i + n <= sorted.length; i++) runs.push(sorted.slice(i, i + n));
  if (!runs.length) return sorted.slice(0, n);
  const smallest = () => runs.reduce((best, r) => spread(r) < spread(best) - 1e-9 ? r : best, runs[0]);
  if (settings.pickRule === 'smallest') return smallest();
  return runs.find((r) => spread(r) <= settings.warningMm + 1e-9) || smallest();
}

/** List order: this model first, then other brands; deepest tread first within each. */
export function orderList(state, modelId, tyres) {
  return tyres.slice().sort((a, b) => (a.modelId === modelId ? 0 : 1) - (b.modelId === modelId ? 0 : 1) || compareTyres(a, b));
}

/**
 * The best-matched set of n tyres for a model. If the model has fewer than n, take them all and fill
 * from ONE other brand: the tyres closest in tread to the model's deepest tyre, from the brand with the
 * smallest total gap (C1b pick()). Returns tyres in list order.
 */
export function bestSet(state, modelId, n, opts = {}) {
  if (n <= 0) return [];
  const all = candidates(state, modelId, opts);
  const mine = all.filter((t) => t.modelId === modelId).sort(compareTyres);
  if (mine.length >= n) return pickRun(mine, n, state.settings);
  const need = n - mine.length;
  const ref = mine.length ? mine[0].tread : 8;
  const near = (list) => list.slice().sort((a, b) => Math.abs(a.tread - ref) - Math.abs(b.tread - ref) || compareTyres(a, b));
  const others = all.filter((t) => t.modelId !== modelId);
  let fill = near(others).slice(0, need);
  let cost = null;
  const brands = [...new Set(others.map((t) => brandOf(state, t)))].sort();
  brands.forEach((b) => {
    const list = near(others.filter((t) => brandOf(state, t) === b)).slice(0, need);
    if (list.length < need) return;
    const c = list.reduce((a, t) => a + Math.abs(t.tread - ref), 0);
    if (cost === null || c < cost - 1e-9) { cost = c; fill = list; }
  });
  return orderList(state, modelId, mine.concat(fill));
}

/** + on the tyre page: this model first, then the brand already in the set, closest in tread to the deepest chosen tyre. */
export function nextBest(state, modelId, selected, opts = {}) {
  const all = candidates(state, modelId, opts).filter((t) => !selected.includes(t.serial));
  if (!all.length) return null;
  const chosen = orderList(state, modelId, state.tyres.filter((t) => selected.includes(t.serial)));
  const own = all.filter((t) => t.modelId === modelId);
  const ownTop = candidates(state, modelId, opts).filter((t) => t.modelId === modelId).sort(compareTyres)[0];
  const ref = chosen.length ? chosen[0].tread : (ownTop ? ownTop.tread : 8);
  const near = (list) => list.slice().sort((a, b) => Math.abs(a.tread - ref) - Math.abs(b.tread - ref) || compareTyres(a, b));
  if (own.length) return near(own)[0];
  const usedBrands = chosen.filter((t) => t.modelId !== modelId).map((t) => brandOf(state, t));
  const same = all.filter((t) => usedBrands.includes(brandOf(state, t)));
  return near(same.length ? same : all)[0];
}

/** − on the tyre page removes the last tyre in list order: the weakest match. */
export function weakest(state, modelId, selected) {
  const list = orderList(state, modelId, state.tyres.filter((t) => selected.includes(t.serial)));
  return list.length ? list[list.length - 1] : null;
}

/** Match notes shown under "Your tyres" (C1b): good match, tread warning, mixed brands, other brand added. */
export function matchNotes(state, modelId, tyres) {
  const sp = spread(tyres.filter((t) => t.tread != null));
  const brands = new Set(tyres.map((t) => brandOf(state, t)));
  return {
    spread: sp,
    good: tyres.length > 1 && sp <= state.settings.warningMm + 1e-9,
    warning: tyres.length > 1 && sp > state.settings.warningMm + 1e-9,
    mixedBrands: brands.size > 1,
    otherBrandAdded: tyres.some((t) => t.modelId !== modelId)
  };
}

/** How many tyres of this model (and its matches) can be sold right now. */
export const availableCount = (state, modelId, opts) => candidates(state, modelId, opts).filter((t) => t.modelId === modelId).length;
