/**
 * Habit scheduling and streak maths. Pure functions, unit-tested.
 *
 * Schedules:
 *  - daily:     every day
 *  - weekdays:  specific days of the week (0 = Sunday)
 *  - interval:  every N days counted from the start date
 *  - weekly:    N times per week on any days (consistency is per week)
 */
import { ISODate, addDays, diffDays, eachDay, startOfWeek, weekday, WEEKDAYS_SHORT } from './dates';

export type HabitSchedule =
  | { type: 'daily' }
  | { type: 'weekdays'; days: number[] }
  | { type: 'interval'; every: number }
  | { type: 'weekly'; times: number };

export interface HabitLogLite {
  date: ISODate;
  status: 'done' | 'skipped';
}

export function parseSchedule(json: string | null | undefined): HabitSchedule {
  try {
    const s = JSON.parse(json || '') as HabitSchedule;
    if (s && s.type) return s;
  } catch {}
  return { type: 'daily' };
}

export function describeSchedule(s: HabitSchedule): string {
  switch (s.type) {
    case 'daily':
      return 'Every day';
    case 'weekdays': {
      const sorted = [...s.days].sort();
      if (sorted.join() === '1,2,3,4,5') return 'Weekdays';
      if (sorted.join() === '0,6') return 'Weekends';
      if (sorted.length === 7) return 'Every day';
      return sorted.map((d) => WEEKDAYS_SHORT[d]).join(' · ');
    }
    case 'interval':
      return s.every === 1 ? 'Every day' : `Every ${s.every} days`;
    case 'weekly':
      return `${s.times}× per week`;
  }
}

/** Is the habit due on this specific date? (weekly-target habits are "available" every day) */
export function isScheduledOn(s: HabitSchedule, startDate: ISODate, date: ISODate): boolean {
  if (date < startDate) return false;
  switch (s.type) {
    case 'daily':
      return true;
    case 'weekdays':
      return s.days.includes(weekday(date));
    case 'interval':
      return diffDays(startDate, date) % Math.max(1, s.every) === 0;
    case 'weekly':
      return true;
  }
}

export interface HabitStats {
  currentStreak: number;
  bestStreak: number;
  /** "days" for day-based schedules, "weeks" for weekly targets */
  streakUnit: 'days' | 'weeks';
  scheduled: number;
  completed: number;
  skipped: number;
  missed: number;
  /** completed / (scheduled - skipped), 0..1 */
  consistency: number;
  missedDates: ISODate[];
}

/**
 * Compute stats for [from, today]. The current day never counts as missed
 * (it isn't over yet) and never breaks a streak.
 */
export function computeHabitStats(
  s: HabitSchedule,
  startDate: ISODate,
  logs: HabitLogLite[],
  today: ISODate,
  from?: ISODate,
  weekStartsOn = 1,
): HabitStats {
  const done = new Set(logs.filter((l) => l.status === 'done').map((l) => l.date));
  const skipped = new Set(logs.filter((l) => l.status === 'skipped').map((l) => l.date));
  const rangeStart = from && from > startDate ? from : startDate;

  if (s.type === 'weekly') return weeklyStats(s.times, startDate, done, skipped, today, rangeStart, weekStartsOn);

  // Day-based schedule
  let scheduled = 0;
  let completed = 0;
  let skippedCount = 0;
  const missedDates: ISODate[] = [];
  if (rangeStart <= today) {
    for (const d of eachDay(rangeStart, today)) {
      if (!isScheduledOn(s, startDate, d)) continue;
      if (done.has(d)) {
        scheduled++;
        completed++;
      } else if (skipped.has(d)) {
        skippedCount++;
      } else if (d < today) {
        scheduled++;
        missedDates.push(d);
      }
    }
  }

  // Best streak over full history
  let best = 0;
  let run = 0;
  if (startDate <= today) {
    for (const d of eachDay(startDate, today)) {
      if (!isScheduledOn(s, startDate, d)) continue;
      if (done.has(d)) {
        run++;
        best = Math.max(best, run);
      } else if (skipped.has(d)) {
        // neutral
      } else if (d < today) {
        run = 0;
      }
    }
  }

  // Current streak: walk backwards from today
  let current = 0;
  let cursor = today;
  let guard = 0;
  while (cursor >= startDate && guard++ < 100000) {
    if (isScheduledOn(s, startDate, cursor)) {
      if (done.has(cursor)) current++;
      else if (skipped.has(cursor)) {
        // neutral
      } else if (cursor !== today) break;
    }
    cursor = addDays(cursor, -1);
  }

  return {
    currentStreak: current,
    bestStreak: Math.max(best, current),
    streakUnit: 'days',
    scheduled,
    completed,
    skipped: skippedCount,
    missed: missedDates.length,
    consistency: scheduled > 0 ? completed / scheduled : 0,
    missedDates,
  };
}

function weeklyStats(
  times: number,
  startDate: ISODate,
  done: Set<string>,
  skipped: Set<string>,
  today: ISODate,
  rangeStart: ISODate,
  weekStartsOn: number,
): HabitStats {
  const target = Math.max(1, times);
  const thisWeek = startOfWeek(today, weekStartsOn);
  const countWeek = (ws: ISODate) => {
    let c = 0;
    for (let i = 0; i < 7; i++) if (done.has(addDays(ws, i))) c++;
    return c;
  };

  let scheduled = 0;
  let completed = 0;
  const missedDates: ISODate[] = [];
  for (let ws = startOfWeek(rangeStart, weekStartsOn); ws <= thisWeek; ws = addDays(ws, 7)) {
    const c = countWeek(ws);
    if (ws === thisWeek) {
      // In-progress week only counts what's been done so far.
      scheduled += Math.min(c, target);
      completed += Math.min(c, target);
    } else {
      scheduled += target;
      completed += Math.min(c, target);
      if (c < target) missedDates.push(ws);
    }
  }

  let best = 0;
  let run = 0;
  for (let ws = startOfWeek(startDate, weekStartsOn); ws < thisWeek; ws = addDays(ws, 7)) {
    if (countWeek(ws) >= target) {
      run++;
      best = Math.max(best, run);
    } else run = 0;
  }
  let current = countWeek(thisWeek) >= target ? 1 : 0;
  for (let ws = addDays(thisWeek, -7); ws >= startOfWeek(startDate, weekStartsOn); ws = addDays(ws, -7)) {
    if (countWeek(ws) >= target) current++;
    else break;
  }

  return {
    currentStreak: current,
    bestStreak: Math.max(best, current),
    streakUnit: 'weeks',
    scheduled,
    completed,
    skipped: [...skipped].filter((d) => d >= rangeStart && d <= today).length,
    missed: missedDates.length,
    consistency: scheduled > 0 ? completed / scheduled : 0,
    missedDates,
  };
}

/** Progress toward this week's target for weekly habits. */
export function weekProgress(times: number, done: ISODate[], today: ISODate, weekStartsOn = 1) {
  const ws = startOfWeek(today, weekStartsOn);
  const we = addDays(ws, 6);
  const count = done.filter((d) => d >= ws && d <= we).length;
  return { count, target: times };
}
