// New Zealand calendar helpers for working days, collection runs and the set-aside window.
// All times are epoch milliseconds; calendar maths happens in Pacific/Auckland time.
const TZ = 'Pacific/Auckland';
const FMT = new Intl.DateTimeFormat('en-NZ', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', weekday: 'short' });
const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
export const HOUR = 3600000;
export const DAY = 24 * HOUR;
export const MINUTE = 60000;

export function nz(ms) {
  const p = FMT.formatToParts(new Date(ms)).reduce((a, x) => (a[x.type] = x.value, a), {});
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute, wd: WD[p.weekday] };
}
// The instant at a NZ wall-clock time.
export function fromNZ(y, m, d, h = 0, min = 0) {
  let t = Date.UTC(y, m - 1, d, h, min) - 13 * HOUR;
  for (let i = 0; i < 2; i++) {
    const p = nz(t);
    const diff = Date.UTC(y, m - 1, d, h, min) - Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    if (!diff) break;
    t += diff;
  }
  return t;
}
export const startOfDay = (ms) => { const p = nz(ms); return fromNZ(p.y, p.m, p.d); };
export const addDays = (ms, n) => { const p = nz(ms); return fromNZ(p.y, p.m, p.d + n, p.h, p.min); };
export const isWorkingDay = (ms) => { const w = nz(ms).wd; return w >= 1 && w <= 5; };
export function addWorkingDays(ms, n) {
  let t = startOfDay(ms);
  let left = n;
  while (left > 0) { t = addDays(t, 1); if (isWorkingDay(t)) left--; }
  return t;
}
export function nextWorkingDay(ms) { return addWorkingDays(ms, 1); }

// Working hours for providers: Monday to Friday, 8 am to 5 pm (A6 provider set-up).
export const WORK_START = 8;
export const WORK_END = 17;
export function addWorkingHours(ms, hours) {
  let t = ms;
  let left = hours * HOUR;
  for (let guard = 0; guard < 60 && left > 0; guard++) {
    const p = nz(t);
    const open = fromNZ(p.y, p.m, p.d, WORK_START);
    const close = fromNZ(p.y, p.m, p.d, WORK_END);
    if (!isWorkingDay(t) || t >= close) { t = fromNZ(p.y, p.m, p.d + 1, WORK_START); continue; }
    if (t < open) t = open;
    const room = close - t;
    if (left <= room) return t + left;
    left -= room;
    t = fromNZ(p.y, p.m, p.d + 1, WORK_START);
  }
  return t;
}
