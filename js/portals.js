// The six portals on the control page, the people you can be in each, and where each opens.
// Trade buyer, provider and installer portals share one signed-in trade account (persons.trade),
// because one business can hold several roles with one login (A6).
export const PORTALS = [
  { id: 'site', key: 'site', name: 'Customer website', purpose: 'Vehicle owners search, choose matched tyres and check out.', opens: 'site/index.html', code: 'Home',
    people: [['guest', 'Guest'], ['sam', 'Sam Taylor (signed in, has past orders)'], ['jordan', 'Jordan Lee']] },
  { id: 'trade', key: 'trade', name: 'Trade buyer', purpose: 'Tyre shops buy at trade prices, with Deals and no order limit.', opens: 'trade/index.html', code: 'T3',
    people: [['mt-roskill-tyres', 'Mt Roskill Tyres'], ['auckland-wheel-tyre', 'Auckland Wheel & Tyre (buyer only)']] },
  { id: 'provider', key: 'trade', name: 'Provider portal', purpose: 'Providers set aside sold tyres, confirm stock and see payouts.', opens: 'trade/provider.html', code: 'T6',
    people: [['mt-roskill-tyres', 'Mt Roskill Tyres'], ['penrose-tyre-centre', 'Penrose Tyre Centre'], ['albany-auto-group', 'Albany Auto Group (stock check overdue)']] },
  { id: 'installer', key: 'trade', name: 'Installer shop', purpose: 'Partner shops receive tyres, book fittings and mark them fitted.', opens: 'trade/fitting-jobs.html', code: 'T7',
    people: [['mt-roskill-tyres', 'Mt Roskill Tyres'], ['mt-albert-tyre-auto', 'Mt Albert Tyre & Auto'], ['henderson-wheel-works', 'Henderson Wheel Works']] },
  { id: 'admin', key: 'admin', name: 'Admin', purpose: 'One person runs sourcing, stock, orders, collections and payouts.', opens: 'admin/index.html', code: 'A1',
    people: [['rjohn', 'R. John (Owner)'], ['mere', 'Mere Tane (Operations)'], ['kiri', 'Kiri Wiremu (Warehouse)'], ['hemi', 'Hemi Lord (Finance)'], ['aroha', 'Aroha Pene (Support)']] },
  { id: 'driver', key: 'driver', name: 'Driver app', purpose: 'Takes tyres to the base, lists them at provider sites and collects sold tyres.', opens: 'driver/index.html', code: 'A2',
    people: [['tama', 'Tama Rua (Driver)'], ['mere', 'Mere Tane (Operations, has driver app access)'], ['signed-out', 'Signed out: show the sign-in screen']] }
];
export const portalById = (id) => PORTALS.find((p) => p.id === id);
