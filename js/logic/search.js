// Shop listing and search (BRIEF.md "Business logic 3"; Main-v8-1 and Main-v8-2; requirements 11 and 15 Dec).
// The listing shows every model with tyres on sale. "Background" seed stock (see NOTES.md) stays in the
// admin and provider screens only, so the 12 home models keep the board counts.
import { bestSet } from './matching.js';
import { priceOf } from './pricing.js';

const onSale = (t) => !t.background && t.status === 'available';

/**
 * Read a search box value. "195/65R15", "1956515", "195 65 15", "195-65-15" and "195/65 R15" are the same size
 * search; any other words (brand or model names) must all appear in the brand and model name.
 * Returns { size: { width, profile, rim } | null, words: [] }.
 */
export function parseQuery(q) {
  let text = String(q || '').toLowerCase().trim();
  let size = null;
  const m = text.match(/(\d{3})\s*[\/\s-]?\s*(\d{2})(?:\s*[\/\s-]?\s*(?:zr|r)?\s*(\d{2}))?/);
  if (m) {
    size = { width: +m[1], profile: +m[2], rim: m[3] ? +m[3] : null };
    text = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length));
  } else {
    const w = text.match(/\b(\d{3})\b/);
    if (w) { size = { width: +w[1], profile: null, rim: null }; text = text.replace(w[0], ' '); }
  }
  const words = text.split(/[\s,]+/).filter((x) => x && !/^(tyres?|tires?)$/.test(x));
  return { size, words };
}

export function matchesQuery(model, parsed) {
  const { size, words } = parsed;
  if (size) {
    if (size.width && model.width !== size.width) return false;
    if (size.profile && model.profile !== size.profile) return false;
    if (size.rim && model.rim !== size.rim) return false;
  }
  const name = (model.brand + ' ' + model.model).toLowerCase();
  return words.every((w) => name.includes(w));
}

/** Filters on the home page (Main-v8-2 filter panel). Empty values mean "All brands" and "Any". */
export function matchesFilters(model, f = {}) {
  if (f.brand && model.brand !== f.brand) return false;
  if (f.width && model.width !== +f.width) return false;
  if (f.profile && model.profile !== +f.profile) return false;
  if (f.rim && model.rim !== +f.rim) return false;
  if (f.pattern && model.pattern !== f.pattern) return false;
  return true;
}

/**
 * Models in the shop with how many tyres are on sale. Order "recommended" is the home board order, then
 * the rest of the catalogue; "newest" puts the model with the most recently listed tyre first.
 * qty (option A, or a quantity asked in the search) keeps only models with at least that many.
 */
export function shopModels(state, { query = '', qty = 0, filters = {}, sort = 'recommended' } = {}) {
  const count = {}, newest = {};
  state.tyres.forEach((t) => {
    if (!onSale(t)) return;
    count[t.modelId] = (count[t.modelId] || 0) + 1;
    newest[t.modelId] = Math.max(newest[t.modelId] || 0, t.listedAt || 0);
  });
  const rank = (id) => { const i = state.homeModelIds.indexOf(id); return i < 0 ? 1000 + state.catalogue.findIndex((m) => m.id === id) : i; };
  const parsed = parseQuery(query);
  let list = state.catalogue.filter((m) => count[m.id] && matchesQuery(m, parsed) && matchesFilters(m, filters))
    .map((m) => ({ model: m, left: count[m.id], listedAt: newest[m.id] }));
  if (qty > 1) list = list.filter((x) => x.left >= qty);
  list.sort(sort === 'newest' ? (a, b) => b.listedAt - a.listedAt || rank(a.model.id) - rank(b.model.id) : (a, b) => rank(a.model.id) - rank(b.model.id));
  return list;
}

/** One home card: the exact best-matched tyres and total for a quantity, and the lowest single price. */
export function cardFor(state, modelId, qty) {
  const mine = state.tyres.filter((t) => t.modelId === modelId && onSale(t));
  const tyres = bestSet(state, modelId, Math.min(qty, mine.length)).filter((t) => t.modelId === modelId);
  const prices = tyres.map((t) => priceOf(state, t));
  return {
    left: mine.length,
    tyres,
    prices,
    total: prices.reduce((a, p) => a + p, 0),
    from: mine.length ? Math.min(...mine.map((t) => priceOf(state, t))) : null
  };
}
