import { getDb, now } from './client';
import { emitChange } from './bus';
import type { Subtask, Task, Priority } from './types';
import { ISODate, todayISO, addDays, parseISODate } from '@/lib/dates';
import { nextOccurrence, parseRecurrence } from '@/lib/recurrence';

export interface TaskInput {
  title: string;
  notes?: string | null;
  priority?: Priority;
  category_id?: number | null;
  goal_id?: number | null;
  due_date?: ISODate | null;
  due_time?: string | null;
  reminder_offset?: number | null;
  recurrence?: string | null;
  subtasks?: { id?: number; title: string; done?: boolean }[];
}

const TASK_SELECT = `
SELECT t.*,
  (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) AS subtask_total,
  (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id AND s.done = 1) AS subtask_done
FROM tasks t`;

export type TaskFilter = 'today' | 'upcoming' | 'overdue' | 'someday' | 'all';

export async function listOpenTasks(filter: TaskFilter, opts: { categoryId?: number | null; search?: string } = {}) {
  const db = await getDb();
  const today = todayISO();
  const where: string[] = ['t.completed_at IS NULL'];
  const params: (string | number)[] = [];
  switch (filter) {
    case 'today':
      where.push('t.due_date IS NOT NULL AND t.due_date <= ?');
      params.push(today);
      break;
    case 'upcoming':
      where.push('t.due_date > ?');
      params.push(today);
      break;
    case 'overdue':
      where.push('t.due_date < ?');
      params.push(today);
      break;
    case 'someday':
      where.push('t.due_date IS NULL');
      break;
  }
  if (opts.categoryId) {
    where.push('t.category_id = ?');
    params.push(opts.categoryId);
  }
  if (opts.search?.trim()) {
    where.push('(t.title LIKE ? OR t.notes LIKE ?)');
    const q = `%${opts.search.trim()}%`;
    params.push(q, q);
  }
  return db.getAllAsync<Task>(
    `${TASK_SELECT} WHERE ${where.join(' AND ')}
     ORDER BY t.due_date IS NULL, t.due_date, t.due_time IS NULL, t.due_time, t.priority DESC, t.created_at`,
    params,
  );
}

/** Open tasks due on/before date plus tasks completed on that date (for the Today view). */
export async function listTasksForDay(date: ISODate) {
  const db = await getDb();
  const dayStart = parseISODate(date).getTime();
  const dayEnd = dayStart + 86400000;
  return db.getAllAsync<Task>(
    `${TASK_SELECT}
     WHERE (t.completed_at IS NULL AND t.due_date IS NOT NULL AND t.due_date <= ?)
        OR (t.completed_at >= ? AND t.completed_at < ? AND (t.due_date IS NULL OR t.due_date <= ?))
     ORDER BY t.completed_at IS NOT NULL, t.due_date, t.due_time IS NULL, t.due_time, t.priority DESC`,
    [date, dayStart, dayEnd, date],
  );
}

/**
 * Tasks with a due date in [from, to] for the calendar. Recurring tasks also
 * project their future occurrences so the calendar shows what's coming.
 */
export async function listTasksInRange(from: ISODate, to: ISODate) {
  const db = await getDb();
  const rows = await db.getAllAsync<Task>(
    `${TASK_SELECT} WHERE t.due_date BETWEEN ? AND ? ORDER BY t.due_date, t.due_time`,
    [from, to],
  );
  const recurring = await db.getAllAsync<Task>(
    `${TASK_SELECT} WHERE t.completed_at IS NULL AND t.recurrence IS NOT NULL AND t.due_date IS NOT NULL AND t.due_date <= ?`,
    [to],
  );
  const projected: (Task & { projected?: boolean })[] = [];
  for (const t of recurring) {
    const rule = parseRecurrence(t.recurrence);
    if (!rule) continue;
    let cur = nextOccurrence(t.due_date!, rule, t.due_date!);
    let guard = 0;
    while (cur && cur <= to && guard++ < 400) {
      if (cur >= from) projected.push({ ...t, due_date: cur, projected: true });
      cur = nextOccurrence(t.due_date!, rule, cur);
    }
  }
  return [...rows, ...projected] as (Task & { projected?: boolean })[];
}

