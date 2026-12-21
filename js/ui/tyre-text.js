// Wording built from tyre data, shared by the home cards, the trade shop and the pop-ups (Main-v8-1, Main-v8-2).
import { money } from './format.js';

/** "8 available · from $39.00 each", or "4 available · New". */
export const availText = (model, left, from) => model.isNew ? `${left} available · New` : `${left} available · from ${money(from)} each`;

/** Option A's line under the price: "Best-matched pair: 8.0 and 7.5 mm" (Main-v8-1 pickInfo). */
export function pickText(model, tyres) {
  const q = tyres.length;
  if (model.isNew) return q === 1 ? 'New tyre' : q + ' identical new tyres';
  if (!q) return '';
  const ds = tyres.map((t) => t.tread.toFixed(1));
  const same = ds.every((x) => x === ds[0]);
  if (q === 1) return 'Best tyre: ' + ds[0] + ' mm tread';
  if (same) return (q === 2 ? 'Best-matched pair: both ' : 'Best-matched set: all ') + ds[0] + ' mm';
  return q === 2 ? 'Best-matched pair: ' + ds.join(' and ') + ' mm' : 'Best-matched set: ' + ds.slice(0, -1).join(', ') + ' and ' + ds[ds.length - 1] + ' mm';
}

/** "4.0 to 8.0 mm, different for each tyre" (C1a), "7.5 and 8.0 mm" (C1b), "8.0 mm" (C1c). */
export function treadRange(tyres) {
  const ds = [...new Set(tyres.filter((t) => t.tread != null).map((t) => t.tread))].sort((a, b) => a - b).map((d) => d.toFixed(1));
  if (!ds.length) return 'New';
  if (ds.length === 1) return ds[0] + ' mm';
  if (ds.length === 2) return ds[0] + ' and ' + ds[1] + ' mm';
  return ds[0] + ' to ' + ds[ds.length - 1] + ' mm, different for each tyre';
}

const tyreName = (state, t) => { const m = state.catalogue.find((x) => x.id === t.modelId); return `${m.brand} ${m.model}, ${t.tread == null ? 'new' : t.tread.toFixed(1) + ' mm'}`; };
/** A tyre that sold before it could be held again, and its replacement (cart.js reHoldReplacing). */
export function replacementText(state, r, when) {
  return r.by
    ? `The ${tyreName(state, r.gone)} tyre sold ${when}. We added the next best match, ${tyreName(state, r.by)}.`
    : `The ${tyreName(state, r.gone)} tyre sold ${when}, and there is no matching tyre to replace it.`;
}
