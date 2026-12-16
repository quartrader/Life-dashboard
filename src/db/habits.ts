import { getDb, now } from './client';
import { emitChange } from './bus';
import type { Habit, HabitLog } from './types';
import { ISODate, todayISO } from '@/lib/dates';
import { computeHabitStats, parseSchedule, HabitStats } from '@/lib/habitSchedule';

export interface HabitInput {
  name: string;
  description?: string | null;
  icon: string;
  color: string;
  category_id?: number | null;
  goal_id?: number | null;
  schedule: string;
  start_date: ISODate;
  reminder_time?: string | null;
}

export async function listHabits(includeArchived = false) {
  const db = await getDb();
  return db.getAllAsync<Habit>(
    `SELECT * FROM habits ${includeArchived ? '' : 'WHERE archived = 0'} ORDER BY archived, sort, id`,
  );
}

export async function countActiveHabits() {
  const db = await getDb();
  const r = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM habits WHERE archived = 0');
  return r?.n ?? 0;
}

export async function getHabit(id: number) {
  const db = await getDb();
  return db.getFirstAsync<Habit>('SELECT * FROM habits WHERE id = ?', [id]);
}

export async function createHabit(input: HabitInput) {
  const db = await getDb();
  const max = await db.getFirstAsync<{ m: number | null }>('SELECT MAX(sort) AS m FROM habits');
  const r = await db.runAsync(
    `INSERT INTO habits (name, description, icon, color, category_id, goal_id, schedule, start_date, reminder_time, sort, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.name.trim(),
      input.description ?? null,
      input.icon,
      input.color,
      input.category_id ?? null,
      input.goal_id ?? null,
      input.schedule,
      input.start_date,
      input.reminder_time ?? null,
      (max?.m ?? 0) + 1,
      now(),
      now(),
    ],
  );
  emitChange('habits');
  return r.lastInsertRowId;
}

export async function updateHabit(id: number, input: HabitInput) {
  const db = await getDb();
  await db.runAsync(
    `UPDATE habits SET name = ?, description = ?, icon = ?, color = ?, category_id = ?, goal_id = ?, schedule = ?, start_date = ?,
       reminder_time = ?, updated_at = ? WHERE id = ?`,
    [
      input.name.trim(),
      input.description ?? null,
      input.icon,
      input.color,
      input.category_id ?? null,
      input.goal_id ?? null,
      input.schedule,
      input.start_date,
      input.reminder_time ?? null,
      now(),
      id,
    ],
  );
  emitChange('habits');
}

export async function setHabitArchived(id: number, archived: boolean) {
  const db = await getDb();
  await db.runAsync('UPDATE habits SET archived = ?, updated_at = ? WHERE id = ?', [archived ? 1 : 0, now(), id]);
  emitChange('habits');
}

export async function deleteHabit(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM habits WHERE id = ?', [id]);
  emitChange('habits', 'goals');
}

export async function moveHabit(id: number, direction: -1 | 1) {
  const habits = await listHabits();
  const idx = habits.findIndex((h) => h.id === id);
  const swap = habits[idx + direction];
  if (idx < 0 || !swap) return;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    const order = habits.map((h) => h.id);
    [order[idx], order[idx + direction]] = [order[idx + direction], order[idx]];
    for (let i = 0; i < order.length; i++) await db.runAsync('UPDATE habits SET sort = ? WHERE id = ?', [i, order[i]]);
  });
  emitChange('habits');
}

// ---------- Logs ----------

export async function getLogs(habitId: number, from?: ISODate, to?: ISODate) {
  const db = await getDb();
  if (from && to) {
    return db.getAllAsync<HabitLog>('SELECT * FROM habit_logs WHERE habit_id = ? AND date BETWEEN ? AND ? ORDER BY date', [habitId, from, to]);
  }
  return db.getAllAsync<HabitLog>('SELECT * FROM habit_logs WHERE habit_id = ? ORDER BY date', [habitId]);
}

export async function getLogsInRange(from: ISODate, to: ISODate) {
  const db = await getDb();
  return db.getAllAsync<HabitLog>('SELECT * FROM habit_logs WHERE date BETWEEN ? AND ? ORDER BY date', [from, to]);
}

/** Cycle: none → done → skipped → none, or set explicitly. */
export async function setLog(habitId: number, date: ISODate, status: 'done' | 'skipped' | null, note?: string | null) {
  const db = await getDb();
  if (status === null) {
    // Keep a note-only record if a note exists? Notes are attached to logs, so clearing removes it.
    await db.runAsync('DELETE FROM habit_logs WHERE habit_id = ? AND date = ?', [habitId, date]);
  } else {
    await db.runAsync(
      `INSERT INTO habit_logs (habit_id, date, status, note, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(habit_id, date) DO UPDATE SET status = excluded.status, note = COALESCE(excluded.note, habit_logs.note)`,
      [habitId, date, status, note ?? null, now()],
    );
  }
  emitChange('habits', 'goals');
}

export async function setLogNote(habitId: number, date: ISODate, note: string) {
  const db = await getDb();
  const r = await db.runAsync('UPDATE habit_logs SET note = ? WHERE habit_id = ? AND date = ?', [note || null, habitId, date]);
  if (r.changes === 0 && note) {
    await db.runAsync('INSERT INTO habit_logs (habit_id, date, status, note, created_at) VALUES (?, ?, ?, ?, ?)', [habitId, date, 'done', note, now()]);
  }
  emitChange('habits');
}

export async function listHabitNotes(habitId: number, limit = 100) {
  const db = await getDb();
  return db.getAllAsync<HabitLog>(
    "SELECT * FROM habit_logs WHERE habit_id = ? AND note IS NOT NULL AND note <> '' ORDER BY date DESC LIMIT ?",
    [habitId, limit],
  );
}

export interface HabitWithStats {
  habit: Habit;
  stats: HabitStats;
  todayStatus: 'done' | 'skipped' | null;
  doneDates: ISODate[];
  statusByDate: Record<string, 'done' | 'skipped'>;
}

/** Habits with streaks and today's status. Uses one log query for all habits. */
export async function listHabitsWithStats(weekStartsOn: number, today = todayISO()): Promise<HabitWithStats[]> {
  const habits = await listHabits();
  if (!habits.length) return [];
  const db = await getDb();
  const logs = await db.getAllAsync<HabitLog>(
    `SELECT habit_id, date, status FROM habit_logs WHERE habit_id IN (${habits.map(() => '?').join(',')}) ORDER BY date`,
    habits.map((h) => h.id),
  );
  const byHabit = new Map<number, HabitLog[]>();
  for (const l of logs) {
    if (!byHabit.has(l.habit_id)) byHabit.set(l.habit_id, []);
    byHabit.get(l.habit_id)!.push(l);
  }
  return habits.map((habit) => {
    const hl = byHabit.get(habit.id) ?? [];
    const stats = computeHabitStats(parseSchedule(habit.schedule), habit.start_date, hl, today, undefined, weekStartsOn);
    const t = hl.find((l) => l.date === today);
    return {
      habit,
      stats,
      todayStatus: t ? t.status : null,
      doneDates: hl.filter((l) => l.status === 'done').map((l) => l.date),
      statusByDate: Object.fromEntries(hl.map((l) => [l.date, l.status])),
    };
  });
}
