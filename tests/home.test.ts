import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { setupTestDb } from './helpers/nodeDb';
import { MIGRATIONS } from '../src/db/migrations';
import { MetricLog, MetricId, loadMetricSummaries, metricCaption, metricText, setMetric, summarizeMetric } from '../src/db/metrics';
import { loadWeek, trimWeek } from '../src/features/week';
import { loadArea } from '../src/features/area';
import { createTask, setTaskCompleted } from '../src/db/tasks';
import { createEvent } from '../src/db/events';
import { AREA_SLUGS, listCategories } from '../src/db/categories';
import { buildBackup, restoreBackup } from '../src/lib/backupCore';
import { addDays, combineDateTime, startOfWeek, todayISO } from '../src/lib/dates';

before(async () => {
  await setupTestDb();
});

const logs = (metric: MetricId, xs: [string, number][]): MetricLog[] => xs.map(([date, value]) => ({ metric, date, value }));

test('metric changes match the home screen captions', () => {
  const today = '2026-12-11'; // Friday
  const steps = summarizeMetric('steps', logs('steps', [['2026-12-01', 9000], ['2026-12-03', 11000], ['2026-12-10', 11360], ['2026-12-11', 10240]]), today, 1);
  assert.equal(steps.value, 10240);
  assert.equal(metricCaption('steps', steps, 'kg', null), '+8% this week');
  const screen = summarizeMetric('screen', logs('screen', [['2026-12-02', 185], ['2026-12-11', 160]]), today, 1);
  assert.equal(metricCaption('screen', screen, 'kg', null), '−25 min vs last week');
  assert.equal(metricText('screen', 160, 'kg'), '2h 40m');
  const weight = summarizeMetric('weight', logs('weight', [['2026-11-28', 82.4], ['2026-12-09', 81.6]]), today, 1);
  assert.equal(weight.value, 81.6);
  assert.equal(metricCaption('weight', weight, 'kg', null), '−0.8 kg this month');
  assert.equal(metricCaption('calories', { value: 2350, change: null }, 'kg', 2600), 'of 2,600 today');
});

test('metrics never invent a comparison', () => {
  const today = '2026-12-11';
  assert.deepEqual(summarizeMetric('steps', logs('steps', [[today, 5000]]), today, 1), { value: 5000, change: null });
  assert.deepEqual(summarizeMetric('weight', logs('weight', [['2026-12-02', 80]]), today, 1), { value: 80, change: null });
  assert.equal(metricCaption('steps', { value: null, change: null }, 'kg', null), 'Tap to log');
});

test('week list: done, overdue and repeating items', async () => {
  const today = '2026-12-09'; // fixed Wednesday
  const mon = startOfWeek(today, 1);
  const done = await createTask({ title: 'Groceries', due_date: mon });
  await setTaskCompleted(done, true);
  await createTask({ title: 'Ancient', due_date: '2026-11-20' });
  await createTask({ title: 'Next week', due_date: addDays(mon, 7) });
  const at = combineDateTime('2026-12-01', '09:00');
  await createEvent({ title: 'Standup', start_at: at, end_at: at + 60000, all_day: false, recurrence: JSON.stringify({ freq: 'daily', interval: 1 }) });
  const week = await loadWeek(today, 1);
  assert.deepEqual(
    week.filter((i) => i.title !== 'Ancient').map((i) => [i.title, i.date]),
    [['Groceries', mon], ['Standup', '2026-12-10']],
  );
  assert.equal(trimWeek(week, 1).shown[0].title === 'Groceries', false);
});

test('areas: seeded slots, filing and backups from before areas existed', async () => {
  const cats = await listCategories();
  assert.deepEqual(AREA_SLUGS.map((s) => cats.find((c) => c.slug === s)?.name), ['Family', 'Work', 'Self-care', 'Trips', 'Home', 'Money']);
  const trips = cats.find((c) => c.slug === 'trips')!;
  await createTask({ title: 'Book hotel', category_id: trips.id });
  assert.deepEqual((await loadArea(trips.id, todayISO())).tasks.map((t) => t.title), ['Book hotel']);

  await setMetric('steps', todayISO(), 4321);
  const b = await buildBackup();
  const old = JSON.parse(JSON.stringify(b));
  old.schemaVersion = 2;
  delete old.tables.metric_logs;
  old.tables.categories = old.tables.categories.filter((c: any) => c.slug !== 'trips').map(({ slug, ...c }: any) => ({ ...c, name: slug === 'money' ? 'Finance' : c.name }));
  old.tables.tasks = [];
  await restoreBackup(old);
  assert.deepEqual((await listCategories()).filter((c) => c.slug).map((c) => c.slug).sort(), [...AREA_SLUGS].sort());
  await restoreBackup(b);
  assert.equal((await loadMetricSummaries(todayISO(), 1)).steps.value, 4321);
});

test('upgrading an existing v2 database keeps user areas and links', () => {
  const db = new DatabaseSync(':memory:');
  for (const m of MIGRATIONS.filter((m) => m.version < 3)) db.exec(m.sql);
  const add = (n: string) => db.prepare("INSERT INTO categories (name, color, icon, sort, created_at) VALUES (?, '#000', 'heart', 1, 0)").run(n);
  ['Personal', 'Work', 'Health', 'My finances', 'Home'].forEach(add);
  db.exec(MIGRATIONS.find((m) => m.version === 3)!.sql);
  const rows = db.prepare('SELECT id, name, slug FROM categories ORDER BY id').all().map((r: any) => [r.id, r.name, r.slug]);
  assert.deepEqual(rows, [[1, 'Personal', null], [2, 'Work', 'work'], [3, 'Self-care', 'selfcare'], [4, 'My finances', null], [5, 'Home', 'home'], [6, 'Trips', 'trips']]);
  const empty = new DatabaseSync(':memory:');
  for (const m of MIGRATIONS) empty.exec(m.sql);
  assert.equal((empty.prepare('SELECT COUNT(*) n FROM categories').get() as any).n, 0);
});
