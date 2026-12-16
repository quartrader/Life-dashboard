/**
 * Recurrence engine for tasks and events.
 *
 * Rules are stored as JSON on the row. Occurrences are computed on the fly
 * (never materialised), so a daily event costs one row no matter how far
 * ahead the calendar is scrolled. Exceptions ("delete this occurrence") are
 * stored as a list of skipped ISO dates.
 *
 * All iteration fast-forwards to the requested range, so expanding a rule
 * that started years ago is still O(range) rather than O(history), except
 * when `count` is used (which requires counting from the start).
 */
import {
  ISODate,
  addDays,
  addMonths,
  diffDays,
  parseISODate,
  startOfWeek,
  weekday,
  WEEKDAYS_SHORT,
  WEEKDAYS,
  formatShortDate,
  monthName,
} from './dates';

export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface Recurrence {
  freq: Frequency;
  /** Every N periods. >= 1 */
  interval: number;
  /** For weekly rules: weekdays (0 = Sunday). Defaults to the start date's weekday. */
  byWeekday?: number[];
  /** Last allowed occurrence date (inclusive). */
  until?: ISODate | null;
  /** Maximum number of occurrences. */
  count?: number | null;
}

const MAX_ITER = 200000;

export function parseRecurrence(json: string | null | undefined): Recurrence | null {
  if (!json) return null;
  try {
    const r = JSON.parse(json) as Recurrence;
    if (!r || !r.freq) return null;
    return { ...r, interval: Math.max(1, Math.floor(r.interval || 1)) };
  } catch {
    return null;
  }
}

export function serializeRecurrence(r: Recurrence | null): string | null {
  return r ? JSON.stringify(r) : null;
}

/**
 * Yields every occurrence of the rule starting at `start`, in order, with
 * `fromHint` used to skip ahead when the rule has no `count`.
 */
function* iterate(start: ISODate, rule: Recurrence, fromHint?: ISODate): Generator<ISODate> {
  const interval = Math.max(1, rule.interval || 1);
  const canSkip = !rule.count && !!fromHint && fromHint > start;
  let guard = 0;

  switch (rule.freq) {
    case 'daily': {
      let k = 0;
      if (canSkip) k = Math.floor(diffDays(start, fromHint!) / interval);
      while (guard++ < MAX_ITER) {
        yield addDays(start, k * interval);
        k++;
      }
      return;
    }
    case 'weekly': {
      const days = (rule.byWeekday && rule.byWeekday.length ? [...rule.byWeekday] : [weekday(start)]).sort();
      const week0 = startOfWeek(start, 0); // Sunday-based weeks so weekday offsets are 0..6
      let w = 0;
      if (canSkip) w = Math.max(0, Math.floor(diffDays(week0, fromHint!) / 7 / interval) - 1);
      while (guard++ < MAX_ITER) {
        const weekStart = addDays(week0, w * 7 * interval);
        for (const d of days) {
          const date = addDays(weekStart, d);
          if (date >= start) yield date;
        }
        w++;
      }
      return;
    }
    case 'monthly': {
      const day = parseISODate(start).getDate();
      let k = 0;
      if (canSkip) {
        const s = parseISODate(start);
        const f = parseISODate(fromHint!);
        const months = (f.getFullYear() - s.getFullYear()) * 12 + (f.getMonth() - s.getMonth());
        k = Math.max(0, Math.floor(months / interval) - 1);
      }
      while (guard++ < MAX_ITER) {
        yield addMonths(start, k * interval, day);
        k++;
      }
      return;
    }
    case 'yearly': {
      const day = parseISODate(start).getDate();
      let k = 0;
      if (canSkip) {
        const years = parseISODate(fromHint!).getFullYear() - parseISODate(start).getFullYear();
        k = Math.max(0, Math.floor(years / interval) - 1);
      }
      while (guard++ < MAX_ITER) {
        yield addMonths(start, k * 12 * interval, day);
        k++;
      }
      return;
    }
  }
}

/** All occurrence dates within [from, to] (inclusive), excluding exdates. */
export function occurrencesBetween(
  start: ISODate,
  rule: Recurrence | null,
  from: ISODate,
  to: ISODate,
  exdates: ISODate[] = [],
): ISODate[] {
  if (!rule) return start >= from && start <= to && !exdates.includes(start) ? [start] : [];
  const out: ISODate[] = [];
  const ex = new Set(exdates);
  let n = 0;
  for (const date of iterate(start, rule, from)) {
    n++;
    if (rule.count && n > rule.count) break;
    if (rule.until && date > rule.until) break;
    if (date > to) break;
    if (date >= from && !ex.has(date)) out.push(date);
  }
  return out;
}

/** First occurrence strictly after `after` (or on/after when inclusive). */
export function nextOccurrence(
  start: ISODate,
  rule: Recurrence | null,
  after: ISODate,
  inclusive = false,
  exdates: ISODate[] = [],
): ISODate | null {
  if (!rule) {
    const ok = inclusive ? start >= after : start > after;
    return ok && !exdates.includes(start) ? start : null;
  }
  const ex = new Set(exdates);
  let n = 0;
  for (const date of iterate(start, rule, after)) {
    n++;
    if (rule.count && n > rule.count) return null;
    if (rule.until && date > rule.until) return null;
    if ((inclusive ? date >= after : date > after) && !ex.has(date)) return date;
  }
  return null;
}

export function describeRecurrence(rule: Recurrence | null, start?: ISODate): string {
  if (!rule) return 'Does not repeat';
  const n = rule.interval;
  let base = '';
  switch (rule.freq) {
    case 'daily':
      base = n === 1 ? 'Every day' : `Every ${n} days`;
      break;
    case 'weekly': {
      const days = rule.byWeekday && rule.byWeekday.length ? rule.byWeekday : start ? [weekday(start)] : [];
      const sorted = [...days].sort();
      let dayText = sorted.map((d) => WEEKDAYS_SHORT[d]).join(', ');
      if (sorted.join() === '1,2,3,4,5') dayText = 'weekdays';
      else if (sorted.length === 7) dayText = 'every day';
      else if (sorted.length === 1) dayText = WEEKDAYS[sorted[0]];
      base = n === 1 ? `Weekly on ${dayText}` : `Every ${n} weeks on ${dayText}`;
      break;
    }
    case 'monthly': {
      const day = start ? parseISODate(start).getDate() : null;
      base = n === 1 ? 'Monthly' : `Every ${n} months`;
      if (day) base += ` on day ${day}`;
      break;
    }
    case 'yearly': {
      const d = start ? parseISODate(start) : null;
      base = n === 1 ? 'Yearly' : `Every ${n} years`;
      if (d) base += ` on ${d.getDate()} ${monthName(d.getMonth(), true)}`;
      break;
    }
  }
  if (rule.until) base += `, until ${formatShortDate(rule.until)}`;
  else if (rule.count) base += `, ${rule.count} times`;
  return base;
}
