import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb } from './helpers/nodeDb';
import { createTask, listOpenTasks, setTaskCompleted, listCompleted, getTask, listTasksInRange, listTasksForDay } from '../src/db/tasks';
import { createEvent, listOccurrences, skipOccurrence, endSeriesBefore } from '../src/db/events';
import { createHabit, setLog, listHabitsWithStats } from '../src/db/habits';
import { createGoal, getGoal, toggleMilestone } from '../src/db/goals';
import { createNote, listNotes } from '../src/db/notes';
import { createDocument, listDocuments } from '../src/db/documents';
import { periodStats } from '../src/db/stats';
import { buildBackup, restoreBackup, validateBackup } from '../src/lib/backupCore';
import { addDays, combineDateTime, todayISO } from '../src/lib/dates';
import { isFtsAvailable } from '../src/db/client';

let raw: any;
before(async () => {
  raw = await setupTestDb();
});

const today = todayISO();

test('migrations create schema and seed categories', () => {
  const v = raw.prepare('PRAGMA user_version').get();
  assert.equal(v.user_version, 2);
  assert.equal(raw.prepare('SELECT COUNT(*) n FROM categories').get().n, 7);
  assert.ok(isFtsAvailable());
  const idx = raw.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%'").all();
  assert.ok(idx.length >= 15);
});

test('task with subtasks; recurring completion rolls forward and keeps history', async () => {
  const id = await createTask({
    title: 'Water plants',
    due_date: today,
    recurrence: JSON.stringify({ freq: 'daily', interval: 2 }),
    subtasks: [{ title: 'Balcony' }, { title: 'Kitchen', done: true }],
  });
  const before = await getTask(id);
  assert.equal(before!.subtasks.length, 2);
  await setTaskCompleted(id, true);
  const after = await getTask(id);
  assert.equal(after!.task.due_date, addDays(today, 2));
  assert.equal(after!.task.completed_at, null);
  assert.ok(after!.subtasks.every((s) => s.done === 0));
  const hist = await listCompleted();
  assert.equal(hist.length, 1);
  assert.equal(hist[0].series_id, id);
  assert.equal(hist[0].subtask_total, 2);
  // projected occurrences in calendar
  const range = await listTasksInRange(today, addDays(today, 6));
  assert.ok(range.filter((t: any) => t.projected).length >= 2);
  // Reopen the copy rolls back
  await setTaskCompleted(hist[0].id, false);
  assert.equal((await getTask(id))!.task.due_date, today);
  assert.equal((await listCompleted()).length, 0);
});

test('task filters', async () => {
  await createTask({ title: 'Overdue thing', due_date: addDays(today, -3), priority: 3 });
  await createTask({ title: 'Someday idea' });
  await createTask({ title: 'Future', due_date: addDays(today, 5) });
  const t = await listOpenTasks('today');
  assert.ok(t.find((x) => x.title === 'Overdue thing'));
  assert.ok(!t.find((x) => x.title === 'Future'));
  assert.equal((await listOpenTasks('someday')).length, 1);
  assert.equal((await listOpenTasks('upcoming')).filter((x) => x.title === 'Future').length, 1);
  assert.equal((await listOpenTasks('all', { search: 'idea' })).length, 1);
  const day = await listTasksForDay(today);
  assert.ok(day.length >= 2);
});

test('recurring events expand, skip and end', async () => {
  const start = combineDateTime(today, '09:00');
  const id = await createEvent({ title: 'Standup', start_at: start, end_at: start + 30 * 60000, all_day: false, recurrence: JSON.stringify({ freq: 'daily', interval: 1 }) });
  let occ = await listOccurrences(today, addDays(today, 6));
  assert.equal(occ.filter((o) => o.event.id === id).length, 7);
  await skipOccurrence(id, addDays(today, 1));
  occ = await listOccurrences(today, addDays(today, 6));
  assert.equal(occ.filter((o) => o.event.id === id).length, 6);
  await endSeriesBefore(id, addDays(today, 3));
  occ = await listOccurrences(today, addDays(today, 6));
  assert.equal(occ.filter((o) => o.event.id === id).length, 2);
  // multi-day all-day event overlapping the range start
  const s2 = combineDateTime(addDays(today, -2), null);
  await createEvent({ title: 'Trip', start_at: s2, end_at: combineDateTime(addDays(today, 2), null), all_day: true });
  occ = await listOccurrences(today, today);
  assert.ok(occ.find((o) => o.event.title === 'Trip'));
});

test('habits: logs, streaks and stats', async () => {
  const hid = await createHabit({ name: 'Read', icon: 'book', color: '#000', schedule: JSON.stringify({ type: 'daily' }), start_date: addDays(today, -4) });
  for (let i = 4; i >= 1; i--) await setLog(hid, addDays(today, -i), 'done');
  await setLog(hid, addDays(today, -2), 'skipped');
  const [h] = await listHabitsWithStats(1, today);
  assert.equal(h.stats.currentStreak, 3);
  assert.equal(h.todayStatus, null);
  await setLog(hid, today, 'done');
  const [h2] = await listHabitsWithStats(1, today);
  assert.equal(h2.stats.currentStreak, 4);
  const p = await periodStats(addDays(today, -6), today, today, 1);
  assert.equal(p.habitCompleted, 4);
  assert.equal(p.habitConsistency, 1);
});

test('goals progress by milestones', async () => {
  const gid = await createGoal({ title: 'Run 10K', horizon: 'short', progress_mode: 'milestones', milestones: [{ title: '3K' }, { title: '5K' }, { title: '7K' }, { title: '10K' }] });
  const g = await getGoal(gid);
  await toggleMilestone(g!.milestones[0].id, true);
  const g2 = await getGoal(gid);
  assert.equal(g2!.goal.progress, 0.25);
});

test('notes full-text search across checklist items', async () => {
  await createNote({ title: 'Groceries', body: '', is_checklist: true, items: [{ text: 'Oat milk', done: false }, { text: 'Bread', done: true }] });
  await createNote({ title: 'Ideas', body: 'Café menu redesign', is_checklist: false, pinned: true });
  assert.equal((await listNotes('all', { search: 'oat' })).length, 1);
  assert.equal((await listNotes('all', { search: 'cafe' })).length, 1);
  assert.equal((await listNotes('pinned')).length, 1);
});

test('documents yearly next date', async () => {
  await createDocument({ title: 'Anniversary', kind: 'important_date', date: '2015-' + addDays(today, 3).slice(5), repeats_yearly: true, remind_days: [7] });
  const d = (await listDocuments()).find((x) => x.title === 'Anniversary')!;
  assert.equal(d.daysLeft, 3);
  assert.equal(d.status, 'soon');
});

test('backup round-trip restores everything', async () => {
  const b = await buildBackup();
  validateBackup(JSON.parse(JSON.stringify(b)));
  const counts = Object.fromEntries(Object.entries(b.tables).map(([k, v]) => [k, v.length]));
  raw.exec('DELETE FROM tasks; DELETE FROM notes;');
  await restoreBackup(b);
  const b2 = await buildBackup();
  for (const [k, n] of Object.entries(counts)) assert.equal(b2.tables[k].length, n, k);
  assert.equal((await listNotes('all', { search: 'oat' })).length, 1);
  assert.throws(() => validateBackup({ app: 'other' }));
});
