// A8 Catalogue master: brands and tyre models (SKUs). A tyre is linked to one model when it is graded (A3), and a
// model needs its load and speed rating and tread pattern before any tyre can be listed. The tiles are the board's
// sample counts for the full master list (10,000+ SKUs), plus anything added in the demo.

export const PATTERNS = ['Asymmetric', 'Directional', 'Non-directional'];
export const IMAGE_STATUS = { licensed: ['Licensed', 'b-green'], placeholder: ['Placeholder', 'b-amber'], tbc: ['Licence to confirm', 'b-amber'], missing: ['Missing', 'b-red'] };
// Stock image status by brand, as on the A8 board (Continental licensed, Hankook and Michelin to confirm, Toyo missing).
const BRAND_IMAGE = { Continental: 'licensed', Goodyear: 'placeholder', Hankook: 'tbc', Toyo: 'missing', Yokohama: 'placeholder', Michelin: 'tbc' };
export const imageStatus = (m) => m.imageStatus || BRAND_IMAGE[m.brand] || 'placeholder';
/** Brands and logos panel: the six main brands in the mock. */
export const BRAND_LOGOS = [['Continental', 'supplied'], ['Goodyear', 'supplied'], ['Yokohama', 'supplied'], ['Hankook', 'supplied'], ['Michelin', 'stand-in'], ['Bridgestone', 'supplied']];
const SAMPLE = { brands: 142, skus: 10482, images: 1240 };

const str = (v) => String(v == null ? '' : v).trim();
export const normSize = (v) => {
  const m = str(v).toUpperCase().replace(/\s+/g, '').match(/^(\d{3})\/?(\d{2})Z?R?(\d{2})$/);
  return m ? `${m[1]}/${m[2]}R${m[3]}` : null;
};
export const normRating = (v) => { const m = str(v).toUpperCase().replace(/\s+/g, '').match(/^(\d{2,3})([A-Z])$/); return m ? m[1] + m[2] : null; };
const slug = (brand, name, size) => { const m = size.match(/^(\d+)\/(\d+)R(\d+)/); return [brand, name.replace(/[^a-z0-9]/gi, ''), m[1], m[2] + 'r' + m[3]].join('-').toLowerCase(); };
export const brandsOf = (state) => Array.from(new Set(state.catalogue.map((m) => m.brand))).sort();
/** "Cont" finds Continental: the brand box suggests the existing spelling. */
export function matchBrand(state, typed) {
  const t = str(typed).toLowerCase();
  if (!t) return null;
  return brandsOf(state).find((b) => b.toLowerCase() === t) || brandsOf(state).find((b) => b.toLowerCase().startsWith(t)) || null;
}

export function skuErrors(state, f) {
  const e = {};
  if (!str(f.brand)) e.brand = 'Enter the brand.';
  if (!str(f.model)) e.model = 'Enter the model.';
  const size = normSize(f.size);
  if (!size) e.size = 'Enter the size like 195/65R15.';
  if (!normRating(f.rating)) e.rating = 'Enter the load and speed index, like 91H.';
  if (!PATTERNS.includes(f.pattern)) e.pattern = 'Choose the default tread pattern.';
  if (!Object.keys(e).length) {
    const brand = matchBrand(state, f.brand) || str(f.brand);
    if (state.catalogue.some((m) => m.brand.toLowerCase() === brand.toLowerCase() && m.model.toLowerCase() === str(f.model).toLowerCase() && m.size === size && m.rating === normRating(f.rating))) e.model = 'This SKU is already in the master list.';
  }
  return e;
}
/** "Add SKU": the new model is complete, so tyres can be graded against it straight away. */
export function addSku(state, f, now) {
  if (Object.keys(skuErrors(state, f)).length) return null;
  const brand = matchBrand(state, f.brand) || str(f.brand).replace(/\b\w/g, (c) => c.toUpperCase());
  const size = normSize(f.size);
  const [, w, p, r] = size.match(/^(\d+)\/(\d+)R(\d+)/);
  let id = slug(brand, str(f.model), size); let k = 2;
  while (state.catalogue.some((m) => m.id === id)) id = slug(brand, str(f.model), size) + '-' + k++;
  const m = { id, brand, model: str(f.model), width: +w, profile: +p, rim: +r, size, rating: normRating(f.rating), pattern: f.pattern, isNew: false, year: null, newPrice: null, image: 'assets/tyre-representative.jpg', imageStatus: 'placeholder', addedAt: now };
  state.catalogue.push(m);
  // The master lists (A13, A14) follow: a new brand or size is added to its list.
  const ml = state.masterLists;
  if (ml && ml.brands && !ml.brands.some((b) => b.name.toLowerCase() === brand.toLowerCase())) ml.brands.push({ name: brand, active: true, addedAt: now });
  if (ml && ml.sizes && !ml.sizes.some((x) => x.name === size)) ml.sizes.push({ name: size, active: true, addedAt: now });
  return m;
}

