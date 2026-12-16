import { test } from 'node:test';
import assert from 'node:assert/strict';
import { occurrencesBetween, nextOccurrence, describeRecurrence } from '../src/lib/recurrence';
import { computeHabitStats } from '../src/lib/habitSchedule';
import { addMonths, diffDays, startOfWeek } from '../src/lib/dates';

test('daily every 2 days fast-forwards correctly', () => {
  const r = { freq: 'daily' as const, interval: 2 };
  assert.deepEqual(occurrencesBetween('2020-01-01', r, '2026-12-14', '2026-12-20'), ['2026-12-15', '2026-12-17', '2026-12-19']);
});

test('weekly Mon/Wed/Fri', () => {
  const r = { freq: 'weekly' as const, interval: 1, byWeekday: [1, 3, 5] };
  assert.deepEqual(occurrencesBetween('2026-12-01', r, '2026-12-14', '2026-12-20'), ['2026-12-14', '2026-12-16', '2026-12-18']);
});

test('biweekly respects interval phase after skip', () => {
  const r = { freq: 'weekly' as const, interval: 2, byWeekday: [2] };
  // 2026-01-06 is a Tuesday
  const occ = occurrencesBetween('2026-01-06', r, '2026-12-01', '2026-12-31');
  for (const d of occ) assert.equal(diffDays('2026-01-06', d) % 14, 0);
  assert.ok(occ.length >= 2);
});

test('monthly clamps day 31', () => {
  const r = { freq: 'monthly' as const, interval: 1 };
  assert.deepEqual(occurrencesBetween('2026-01-31', r, '2026-01-01', '2026-04-30'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
});

test('yearly leap day', () => {
  const r = { freq: 'yearly' as const, interval: 1 };
  assert.deepEqual(occurrencesBetween('2024-02-29', r, '2025-01-01', '2028-12-31'), ['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
});

test('count and until and exdates', () => {
  const r = { freq: 'daily' as const, interval: 1, count: 3 };
  assert.deepEqual(occurrencesBetween('2026-12-01', r, '2026-11-01', '2026-12-31'), ['2026-12-01', '2026-12-02', '2026-12-03']);
  const u = { freq: 'daily' as const, interval: 1, until: '2026-12-03' };
  assert.deepEqual(occurrencesBetween('2026-12-01', u, '2026-11-01', '2026-12-31', ['2026-12-02']), ['2026-12-01', '2026-12-03']);
});

test('nextOccurrence', () => {
  const r = { freq: 'weekly' as const, interval: 1, byWeekday: [1] };
  assert.equal(nextOccurrence('2026-12-14', r, '2026-12-14'), '2026-12-21');
  assert.equal(nextOccurrence('2026-12-14', r, '2026-12-14', true), '2026-12-14');
  assert.equal(nextOccurrence('2026-12-14', null, '2026-12-14'), null);
  assert.equal(nextOccurrence('2026-12-01', { freq: 'daily', interval: 1, count: 2 }, '2026-12-02'), null);
  assert.match(describeRecurrence(r, '2026-12-14'), /Weekly on Monday/);
});

test('date helpers', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(startOfWeek('2026-12-16', 1), '2026-12-14');
  assert.equal(startOfWeek('2026-12-16', 0), '2026-12-13');
});

test('habit daily streaks', () => {
  const logs = ['2026-12-10', '2026-12-11', '2026-12-13', '2026-12-14', '2026-12-15'].map((date) => ({ date, status: 'done' as const }));
  const s = computeHabitStats({ type: 'daily' }, '2026-12-10', logs, '2026-12-16');
  assert.equal(s.currentStreak, 3); // today not done yet does not break
  assert.equal(s.bestStreak, 3);
  assert.deepEqual(s.missedDates, ['2026-12-12']);
  assert.equal(s.completed, 5);
  assert.equal(s.scheduled, 6);
});

test('habit skipped day is neutral', () => {
  const logs = [
    { date: '2026-12-14', status: 'done' as const },
    { date: '2026-12-15', status: 'skipped' as const },
    { date: '2026-12-16', status: 'done' as const },
  ];
  const s = computeHabitStats({ type: 'daily' }, '2026-12-14', logs, '2026-12-16');
  assert.equal(s.currentStreak, 2);
  assert.equal(s.missed, 0);
  assert.equal(s.consistency, 1);
});

test('habit weekdays schedule', () => {
  // Mon/Wed only; start Mon 2026-12-07
  const logs = ['2026-12-07', '2026-12-09', '2026-12-14'].map((date) => ({ date, status: 'done' as const }));
  const s = computeHabitStats({ type: 'weekdays', days: [1, 3] }, '2026-12-07', logs, '2026-12-16');
  assert.equal(s.currentStreak, 3);
  assert.equal(s.missed, 0);
});

test('habit weekly target', () => {
  // 2x per week, weeks starting Mon 2026-11-30, 12-07, 12-14 (current)
  const logs = ['2026-11-30', '2026-12-02', '2026-12-08', '2026-12-14', '2026-12-15'].map((date) => ({ date, status: 'done' as const }));
  const s = computeHabitStats({ type: 'weekly', times: 2 }, '2026-11-30', logs, '2026-12-16');
  assert.equal(s.streakUnit, 'weeks');
  assert.equal(s.currentStreak, 1);
  assert.equal(s.bestStreak, 1);
  assert.equal(s.missed, 1);
});
