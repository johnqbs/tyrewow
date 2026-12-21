// Sample places for the checkout's simulated address finder and fitting-shop search (C10). There is no real
// address service in the prototype (requirements 15 Dec: "address lookup ... to be chosen"). Positions are
// approximate latitude and longitude; distances by road are estimated from them (see logic/checkout.js).

// The customer's default area on C10 is Mt Roskill; shop distances from there are the board's figures
// (seed SHOPS[].km), so the board's list shows exactly as drawn.
export const DEFAULT_AREA = 'Mt Roskill';

export const SUBURBS = [
  { name: 'Mt Roskill', postcode: '1041', lat: -36.913, lng: 174.737 },
  { name: 'Mt Albert', postcode: '1025', lat: -36.884, lng: 174.720 },
  { name: 'Sandringham', postcode: '1025', lat: -36.890, lng: 174.735 },
  { name: 'Mt Eden', postcode: '1024', lat: -36.878, lng: 174.757 },
  { name: 'Epsom', postcode: '1023', lat: -36.888, lng: 174.770 },
  { name: 'Newmarket', postcode: '1023', lat: -36.870, lng: 174.777 },
  { name: 'Auckland Central', postcode: '1010', lat: -36.848, lng: 174.763 },
  { name: 'Ponsonby', postcode: '1011', lat: -36.855, lng: 174.743 },
  { name: 'Avondale', postcode: '1026', lat: -36.897, lng: 174.690 },
  { name: 'New Lynn', postcode: '0600', lat: -36.908, lng: 174.684 },
  { name: 'Glen Eden', postcode: '0602', lat: -36.910, lng: 174.650 },
  { name: 'Henderson', postcode: '0612', lat: -36.879, lng: 174.631 },
  { name: 'Onehunga', postcode: '1061', lat: -36.923, lng: 174.785 },
  { name: 'Penrose', postcode: '1061', lat: -36.910, lng: 174.815 },
  { name: 'Ellerslie', postcode: '1051', lat: -36.898, lng: 174.808 },
  { name: 'Botany', postcode: '2013', lat: -36.930, lng: 174.910 },
  { name: 'Manukau', postcode: '2104', lat: -36.993, lng: 174.880 },
  { name: 'Takapuna', postcode: '0622', lat: -36.788, lng: 174.770 },
  { name: 'Albany', postcode: '0632', lat: -36.728, lng: 174.700 },
  { name: 'Pukekohe', postcode: '2120', lat: -37.200, lng: 174.900 }
];

// Where each fitting shop is: a point in the suburb of its address.
export const SHOP_POS = {
  'mt-albert': { lat: -36.887, lng: 174.716 }, 'penrose-shop': { lat: -36.914, lng: 174.821 },
  'henderson-ww': { lat: -36.884, lng: 174.640 }, 'manukau': { lat: -36.989, lng: 174.874 }, 'mt-roskill-shop': { lat: -36.921, lng: 174.744 }
};

// Addresses the simulated finder suggests as the customer types. Any other address can be typed in the
// fields below it (deep dive section 5 row 1: always allow manual entry).
export const SAMPLE_ADDRESSES = [
  { street: '12 Example Street', suburb: 'Mt Roskill', city: 'Auckland', postcode: '1041' },
  { street: '14 Example Street', suburb: 'Mt Roskill', city: 'Auckland', postcode: '1041' },
  { street: '8 Sample Lane', suburb: 'Mt Albert', city: 'Auckland', postcode: '1025' },
  { street: '27 Demo Road', suburb: 'Henderson', city: 'Auckland', postcode: '0612' },
  { street: '3 Placeholder Crescent', suburb: 'Ponsonby', city: 'Auckland', postcode: '1011' },
  { street: '45 Sample Avenue', suburb: 'Epsom', city: 'Auckland', postcode: '1023' },
  { street: '9 Example Place', suburb: 'Takapuna', city: 'Auckland', postcode: '0622' },
  { street: '60 Demo Drive', suburb: 'Botany', city: 'Auckland', postcode: '2013' }
];
export const addressLine = (a) => [a.unit, a.street].filter(Boolean).join(', ') + (a.suburb ? ', ' + a.suburb : '') + (a.city ? ', ' + a.city : '') + (a.postcode ? ' ' + a.postcode : '');
