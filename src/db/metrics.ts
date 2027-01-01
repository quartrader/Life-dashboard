/**
 * Steps, screen time, weight and calories: one value per metric per day.
 * Every comparison shown on the home screen is computed from logged days only.
 */
import { getDb, now } from './client';
import { emitChange } from './bus';
import { ISODate, addDays, startOfWeek } from '@/lib/dates';

export type MetricId = 'steps' | 'screen' | 'weight' | 'calories';
export const METRIC_IDS: MetricId[] = ['steps', 'screen', 'weight', 'calories'];

export interface MetricLog {
  metric: MetricId;
  date: ISODate;
  value: number;
}

export async function setMetric(metric: MetricId, date: ISODate, value: number | null) {
  const db = await getDb();
  if (value === null) await db.runAsync('DELETE FROM metric_logs WHERE metric = ? AND date = ?', [metric, date]);
  else await db.runAsync('INSERT OR REPLACE INTO metric_logs (metric, date, value, updated_at) VALUES (?, ?, ?, ?)', [metric, date, value, now()]);
  emitChange('metrics');
}

export async function listMetric(metric: MetricId, limit = 60) {
  const db = await getDb();
  return db.getAllAsync<MetricLog>('SELECT metric, date, value FROM metric_logs WHERE metric = ? ORDER BY date DESC LIMIT ?', [metric, limit]);
}

export interface MetricSummary {
  /** Value for today; weight falls back to the latest entry. */
  value: number | null;
  /** steps: ratio, screen: minutes, weight: kg. null when there is nothing to compare with. */
  change: number | null;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Pure so the arithmetic can be tested without a database. `logs` must be sorted by date. */
export function summarizeMetric(metric: MetricId, logs: MetricLog[], today: ISODate, weekStartsOn: number): MetricSummary {
  const upTo = logs.filter((l) => l.date <= today);
  const todays = upTo.find((l) => l.date === today)?.value ?? null;
  if (metric === 'calories') return { value: todays, change: null };
  if (metric === 'weight') {
    const last = upTo[upTo.length - 1];
    if (!last) return { value: null, change: null };
    // Compare with the last weigh-in before this month, else the first one in it.
    const monthStart = today.slice(0, 8) + '01';
    const before = upTo.filter((l) => l.date < monthStart);
    const base = before.length ? before[before.length - 1] : upTo[0];
    return { value: last.value, change: last.date >= monthStart && base.date !== last.date ? last.value - base.value : null };
  }
  // Daily average this week against the daily average last week.
  const week = startOfWeek(today, weekStartsOn);
  const lastWeek = addDays(week, -7);
  const cur = avg(upTo.filter((l) => l.date >= week).map((l) => l.value));
  const prev = avg(upTo.filter((l) => l.date >= lastWeek && l.date < week).map((l) => l.value));
  if (cur === null || prev === null) return { value: todays, change: null };
  if (metric === 'steps') return { value: todays, change: prev > 0 ? cur / prev - 1 : null };
  return { value: todays, change: cur - prev };
}

export async function loadMetricSummaries(today: ISODate, weekStartsOn: number): Promise<Record<MetricId, MetricSummary>> {
  const db = await getDb();
  const rows = await db.getAllAsync<MetricLog>(
    `SELECT metric, date, value FROM metric_logs WHERE date <= ? AND (metric = 'weight' OR date >= ?) ORDER BY date`,
    [today, addDays(today, -14)],
  );
  const out = {} as Record<MetricId, MetricSummary>;
  for (const m of METRIC_IDS) out[m] = summarizeMetric(m, rows.filter((r) => r.metric === m), today, weekStartsOn);
  return out;
}

// ---------- Display ----------

const KG_PER_LB = 0.45359237;
export const kgTo = (kg: number, unit: 'kg' | 'lb') => (unit === 'kg' ? kg : kg / KG_PER_LB);
export const toKg = (v: number, unit: 'kg' | 'lb') => (unit === 'kg' ? v : v * KG_PER_LB);
export const groupDigits = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Value split into number/unit pairs so units can be set smaller. */
export function metricParts(metric: MetricId, value: number, unit: 'kg' | 'lb'): [string, string][] {
  if (metric === 'screen') {
    const m = Math.round(value);
    return m < 60 ? [[String(m), 'm']] : [[String(Math.floor(m / 60)), 'h'], [String(m % 60), 'm']];
  }
  if (metric === 'weight') return [[kgTo(value, unit).toFixed(1), ` ${unit}`]];
  return [[groupDigits(value), '']];
}

export function metricText(metric: MetricId, value: number, unit: 'kg' | 'lb') {
  const s = metricParts(metric, value, unit)
    .map(([n, u]) => n + u)
    .join(' ');
  return metric === 'calories' ? `${s} kcal` : metric === 'steps' ? `${s} steps` : s;
}

const signed = (s: string, n: number) => (n > 0 ? `+${s}` : n < 0 ? `−${s}` : s);

export function metricCaption(metric: MetricId, s: MetricSummary, unit: 'kg' | 'lb', calorieTarget: number | null): string {
  if (metric === 'calories') {
    if (calorieTarget) return `of ${groupDigits(calorieTarget)} today`;
    return s.value === null ? 'Tap to log' : 'today';
  }
  if (s.change === null) return s.value === null ? 'Tap to log' : metric === 'weight' ? 'latest' : 'today';
  if (metric === 'steps') {
    const p = Math.round(s.change * 100);
    return `${signed(`${Math.abs(p)}%`, p)} this week`;
  }
  if (metric === 'screen') {
    const m = Math.round(s.change);
    return `${signed(`${Math.abs(m)} min`, m)} vs last week`;
  }
  const w = Math.round(kgTo(s.change, unit) * 10) / 10;
  return `${signed(`${Math.abs(w).toFixed(1)} ${unit}`, w)} this month`;
}
