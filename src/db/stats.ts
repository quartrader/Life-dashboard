/**
 * Life statistics. Every number here is derived from real rows; nothing is
 * estimated or padded. Aggregations run in SQLite where possible.
 */
import { getDb } from './client';
import type { Habit, HabitLog } from './types';
import { ISODate, addDays, eachDay, parseISODate } from '@/lib/dates';
import { computeHabitStats, isScheduledOn, parseSchedule } from '@/lib/habitSchedule';
import { listGoals } from './goals';

export interface DayActivity {
  date: ISODate;
  tasksDone: number;
  habitsDone: number;
  habitsScheduled: number;
}

export interface PeriodStats {
  from: ISODate;
  to: ISODate;
  tasksDue: number;
  tasksDueCompleted: number;
  tasksCompleted: number;
  /** tasksDueCompleted / tasksDue, null if nothing was due */
  taskCompletionRate: number | null;
  habitScheduled: number;
  habitCompleted: number;
  habitConsistency: number | null;
  days: DayActivity[];
  byCategory: { category_id: number | null; name: string | null; color: string | null; n: number }[];
  perHabit: { habit: Habit; consistency: number; completed: number; scheduled: number }[];
}

const ms = (d: ISODate) => parseISODate(d).getTime();

export async function periodStats(from: ISODate, to: ISODate, today: ISODate, weekStartsOn = 1): Promise<PeriodStats> {
  const db = await getDb();
  const end = to > today ? today : to;
  const fromMs = ms(from);
  const toMs = ms(addDays(end, 1));

  const due = await db.getFirstAsync<{ total: number; done: number }>(
    `SELECT COUNT(*) AS total, SUM(CASE WHEN completed_at IS NOT NULL THEN 1 ELSE 0 END) AS done
     FROM tasks WHERE due_date BETWEEN ? AND ?`,
    [from, end],
  );
  const completedPerDay = await db.getAllAsync<{ d: string; n: number }>(
    `SELECT date(completed_at / 1000, 'unixepoch', 'localtime') AS d, COUNT(*) AS n
     FROM tasks WHERE completed_at >= ? AND completed_at < ? GROUP BY d`,
    [fromMs, toMs],
  );
  const byCategory = await db.getAllAsync<PeriodStats['byCategory'][number]>(
    `SELECT t.category_id, c.name, c.color, COUNT(*) AS n FROM tasks t LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.completed_at >= ? AND t.completed_at < ? GROUP BY t.category_id ORDER BY n DESC`,
    [fromMs, toMs],
  );

  // Habits
  const habits = await db.getAllAsync<Habit>('SELECT * FROM habits WHERE archived = 0');
  const logs = habits.length
    ? await db.getAllAsync<HabitLog>(
        `SELECT habit_id, date, status FROM habit_logs WHERE habit_id IN (${habits.map(() => '?').join(',')})`,
        habits.map((h) => h.id),
      )
    : [];
  const logsBy = new Map<number, HabitLog[]>();
  for (const l of logs) {
    if (!logsBy.has(l.habit_id)) logsBy.set(l.habit_id, []);
    logsBy.get(l.habit_id)!.push(l);
  }

  const days = from <= end ? eachDay(from, end) : [];
  const dayMap = new Map<string, DayActivity>(days.map((d) => [d, { date: d, tasksDone: 0, habitsDone: 0, habitsScheduled: 0 }]));
  for (const r of completedPerDay) {
    const a = dayMap.get(r.d);
    if (a) a.tasksDone = r.n;
  }

  let habitScheduled = 0;
  let habitCompleted = 0;
  const perHabit: PeriodStats['perHabit'] = [];
  for (const h of habits) {
    const sched = parseSchedule(h.schedule);
    const hl = logsBy.get(h.id) ?? [];
    const st = computeHabitStats(sched, h.start_date, hl, end, from, weekStartsOn);
    habitScheduled += st.scheduled;
    habitCompleted += st.completed;
    if (st.scheduled > 0) perHabit.push({ habit: h, consistency: st.consistency, completed: st.completed, scheduled: st.scheduled });
    const doneSet = new Set(hl.filter((l) => l.status === 'done').map((l) => l.date));
    for (const d of days) {
      const a = dayMap.get(d)!;
      if (doneSet.has(d)) a.habitsDone++;
      if (sched.type !== 'weekly' && isScheduledOn(sched, h.start_date, d)) a.habitsScheduled++;
    }
  }
  perHabit.sort((a, b) => b.consistency - a.consistency);

  return {
    from,
    to: end,
    tasksDue: due?.total ?? 0,
    tasksDueCompleted: due?.done ?? 0,
    tasksCompleted: completedPerDay.reduce((s, r) => s + r.n, 0),
    taskCompletionRate: due && due.total > 0 ? (due.done ?? 0) / due.total : null,
    habitScheduled,
    habitCompleted,
    habitConsistency: habitScheduled > 0 ? habitCompleted / habitScheduled : null,
    days: [...dayMap.values()],
    byCategory,
    perHabit,
  };
}

export async function goalSummary() {
  const goals = await listGoals('active');
  const completed = await listGoals('completed');
  const avg = goals.length ? goals.reduce((s, g) => s + g.progress, 0) / goals.length : null;
  return { active: goals, completedCount: completed.length, averageProgress: avg };
}

/** Totals for the lifetime/overview row. */
export async function lifetimeTotals() {
  const db = await getDb();
  return db.getFirstAsync<{ tasks: number; habits: number; notes: number; events: number }>(
    `SELECT (SELECT COUNT(*) FROM tasks WHERE completed_at IS NOT NULL) AS tasks,
            (SELECT COUNT(*) FROM habit_logs WHERE status = 'done') AS habits,
            (SELECT COUNT(*) FROM notes) AS notes,
            (SELECT COUNT(*) FROM events) AS events`,
  );
}
