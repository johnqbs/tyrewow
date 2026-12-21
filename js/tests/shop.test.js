// Shop listing, search and cards (BRIEF.md "Business logic 3").
import { buildSeed, CLOCK_START } from '../data/seed.js';
import { parseQuery, shopModels, cardFor } from '../logic/search.js';
import { addToCart, cartOf } from '../logic/cart.js';

const CONT = 'continental-ecocontact6-195-65r15';
const MICH = 'michelin-primacy4-195-65r15';
const sizeOf = (q) => { const p = parseQuery(q).size; return p ? `${p.width}/${p.profile}R${p.rim}` : 'none'; };

export default function (t) {
  const s = buildSeed();
  s.options = s.options || {};

  t('Search reads "195/65R15" as a size', sizeOf('195/65R15') === '195/65R15', sizeOf('195/65R15'));
  t('Search reads "1956515" as the same size', sizeOf('1956515') === '195/65R15', sizeOf('1956515'));
  t('Search reads "195 65 15" as the same size', sizeOf('195 65 15') === '195/65R15', sizeOf('195 65 15'));
  t('Search reads "195/65 R15" as the same size', sizeOf('195/65 R15') === '195/65R15', sizeOf('195/65 R15'));
  t('A brand name is a word search, not a size', parseQuery('Continental').size === null && parseQuery('Continental').words[0] === 'continental');

  const all = shopModels(s);
  t('The shop lists the 12 home models first, in board order', all.slice(0, 12).map((x) => x.model.id).join(',') === s.homeModelIds.join(','));
  t('The 12 home models keep the board counts (8, 4, 2, 3, 4, 4, 6, 1, 5, 4, 3, 2)', all.slice(0, 12).map((x) => x.left).join(',') === '8,4,2,3,4,4,6,1,5,4,3,2', all.slice(0, 12).map((x) => x.left).join(','));
  t('The C1b group follows: Michelin Primacy 4 195/65R15 with 2 left', all.some((x) => x.model.id === MICH && x.left === 2));
  t('Background stock is not listed (15 models in all)', all.length === 15, all.length);

  const s1 = shopModels(s, { query: '1956515' });
  t('"1956515" finds the 195/65R15 models only', s1.length > 0 && s1.every((x) => x.model.size === '195/65R15'), s1.map((x) => x.model.size).join(','));
  t('"195 65 15" gives the same list as "195/65R15"', shopModels(s, { query: '195 65 15' }).length === shopModels(s, { query: '195/65R15' }).length);
  t('"Continental" finds both Continental models', shopModels(s, { query: 'Continental' }).map((x) => x.model.brand).join(',') === 'Continental,Continental');
  t('"continental 195/65r15" finds the EcoContact 6 only', shopModels(s, { query: 'continental 195/65r15' }).map((x) => x.model.id).join(',') === CONT);

  const a4 = shopModels(s, { qty: 4 });
  t('Option A, 4 tyres needed: only models with 4 or more show', a4.length > 0 && a4.every((x) => x.left >= 4), a4.map((x) => x.left).join(','));
  t('Option A, 4 tyres needed: 7 home models and the Goodyear 195/65R15', a4.length === 8, a4.length);

  const c2 = cardFor(s, CONT, 2);
  t('Home card, Continental EcoContact 6 × 2: the deepest pair, 8.0 and 7.5 mm', c2.tyres.map((x) => x.tread.toFixed(1)).join(' ') === '8.0 7.5');
  t('Home card total is the sum of each tyre\'s price ($59 + $59 = $118)', c2.total === 118, c2.total);
  t('Home card "from" price is the cheapest tyre of the model ($39 at 4.0 mm)', c2.from === 39, c2.from);

  addToCart(s, 'guest', c2.tyres.map((x) => x.serial), CLOCK_START, CONT);
  t('Added tyres are grouped by the model that added them', Object.values(cartOf(s, 'guest').from).every((m) => m === CONT));
  const after = cardFor(s, CONT, 2);
  t('After adding 2, the card shows 6 left and picks the next pair', after.left === 6 && after.tyres.map((x) => x.tread.toFixed(1)).join(' ') === '7.0 6.5', after.left + ' ' + after.tyres.map((x) => x.tread).join(' '));
}
