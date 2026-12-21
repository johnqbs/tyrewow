// A9 Pricing, Deals and rules: every business rule is a setting (BRIEF.md "Business logic 10"). The page edits a
// draft; "Save changes" checks it, writes the settings, and logs one Audit entry per change. The rest of the
// prototype reads state.settings, so a saved change applies at once (held prices stay as they were: A9 note).

/** Number fields, in board order. tbc marks the board's "To confirm" tag. */
export const NUMBER_FIELDS = {
  orders: [
    { key: 'maxPerOrder', label: 'Most tyres per retail order', help: 'Counts every tyre in the cart, used and new. Trade accounts are not limited.', unit: 'tyres', min: 1, max: 20, int: true },
    { key: 'holdMinutes', label: 'Cart hold time', help: 'Tyres in a cart cannot be bought by anyone else.', unit: 'minutes', min: 1, max: 60, int: true },
    { key: 'holdMaxMinutes', label: 'Longest a hold can run', help: 'Each Add to cart resets the timer to {holdMinutes} minutes, up to this total.', unit: 'minutes', min: 1, max: 120, int: true, tbc: true },
    { key: 'paymentPendingMinutes', label: 'Payment pending', help: 'While a bank check or Afterpay runs, the tyres are not released.', unit: 'minutes', min: 1, max: 60, int: true, tbc: true },
    { key: 'failedPaymentsBeforeRelease', label: 'Failed payments before release', help: 'Then the tyres go back on sale and the customer is told.', unit: 'attempts', min: 1, max: 10, int: true, tbc: true },
    { key: 'homeStartQty', label: 'Starting quantity on home cards', help: '', unit: 'tyre', units: 'tyres', min: 1, max: 20, int: true }
  ],
  matching: [
    { key: 'warningMm', label: 'Tread difference that shows a warning', help: '"Fit tyres with similar tread on the same axle."', unit: 'mm', min: 0.5, max: 5, dp: 1 },
    { key: 'equalWithinMm', label: 'Prefer fewer pickups within', help: 'Tyres this close in tread count as equal, and base stock wins, then a site already in the set.', unit: 'mm', min: 0, max: 2, dp: 1, tbc: true },
    { key: 'otherBrandsBeforeShowAll', label: 'Other-brand tyres shown before "Show all"', help: '', unit: 'tyres', min: 0, max: 20, int: true }
  ],
  listing: [
    { key: 'minTreadMm', label: 'Lowest tread depth to list', help: 'The legal minimum is 1.5 mm. This is the business minimum.', unit: 'mm', min: 1.5, max: 8, dp: 1, tbc: true },
    { key: 'oldestYear', label: 'Oldest year made to list', help: 'Read from the date stamp on the side wall.', unit: '', min: 2000, max: 2026, int: true, tbc: true, year: true }
  ],
  providers: [
    { key: 'setAsideHours', label: 'Provider confirms "Set aside" within', help: 'Then staff are alerted.', unit: 'work hours', min: 1, max: 24, int: true, tbc: true },
    { key: 'stockCheckDays', label: 'Provider stock check every', help: 'Tyres not confirmed are hidden from the shop until they are.', unit: 'days', min: 1, max: 60, int: true, tbc: true },
    { key: 'reinspectDays', label: 'Re-inspect tyres listed longer than', help: 'Re-checked and re-photographed on the next run.', unit: 'days', min: 7, max: 365, int: true, tbc: true },
    { key: 'collectionLeadDays', label: 'Collection lead time', help: 'Added to the "Ready from" date when a tyre is at a provider site.', unit: 'work day', units: 'work days', min: 0, max: 5, int: true }
  ]
};
export const ALL_NUMBER_FIELDS = Object.values(NUMBER_FIELDS).flat();

