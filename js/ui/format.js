// Display formats from BRIEF.md: "$49.00 + GST", "Thu 13 Nov", "2:30 pm". All dates are shown in NZ time.
import { DISPLAY_YEAR_OFFSET } from '../data/seed.js';
const TZ = 'Pacific/Auckland';
const yr = (y) => String(+y + DISPLAY_YEAR_OFFSET);
export const money = (n) => n == null ? '$[amount]' : '$' + Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const parts = (ms, opts) => new Intl.DateTimeFormat('en-NZ', Object.assign({ timeZone: TZ }, opts)).formatToParts(new Date(ms))
  .reduce((a, p) => (a[p.type] = p.type === 'month' ? p.value.replace('Sept', 'Sep') : p.value, a), {});
export function dayShort(ms) { const p = parts(ms, { weekday: 'short', day: 'numeric', month: 'short' }); return `${p.weekday} ${p.day} ${p.month}`; }
/** "Friday 7 Nov" (C6, C7). */
export function dayMed(ms) { const p = parts(ms, { weekday: 'long', day: 'numeric', month: 'short' }); return `${p.weekday} ${p.day} ${p.month}`; }
export function dayLong(ms) { const p = parts(ms, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return `${p.weekday} ${p.day} ${p.month} ${yr(p.year)}`; }
export function dateShort(ms) { const p = parts(ms, { day: 'numeric', month: 'short' }); return `${p.day} ${p.month}`; }
export function dateFull(ms) { const p = parts(ms, { day: 'numeric', month: 'short', year: 'numeric' }); return `${p.day} ${p.month} ${yr(p.year)}`; }
export function time(ms) {
  const p = parts(ms, { hour: 'numeric', minute: '2-digit', hour12: true });
  return `${p.hour}:${p.minute} ${(p.dayPeriod || '').toLowerCase().replace(/\./g, '')}`;
}
export const dayTime = (ms) => `${dayShort(ms)}, ${time(ms)}`;
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export function clock(ms) { // m:ss
  const s = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