/** CSV columns: brand, model, size, load and speed, tread pattern. A header row is skipped. */
export function parseCsv(text) {
  return String(text || '').split(/\r?\n/).map((line, i) => ({ line: i + 1, cells: line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.trim().replace(/^"|"$/g, '')) }))
    .filter((r) => r.cells.some(Boolean) && !(r.line === 1 && /brand/i.test(r.cells[0])));
}
export function importCsv(state, text, now) {
  const added = []; const skipped = [];
  parseCsv(text).forEach(({ line, cells }) => {
    const norm = (x) => str(x).toLowerCase().replace(/[\s_-]+/g, '');
    const pat = PATTERNS.find((p) => norm(p) === norm(cells[4]));
    const f = { brand: cells[0], model: cells[1], size: cells[2], rating: cells[3], pattern: pat };
    const e = skuErrors(state, f);
    if (Object.keys(e).length) skipped.push({ line, reason: Object.values(e)[0] });
    else added.push(addSku(state, f, now));
  });
  return { added, skipped };
}
export const SAMPLE_CSV = 'Brand,Model,Size,Load and speed,Tread pattern\nContinental,EcoContact 6,205/55R16,91V,Asymmetric\nKumho,Ecsta HS52,215/45R17,91W,Asymmetric\nFalken,Ziex ZE310 Ecorun,195/65R15,91H,Non-directional\nGoodyear,EfficientGrip Performance,195/65R15,91V,Asymmetric';

export function catalogueTiles(state) {
  const added = state.catalogue.filter((m) => m.addedAt);
  const seedBrands = new Set(state.catalogue.filter((m) => !m.addedAt).map((m) => m.brand));
  const newBrands = new Set(added.map((m) => m.brand).filter((b) => !seedBrands.has(b)));
  const ml = state.masterLists && state.masterLists.brands;
  const brands = ml ? ml.length + ((state.masterExtra || {}).brands || 0) : SAMPLE.brands + newBrands.size;
  return { brands, skus: SAMPLE.skus + added.length, images: SAMPLE.images, logos: BRAND_LOGOS.filter(([, x]) => x === 'supplied').length, logoTotal: 9 };
}

export const SKU_FILTERS = [['all', 'All SKUs'], ['stock', 'With tyres available'], ['image', 'Stock image to sort out'], ['added', 'Added in the demo']];
/** Master SKU list: search brand, model or size; models with tyres available first, then by name. */
export function skuRows(state, { q = '', filter = 'all' } = {}) {
  const words = str(q).toLowerCase().split(/\s+/).filter(Boolean);
  const count = (id) => state.tyres.filter((t) => t.modelId === id && t.status === 'available').length;
  return state.catalogue.map((m) => ({ model: m, avail: count(m.id), image: imageStatus(m) }))
    .filter((r) => words.every((w) => `${r.model.brand} ${r.model.model} ${r.model.size} ${r.model.rating}`.toLowerCase().includes(w)))
    .filter((r) => filter === 'all' || (filter === 'stock' ? r.avail > 0 : filter === 'image' ? r.image !== 'licensed' : !!r.model.addedAt))
    .sort((a, b) => (b.model.addedAt || 0) - (a.model.addedAt || 0) || (b.avail > 0) - (a.avail > 0) || `${a.model.brand} ${a.model.model} ${a.model.size}`.localeCompare(`${b.model.brand} ${b.model.model} ${b.model.size}`));
}