export async function getTask(id: number) {
  const db = await getDb();
  const task = await db.getFirstAsync<Task>(`${TASK_SELECT} WHERE t.id = ?`, [id]);
  const subtasks = await db.getAllAsync<Subtask>('SELECT * FROM subtasks WHERE task_id = ? ORDER BY sort, id', [id]);
  return task ? { task, subtasks } : null;
}

async function writeSubtasks(taskId: number, subs: TaskInput['subtasks']) {
  if (!subs) return;
  const db = await getDb();
  const keep = subs.filter((s) => s.id).map((s) => s.id!) as number[];
  if (keep.length) {
    await db.runAsync(`DELETE FROM subtasks WHERE task_id = ? AND id NOT IN (${keep.map(() => '?').join(',')})`, [taskId, ...keep]);
  } else {
    await db.runAsync('DELETE FROM subtasks WHERE task_id = ?', [taskId]);
  }
  let sort = 0;
  for (const s of subs) {
    if (!s.title.trim()) continue;
    if (s.id) {
      await db.runAsync('UPDATE subtasks SET title = ?, done = ?, sort = ? WHERE id = ?', [s.title.trim(), s.done ? 1 : 0, sort++, s.id]);
    } else {
      await db.runAsync('INSERT INTO subtasks (task_id, title, done, sort) VALUES (?, ?, ?, ?)', [taskId, s.title.trim(), s.done ? 1 : 0, sort++]);
    }
  }
}

export async function createTask(input: TaskInput): Promise<number> {
  const db = await getDb();
  let id = 0;
  await db.withTransactionAsync(async () => {
    const r = await db.runAsync(
      `INSERT INTO tasks (title, notes, priority, category_id, goal_id, due_date, due_time, reminder_offset, recurrence, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.title.trim(),
        input.notes ?? null,
        input.priority ?? 0,
        input.category_id ?? null,
        input.goal_id ?? null,
        input.due_date ?? null,
        input.due_date ? input.due_time ?? null : null,
        input.due_date ? input.reminder_offset ?? null : null,
        input.due_date ? input.recurrence ?? null : null,
        now(),
        now(),
      ],
    );
    id = r.lastInsertRowId;
    await writeSubtasks(id, input.subtasks);
  });
  emitChange('tasks');
  return id;
}

export async function updateTask(id: number, input: TaskInput) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE tasks SET title = ?, notes = ?, priority = ?, category_id = ?, goal_id = ?, due_date = ?, due_time = ?,
         reminder_offset = ?, recurrence = ?, updated_at = ? WHERE id = ?`,
      [
        input.title.trim(),
        input.notes ?? null,
        input.priority ?? 0,
        input.category_id ?? null,
        input.goal_id ?? null,
        input.due_date ?? null,
        input.due_date ? input.due_time ?? null : null,
        input.due_date ? input.reminder_offset ?? null : null,
        input.due_date ? input.recurrence ?? null : null,
        now(),
        id,
      ],
    );
    await writeSubtasks(id, input.subtasks);
  });
  emitChange('tasks');
}

export async function deleteTask(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM tasks WHERE id = ?', [id]);
  emitChange('tasks');
}

export async function rescheduleTask(id: number, date: ISODate | null) {
  const db = await getDb();
  await db.runAsync('UPDATE tasks SET due_date = ?, updated_at = ? WHERE id = ?', [date, now(), id]);
  emitChange('tasks');
}

/**
 * Complete or reopen a task.
 * Recurring tasks: completing records a completed copy in history (linked by
 * series_id) and moves the series to its next occurrence, resetting subtasks.
 */
