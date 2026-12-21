// Seed rules from BRIEF.md "Mock data".
import { buildSeed, CLOCK_START } from '../data/seed.js';
import { dayLong, time } from '../ui/format.js';

export default function (t) {
  const s = buildSeed();
  const n = (f) => s.tyres.filter(f).length;
  const avail = (x) => x.status === 'available';
  t('Demo clock starts on Tuesday 11 November 2026 at 10:30 am', dayLong(CLOCK_START) === 'Tuesday 11 November 2026' && time(CLOCK_START) === '10:30 am', dayLong(CLOCK_START) + ' ' + time(CLOCK_START));
  t('310 tyres available at the base', n((x) => avail(x) && x.location === 'base') === 310);
  t('40 tyres available at provider sites', n((x) => avail(x) && x.location === 'site') === 40);
  t('Penrose 24, Mt Roskill 9, Henderson Auto 7 at their sites', [['penrose', 24], ['mt-roskill', 9], ['henderson-auto', 7]].every(([p, c]) => n((x) => avail(x) && x.location === 'site' && x.providerId === p) === c));
  t('6 Penrose consignment tyres already at the base (A7)', n((x) => avail(x) && x.location === 'base' && x.providerId === 'penrose') === 6);
  t('Albany Auto Group has 11 hidden tyres', n((x) => x.status === 'hidden' && x.providerId === 'albany') === 11);
  t('14 tyres in inspection', n((x) => x.status === 'in-inspection') === 14);
  t('Serials are unique', new Set(s.tyres.map((x) => x.serial)).size === s.tyres.length);
  t('Every tyre has a catalogue model', s.tyres.every((x) => s.catalogue.some((m) => m.id === x.modelId)));
  const HOME_LEFT = [8, 4, 2, 3, 4, 4, 6, 1, 5, 4, 3, 2];
  t('The 12 home models have the Main-v8-2 stock counts (shop stock)', s.homeModelIds.every((id, i) => n((x) => avail(x) && !x.background && x.modelId === id) === HOME_LEFT[i]));
  const cont = s.tyres.filter((x) => x.modelId === 'continental-ecocontact6-195-65r15' && avail(x) && !x.background).map((x) => x.tread);
  t('Continental EcoContact 6 has the 8 tread depths from Main-v8-2', cont.join() === '8,7.5,7,6.5,6,5.5,4.5,4', cont.join());
  const c1b = { 'michelin-primacy4-195-65r15': 2, 'goodyear-efficientgripperformance-195-65r15': 4, 'bridgestone-ecopiaep300-195-65r15': 3 };
  t('C1b group: Michelin 2, Goodyear 4, Bridgestone 3', Object.entries(c1b).every(([m, c]) => n((x) => avail(x) && x.modelId === m) === c));
  const tot = (id) => s.orders.find((o) => o.id === id).lines.reduce((a, l) => a + l.price, 0);
  t('TW-10479 totals $248.00 excl. GST ($285.20 incl.)', tot('TW-10479') === 248);
  t('Every order line points at a tyre', s.orders.every((o) => o.lines.every((l) => s.tyres.some((x) => x.serial === l.serial))));
  t('Fresh seeds are identical', JSON.stringify(buildSeed()) === JSON.stringify(s));
}
