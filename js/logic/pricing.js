// Prices and GST. Requirements 18 Dec and A9 "Price rule": each used tyre is priced from its measured
// tread depth; new tyres are priced per model. Prices show as "$X + GST"; GST is 15%, worked out once
// on the order total excluding GST and rounded to the cent (BRIEF.md "Mock data").
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function band(settings, tread) {
  const bands = settings.priceBands.slice().sort((a, b) => b.from - a.from);
  return bands.find((b) => tread >= b.from) || bands[bands.length - 1];
}

/** Retail or trade price, excluding GST, for one tyre. options.prices: 'rule' (A9 bands) or 'flat' (Home v8.5). */
export function priceOf(state, tyre, { trade = false } = {}) {
  const model = state.catalogue.find((m) => m.id === tyre.modelId);
  if (trade && tyre.tradeOverride != null) return tyre.tradeOverride;
  if (!trade && tyre.priceOverride != null) return tyre.priceOverride;
  if (model && model.isNew) return trade ? 45 : 59;
  if (state.options.prices === 'flat') return trade ? band(state.settings, tyre.tread || 0).trade : 49;
  const b = band(state.settings, tyre.tread || 0);
  return trade ? b.trade : b.retail;
}

export const sum = (xs) => round2(xs.reduce((a, x) => a + x, 0));
export function gst(net, rate = 0.15) { return round2(net * rate); }
export function totals(net, rate = 0.15) { const g = gst(net, rate); return { net: round2(net), gst: g, total: round2(net + g) }; }