/** Two-way choices (segmented buttons). */
export const CHOICES = {
  pickRule: { label: 'How the set is picked', help: 'Deepest set: the deepest tyres whose tread is within the warning below. Smallest difference: closest tread, even if shallower.', tbc: true, options: [['deepest', 'Deepest set within the warning'], ['smallest', 'Smallest tread difference']] },
  payoutRule: { label: 'Payout rule', help: 'Fixed is recommended, so providers know what they will get. Worked out at listing.', tbc: true, options: [['fixed', 'Fixed amount by size and tread'], ['percent', '% of the sale price']] },
  payoutEarned: { label: 'A payout is earned', help: '', tbc: true, options: [['collection', 'At collection from the provider'], ['payment', 'When the customer pays']] },
  settlement: { label: 'Settlement period', help: '', tbc: true, options: [['weekly', 'Weekly'], ['monthly', 'Monthly']] }
};

/** On/off switches. */
export const SWITCHES = {
  matchRating: { label: 'Load and speed rating must match', help: 'On until the client confirms whether a higher rating can be mixed in (for example 91V with 91H).' },
  providersSeePrice: { label: 'Providers see the sale price', help: 'Off: providers see only their own payout.' },
  fittingShops: { label: 'Fitted at a partner tyre shop', help: 'Customers choose an installer shop. Fitting fee [TBC].' },
  privateDelivery: { label: 'To a private address', help: 'Courier delivery. If switched off, customers see Coming soon.', tbc: true },
  afterpay: { label: 'Afterpay', help: "Hidden when the total is outside Afterpay's limits.", tbc: true },
  deals: { label: "Today's offer, Clearance, Specials", help: 'Low priority: data model and filter ready for later.' },
  returnTransportByCustomer: { label: 'Customer pays return transport for faulty tyres', help: 'Exact wording to confirm.', tbc: true },
  chargeFaultyToProvider: { label: 'Charge faulty consignment tyres back to the provider', help: 'As agreed with each provider. Deducted on the next statement.', tbc: true }
};

/** Size groups for the price rule. In the prototype every group uses the same tread bands. */
export const SIZE_GROUPS = ['14 inch passenger', '15 inch passenger', '16 inch passenger', '17 inch passenger', '18 inch passenger', '19 inch and over passenger',
  '15 inch SUV and 4x4', '16 inch SUV and 4x4', '17 inch SUV and 4x4', '18 inch and over SUV and 4x4', 'Light truck and van', 'Run-flat'];

const clone = (v) => JSON.parse(JSON.stringify(v));
/** The editable copy of the settings: numbers as typed text, bands as "$59.00". */
export function draftFrom(settings) {
  const d = {};
  ALL_NUMBER_FIELDS.forEach((f) => { d[f.key] = fmtNumber(f, settings[f.key]); });
  Object.keys(CHOICES).forEach((k) => { d[k] = settings[k]; });
  Object.keys(SWITCHES).forEach((k) => { d[k] = settings[k] !== false; });
  d.bands = settings.priceBands.map((b) => ({ retail: fmtMoney(b.retail), trade: fmtMoney(b.trade) }));
  return d;
}
export const fmtMoney = (n) => '$' + Number(n).toFixed(2);
export const fmtNumber = (f, v) => (v == null ? '' : f.int ? String(Math.round(v)) : Number(v).toFixed(f.dp || 1));
export const parseMoney = (v) => { const t = String(v == null ? '' : v).replace(/[$,\s]/g, ''); return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(+t * 100) / 100 : NaN; };
export const parseNumber = (f, v) => { const t = String(v == null ? '' : v).trim(); if (!/^-?\d+(\.\d+)?$/.test(t)) return NaN; return f.int ? (Number.isInteger(+t) ? +t : NaN) : +t; };

