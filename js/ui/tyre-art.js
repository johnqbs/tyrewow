// Tyre images and brand logos. The prototype has no real tyre photos: the "actual photo" placeholders are
// the boards' own SVG drawings (side wall, tread, date stamp, whole tyre), varied a little per tyre so that
// switching between tyres visibly changes the picture. Brand logos are the supplied images.
import { asset } from '../paths.js';
import { esc } from './dom.js';

const LOGO = {
  Yokohama: 'brand-yokohama.png', Continental: 'brand-continental.png', Goodyear: 'brand-goodyear.png',
  Hankook: 'brand-hankook.png', Bridgestone: 'brand-bridgestone.png', Michelin: 'brand-michelin.png'
};
// Years made are stored as the boards show them ("Made 2023"); only clock dates carry the display offset.
export const madeYear = (y) => y == null ? '' : String(y);

/** The brand's logo in place of the brand name (requirements 11 Dec, row 5). Brands without a logo file show their name. */
export function brandLogo(brand, h = 32) {
  if (LOGO[brand]) return `<span class="brandlogo-img" role="img" aria-label="${esc(brand)} logo" style="height:${h}px"><img src="${asset(LOGO[brand])}" alt="" height="${h}"></span>`;
  return `<span class="brandlogo" style="height:${Math.max(24, h - 2)}px"><span class="mk" aria-hidden="true">${esc(brand.charAt(0))}</span>${esc(brand)}</span>`;
}

const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const SVG = (inner, label) => `<svg width="100%" height="100%" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'} style="display:block">${inner}</svg>`;

/** kind: 'whole' | 'side' | 'tread' | 'date'. */
export function photo(tyre, kind, label = '') {
  const h = hash(tyre ? tyre.serial : 'x');
  const off = (h % 7) * 0.9;
  if (kind === 'date') {
    const yr = tyre && tyre.year ? 'Made ' + madeYear(tyre.year) : 'Made';
    return SVG(`<rect width="160" height="120" fill="#262A32"/><rect x="0" y="40" width="160" height="40" fill="#2F343E"/><text x="80" y="66" text-anchor="middle" font-family="Inter,sans-serif" font-weight="700" font-size="17" fill="#8E96A6" letter-spacing="2">${yr}</text>`, label);
  }
  if (kind === 'tread') {
    const groove = tyre && tyre.tread ? Math.max(2, tyre.tread * 0.6) : 4;
    return SVG(`<rect width="160" height="120" fill="#E3E7EE"/><rect y="88" width="160" height="32" fill="#CFD5DF"/><ellipse cx="80" cy="97" rx="36" ry="4" fill="#B3BBC8"/><rect x="46" y="12" width="68" height="84" rx="12" fill="#262A32"/><path d="M63 12v84M80 12v84M97 12v84" stroke="#3E4450" stroke-width="${groove.toFixed(1)}"/><path d="M46 32h68M46 54h68M46 76h68" stroke="#3E4450" stroke-width="2"/>`, label);
  }
  // side wall and whole tyre (the boards use the same drawing; the whole tyre is a little larger)
  const r = kind === 'whole' ? 40 : 38;
  return SVG(`<rect width="160" height="120" fill="#E3E7EE"/><rect y="88" width="160" height="32" fill="#CFD5DF"/><ellipse cx="80" cy="96" rx="40" ry="5" fill="#B3BBC8"/><circle cx="80" cy="54" r="${r}" fill="#262A32"/><circle cx="80" cy="54" r="${r - 5}" fill="none" stroke="#3A3F4A" stroke-width="6" stroke-dasharray="4 2.5" stroke-dashoffset="${off.toFixed(1)}"/><circle cx="80" cy="54" r="19" fill="#2F343E"/>`, label);
}

/** The small photo used on home cards and in the Added to cart pop-up (Main-v8-2). */
export const miniPhoto = (label = '') => `<svg width="100%" height="100%" viewBox="0 0 48 48" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'} style="display:block"><rect width="48" height="48" fill="#E3E7EE"/><rect y="34" width="48" height="14" fill="#CFD5DF"/><circle cx="24" cy="22" r="14" fill="#262A32"/><circle cx="24" cy="22" r="7" fill="#2F343E"/></svg>`;

export const CAM = '<span class="tcam" aria-hidden="true"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#0A1A44" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></span>';

export const stockImage = (h, alt = 'Representative image of the tyre model') => `<img src="${asset('tyre-representative.jpg')}" alt="${esc(alt)}" height="${h}" style="height:${h}px;width:auto;display:block" loading="lazy">`;