export async function setTaskCompleted(id: number, completed: boolean) {
  const db = await getDb();
  const t = await db.getFirstAsync<Task>('SELECT * FROM tasks WHERE id = ?', [id]);
  if (!t) return;
  const ts = now();
  await db.withTransactionAsync(async () => {
    if (completed) {
      const rule = parseRecurrence(t.recurrence);
      if (rule && t.due_date) {
        const r = await db.runAsync(
          `INSERT INTO tasks (title, notes, priority, category_id, goal_id, due_date, due_time, series_id, completed_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [t.title, t.notes, t.priority, t.category_id, t.goal_id, t.due_date, t.due_time, t.id, ts, ts, ts],
        );
        await db.runAsync(
          'INSERT INTO subtasks (task_id, title, done, sort) SELECT ?, title, done, sort FROM subtasks WHERE task_id = ?',
          [r.lastInsertRowId, t.id],
        );
        // Next occurrence after the current due date; if that's still in the past, catch up to today.
        let next = nextOccurrence(t.due_date, rule, t.due_date);
        const today = todayISO();
        if (next && next < today) next = nextOccurrence(t.due_date, rule, addDays(today, -1));
        if (next) {
          await db.runAsync('UPDATE tasks SET due_date = ?, updated_at = ? WHERE id = ?', [next, ts, t.id]);
          await db.runAsync('UPDATE subtasks SET done = 0 WHERE task_id = ?', [t.id]);
        } else {
          // Series finished: the copy is the final record; remove the template.
          await db.runAsync('DELETE FROM tasks WHERE id = ?', [t.id]);
        }
      } else {
        await db.runAsync('UPDATE tasks SET completed_at = ?, updated_at = ? WHERE id = ?', [ts, ts, id]);
      }
    } else {
      if (t.series_id) {
        // Reopening a recurring occurrence: roll the series back to this date and drop the copy.
        const series = await db.getFirstAsync<Task>('SELECT * FROM tasks WHERE id = ?', [t.series_id]);
        if (series && series.completed_at == null && t.due_date && series.due_date && series.due_date > t.due_date) {
          await db.runAsync('UPDATE tasks SET due_date = ?, updated_at = ? WHERE id = ?', [t.due_date, ts, series.id]);
          await db.runAsync('DELETE FROM tasks WHERE id = ?', [t.id]);
        } else {
          await db.runAsync('UPDATE tasks SET completed_at = NULL, series_id = NULL, updated_at = ? WHERE id = ?', [ts, id]);
        }
      } else {
        await db.runAsync('UPDATE tasks SET completed_at = NULL, updated_at = ? WHERE id = ?', [ts, id]);
      }
    }
  });
  emitChange('tasks', 'goals');
}

export async function toggleSubtask(id: number, done: boolean) {
  const db = await getDb();
  await db.runAsync('UPDATE subtasks SET done = ? WHERE id = ?', [done ? 1 : 0, id]);
  emitChange('tasks');
}

/** Paginated completed-task history, newest first. */
export async function listCompleted(limit = 50, offset = 0, search?: string) {
  const db = await getDb();
  const params: (string | number)[] = [];
  let where = 't.completed_at IS NOT NULL';
  if (search?.trim()) {
    where += ' AND t.title LIKE ?';
    params.push(`%${search.trim()}%`);
  }
  return db.getAllAsync<Task>(`${TASK_SELECT} WHERE ${where} ORDER BY t.completed_at DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
}

export async function clearCompletedHistory(olderThanMs: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM tasks WHERE completed_at IS NOT NULL AND completed_at < ?', [olderThanMs]);
  emitChange('tasks');
}

export async function listTasksForGoal(goalId: number) {
  const db = await getDb();
  return db.getAllAsync<Task>(`${TASK_SELECT} WHERE t.goal_id = ? ORDER BY t.completed_at IS NOT NULL, t.due_date`, [goalId]);
}

export async function countOpenTasks() {
  const db = await getDb();
  const r = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM tasks WHERE completed_at IS NULL');
  return r?.n ?? 0;
}