/** Errors by key ("bands.0.retail" for a price). */
export function validateRules(draft) {
  const e = {};
  ALL_NUMBER_FIELDS.forEach((f) => {
    const v = parseNumber(f, draft[f.key]);
    if (Number.isNaN(v)) e[f.key] = f.int ? 'Enter a whole number.' : 'Enter a number, like 2.5.';
    else if (v < f.min || v > f.max) e[f.key] = `Enter ${f.min} to ${f.max}.`;
  });
  const hold = parseNumber({ int: true }, draft.holdMinutes);
  const max = parseNumber({ int: true }, draft.holdMaxMinutes);
  if (!e.holdMaxMinutes && !e.holdMinutes && max < hold) e.holdMaxMinutes = 'This cannot be shorter than the cart hold time.';
  const most = parseNumber({ int: true }, draft.maxPerOrder);
  const start = parseNumber({ int: true }, draft.homeStartQty);
  if (!e.homeStartQty && !e.maxPerOrder && start > most) e.homeStartQty = 'This cannot be more than the most tyres per retail order.';
  draft.bands.forEach((b, i) => {
    const r = parseMoney(b.retail); const t = parseMoney(b.trade);
    if (Number.isNaN(r) || r <= 0) e[`bands.${i}.retail`] = 'Enter a price, like $59.00.';
    if (Number.isNaN(t) || t <= 0) e[`bands.${i}.trade`] = 'Enter a price, like $45.00.';
    else if (!Number.isNaN(r) && t > r) e[`bands.${i}.trade`] = 'The trade price cannot be more than retail.';
  });
  return e;
}

const lower = (t) => t.charAt(0).toLowerCase() + t.slice(1);
const said = (v) => (v === true ? 'on' : v === false ? 'off' : String(v));
/** What a save would change, as audit lines: "Cart hold time: 15 to 5 minutes". */
export function rulesDiff(settings, draft) {
  const out = [];
  ALL_NUMBER_FIELDS.forEach((f) => {
    const v = parseNumber(f, draft[f.key]);
    if (Number.isNaN(v) || v === settings[f.key]) return;
    const unit = f.unit ? ' ' + (f.units && v !== 1 ? f.units : f.unit) : '';
    out.push({ key: f.key, value: v, text: `${f.label}: ${fmtNumber(f, settings[f.key])} to ${fmtNumber(f, v)}${unit}`,
      what: `Changed ${lower(f.label)}`, detail: `${settings[f.key] == null ? 'Not set' : fmtNumber(f, settings[f.key])} → ${fmtNumber(f, v)}${unit}`, where: 'Rules' });
  });
  Object.entries(CHOICES).forEach(([k, c]) => {
    if (draft[k] !== settings[k]) { const name = (x) => (c.options.find((o) => o[0] === x) || [x, x])[1]; out.push({ key: k, value: draft[k], text: `${c.label}: ${name(settings[k])} to ${name(draft[k])}`, what: k === 'payoutEarned' ? 'Changed when a payout is earned' : `Changed ${lower(c.label)}`, detail: `${name(settings[k])} → ${name(draft[k])}`, where: 'Rules' }); }
  });
  Object.entries(SWITCHES).forEach(([k, sw]) => {
    if (draft[k] !== (settings[k] !== false)) out.push({ key: k, value: draft[k], text: `${sw.label}: ${said(settings[k] !== false)} to ${said(draft[k])}`, what: `Turned ${said(draft[k])} "${sw.label}"`, detail: `${said(settings[k] !== false)} → ${said(draft[k])}`, where: 'Rules' });
  });
  settings.priceBands.forEach((b, i) => {
    ['retail', 'trade'].forEach((w) => {
      const v = parseMoney(draft.bands[i][w]);
      if (!Number.isNaN(v) && v !== b[w]) out.push({ key: `bands.${i}.${w}`, value: v, text: `${w === 'retail' ? 'Retail' : 'Trade'} price, ${b.label}: ${fmtMoney(b[w])} to ${fmtMoney(v)}`,
        what: `Changed ${w} price, ${b.label}`, detail: `${w === 'retail' ? 'Retail' : 'Trade'} ${fmtMoney(b[w])} → ${fmtMoney(v)}`, where: 'Pricing' });
    });
  });
  return out;
}

/** "Save changes": writes the valid draft. Returns the changes, or null when the draft has errors. */
export function saveRules(state, draft) {
  if (Object.keys(validateRules(draft)).length) return null;
  const changes = rulesDiff(state.settings, draft);
  const next = clone(state.settings);
  changes.forEach((c) => {
    const m = c.key.match(/^bands\.(\d)\.(retail|trade)$/);
    if (m) next.priceBands[+m[1]][m[2]] = c.value;
    else next[c.key] = c.value;
  });
  state.settings = next;
  return changes;
}
