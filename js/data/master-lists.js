// Seed rows for the master lists (A13, A14). Each list is an array of { name, active, ...extra }.
// Reject reasons and the A14 wording are copied from the boards; the other rows are sample data that follow
// each A13 tile's description. Lists that mirror live records (installer shops, providers, delivery options,
// payment methods, templates) are read from those records instead; see logic/masters.js.
const row = (name, extra = {}) => Object.assign({ name, active: true }, extra);

const SUBURBS = ['Onehunga', 'Ellerslie', 'Newmarket', 'Glen Innes', 'Panmure', 'Otahuhu', 'Papatoetoe', 'Botany', 'Howick', 'Pakuranga',
  'Takapuna', 'Glenfield', 'Birkenhead', 'Northcote', 'Te Atatu', 'Massey', 'New Lynn', 'Avondale', 'Blockhouse Bay', 'Kingsland', 'Papakura', 'Pukekohe'];

export function seedMasterLists(catalogue) {
  const brands = [...new Set(catalogue.map((m) => m.brand))].sort();
  const sizes = [...new Set(catalogue.map((m) => m.size))].sort();
  return {
    brands: brands.map((b) => row(b)),
    sizes: sizes.map((s) => row(s)),
    'tread-patterns': ['Asymmetric', 'Directional', 'Non-directional'].map((n) => row(n)),
    grades: [['A++', 'Tread 8 mm and over, like new'], ['A+', 'Tread 7 to 7.9 mm'], ['A', 'Tread 6 to 6.9 mm'], ['B', 'Tread 5 to 5.9 mm'], ['C', 'Tread 3 to 4.9 mm']].map(([n, note]) => row(n, { note })),
    'tyre-statuses': ['In inspection', 'Processing', 'Available', 'Held', 'Payment pending', 'Sold', 'Awaiting provider', 'Set aside', 'Collected',
      'Packed', 'Dispatched', 'Delivered to shop', 'Fitted', 'Hidden', 'Withdrawn'].map((n) => row(n)),
    'reject-reasons': [
      row('Sidewall damage or bulge', { used: 31 }), row('Uneven or one-sided wear', { used: 22 }),
      row('Below minimum tread depth', { used: 18 }), row('Too old (year made)', { used: 11 }),
      row('Previously repaired or plugged', { used: 9 }), row('Cracking or dry rot', { used: 7 }),
      row('Wrong or unreadable size', { used: 3 }), row('Changed since listing (at pickup)', { used: 2, isNew: true }),
      row('Other (note required)', { used: 5 })
    ],
    'storage-locations': [
      ...['A', 'B', 'C', 'D'].flatMap((r) => [1, 2, 3, 4].map((n) => row(`Rack ${r}${n}`, { note: 'Base' }))),
      row('Rack E1', { note: 'Base' }), row('Rack E2', { note: 'Base' }), row('Inspection bench', { note: 'Base' }),
      row('Dispatch shelf', { note: 'Base' }), row('Returns shelf', { note: 'Base' }), row('Quarantine', { note: 'Base' }),
      ...['Rack P1', 'Rack P2', 'Rack P3'].map((b) => row(b, { note: 'Penrose Tyre Centre' })),
      ...['Rack 1', 'Rack 2'].map((b) => row(b, { note: 'Albany Auto Group' })),
      row('Bay 1', { note: 'Henderson Auto' }),
      ...['Bay 1', 'Bay 2', 'Bay 3'].map((b) => row(b, { note: 'Mt Roskill Tyres' }))
    ],
    'photo-types': ['Whole tyre', 'Side wall', 'Tread', 'Date stamp'].map((n) => row(n)),
    'sourcing-points': [
      row('Penrose Tyre Centre', { note: 'Retailer and provider' }), row('Mt Albert Tyres', { note: 'Retailer' }),
      row('Albany Auto Group', { note: 'Provider' }), row('Henderson Auto', { note: 'Provider' }), row('Mt Roskill Tyres', { note: 'Provider' }),
      row('Manukau Tyre & Brake', { note: 'Retailer' }), row('Henderson Wheel Works', { note: 'Retailer' }),
      ...SUBURBS.map((s) => row(`${s} Tyres`, { note: 'Retailer' })),
      row('Sample Tyre Wholesale Ltd', { note: 'Wholesale supplier' }), row('Demo Tyre Distributors', { note: 'Wholesale supplier' })
    ],
    'incentive-tiers': [row('1 to 19 tyres a month', { note: '[rate TBC]' }), row('20 to 49 tyres a month', { note: '[rate TBC]' }), row('50 or more tyres a month', { note: '[rate TBC]' })],
    'payout-rules': ['13 inch', '14 inch', '15 inch passenger', '15 inch SUV and light truck', '16 inch passenger', '16 inch SUV', '17 inch passenger', '17 inch SUV',
      '18 inch', '19 inch', '20 inch and over', 'Run-flat'].map((g) => row(g, { note: '$[amount] per tyre by tread band [TBC]' })),
    'price-lists': [row('Retail', { note: 'Website price' }), row('Standard trade', { note: 'Trade price' }), row('Volume', { note: 'Trade price [volume terms TBC]' })],
    'deal-types': [row("Today's offer"), row('Clearance'), row('Specials')],
    tax: [row('GST 15%', { note: 'Shown as price + GST' })],
    // The C8 "What is the problem?" choices, word for word. C8 lists the active ones.
    'return-reasons': ['The tyre is faulty or damaged', 'It was damaged during delivery', 'It is not as described in the listing', 'Problem with the fitting', 'Something else'].map((n) => row(n)),
    'claim-outcomes': ['Replace', 'Refund', 'Decline', 'Ask for tyre back'].map((n) => row(n)),
    couriers: [row('Sample Courier Co. [TBC]', { note: 'Address orders' }), row('Shop run (Tyrewow van)', { note: 'Partner shop orders' }), row('Trade van', { note: 'Trade orders' })]
  };
}

// Lists too large to hold in the demo: the board's total, of which the demo lists the catalogue's own rows.
// Brands follow A8 (142 brands); sizes follow A13 (412).
export const MASTER_TOTALS = { brands: 142, sizes: 412 };
