/**
 * Date helpers. All "ISO dates" in the app are local calendar dates in
 * YYYY-MM-DD form; timestamps are epoch milliseconds. Keeping calendar dates
 * as strings avoids timezone drift for all-day items (due dates, habit logs,
 * expiry dates) and makes them index- and sort-friendly in SQLite.
 */

export type ISODate = string;

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO(): ISODate {
  return toISODate(new Date());
}

export function addDays(s: ISODate, n: number): ISODate {
  const d = parseISODate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/** Add months, clamping the day to the target month's length (Jan 31 + 1 → Feb 28/29). */
export function addMonths(s: ISODate, n: number, preferredDay?: number): ISODate {
  const d = parseISODate(s);
  const day = preferredDay ?? d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const dim = daysInMonth(target.getFullYear(), target.getMonth());
  target.setDate(Math.min(day, dim));
  return toISODate(target);
}

/** Whole days from a to b (b - a). DST-safe because it uses UTC of the calendar dates. */
export function diffDays(a: ISODate, b: ISODate): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

export function weekday(s: ISODate): number {
  return parseISODate(s).getDay();
}

/** Start of week containing s. weekStartsOn: 0 = Sunday, 1 = Monday. */
export function startOfWeek(s: ISODate, weekStartsOn = 1): ISODate {
  const wd = weekday(s);
  const delta = (wd - weekStartsOn + 7) % 7;
  return addDays(s, -delta);
}

export function startOfMonth(s: ISODate): ISODate {
  return s.slice(0, 8) + '01';
}

export function endOfMonth(s: ISODate): ISODate {
  const d = parseISODate(s);
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

export function minDate(a: ISODate, b: ISODate) {
  return a < b ? a : b;
}
export function maxDate(a: ISODate, b: ISODate) {
  return a > b ? a : b;
}

export function eachDay(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  let cur = from;
  while (cur <= to) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

/** Combine an ISO date and "HH:mm" into epoch ms (local time). */
export function combineDateTime(date: ISODate, time: string | null | undefined): number {
  const d = parseISODate(date);
  if (time) {
    const [h, m] = time.split(':').map(Number);
    d.setHours(h, m, 0, 0);
  }
  return d.getTime();
}

export function timeOf(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function dateOf(ms: number): ISODate {
  return toISODate(new Date(ms));
}

// ---------- Formatting ----------

export function formatTime(time: string | null | undefined, use24h = false): string {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  if (use24h) return `${pad(h)}:${pad(m)}`;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${suffix}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const WEEKDAYS_SHORT = WEEKDAYS.map((d) => d.slice(0, 3));
export const WEEKDAYS_MIN = WEEKDAYS.map((d) => d.slice(0, 1));

export function monthName(monthIndex: number, short = false) {
  return short ? MONTHS_SHORT[monthIndex] : MONTHS[monthIndex];
}

/** "Wednesday, 16 December" */
export function formatLongDate(s: ISODate): string {
  const d = parseISODate(s);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "16 Dec 2026" (year omitted when it's the current year) */
export function formatShortDate(s: ISODate, alwaysYear = false): string {
  const d = parseISODate(s);
  const y = d.getFullYear();
  const showYear = alwaysYear || y !== new Date().getFullYear();
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}${showYear ? ` ${y}` : ''}`;
}

/** Human relative label: Today, Tomorrow, Yesterday, Mon, or 16 Dec. */
export function formatRelativeDate(s: ISODate, today: ISODate = todayISO()): string {
  const diff = diffDays(today, s);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff < 7) return WEEKDAYS_SHORT[weekday(s)];
  return formatShortDate(s);
}

export function formatMonthYear(s: ISODate): string {
  const d = parseISODate(s);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function greetingFor(date = new Date()): string {
  const h = date.getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}
