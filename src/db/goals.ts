import { getDb, now } from './client';
import { emitChange } from './bus';
import type { Goal, GoalHorizon, GoalProgressMode, Milestone } from './types';
import type { ISODate } from '@/lib/dates';

export interface GoalInput {
  title: string;
  description?: string | null;
  horizon: GoalHorizon;
  category_id?: number | null;
  target_date?: ISODate | null;
  progress_mode: GoalProgressMode;
  manual_progress?: number;
  milestones?: { id?: number; title: string; done?: boolean; due_date?: ISODate | null }[];
}

export interface GoalWithProgress extends Goal {
  progress: number; // 0..1
  ms_total: number;
  ms_done: number;
  task_total: number;
  task_done: number;
  habit_count: number;
}

const GOAL_SELECT = `
SELECT g.*,
  (SELECT COUNT(*) FROM milestones m WHERE m.goal_id = g.id) AS ms_total,
  (SELECT COUNT(*) FROM milestones m WHERE m.goal_id = g.id AND m.done = 1) AS ms_done,
  (SELECT COUNT(*) FROM tasks t WHERE t.goal_id = g.id AND (t.recurrence IS NULL OR t.completed_at IS NOT NULL)) AS task_total,
  (SELECT COUNT(*) FROM tasks t WHERE t.goal_id = g.id AND t.completed_at IS NOT NULL) AS task_done,
  (SELECT COUNT(*) FROM habits h WHERE h.goal_id = g.id AND h.archived = 0) AS habit_count
FROM goals g`;

export function goalProgress(g: Omit<GoalWithProgress, 'progress'>): number {
  if (g.status === 'completed') return 1;
  switch (g.progress_mode) {
    case 'manual':
      return Math.min(1, Math.max(0, g.manual_progress / 100));
    case 'tasks':
      return g.task_total ? g.task_done / g.task_total : 0;
    case 'milestones':
    default:
      return g.ms_total ? g.ms_done / g.ms_total : 0;
  }
}

function withProgress(rows: Omit<GoalWithProgress, 'progress'>[]): GoalWithProgress[] {
  return rows.map((r) => ({ ...r, progress: goalProgress(r) }));
}

export async function listGoals(status: 'active' | 'completed' | 'archived' | 'all' = 'active') {
  const db = await getDb();
  const rows = await db.getAllAsync<Omit<GoalWithProgress, 'progress'>>(
    `${GOAL_SELECT} ${status === 'all' ? '' : 'WHERE g.status = ?'}
     ORDER BY g.target_date IS NULL, g.target_date, g.created_at`,
    status === 'all' ? [] : [status],
  );
  return withProgress(rows);
}

export async function countActiveGoals() {
  const db = await getDb();
  const r = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM goals WHERE status = 'active'");
  return r?.n ?? 0;
}

export async function getGoal(id: number) {
  const db = await getDb();
  const row = await db.getFirstAsync<Omit<GoalWithProgress, 'progress'>>(`${GOAL_SELECT} WHERE g.id = ?`, [id]);
  if (!row) return null;
  const milestones = await db.getAllAsync<Milestone>('SELECT * FROM milestones WHERE goal_id = ? ORDER BY sort, id', [id]);
  return { goal: withProgress([row])[0], milestones };
}

async function writeMilestones(goalId: number, list: GoalInput['milestones']) {
  if (!list) return;
  const db = await getDb();
  const keep = list.filter((m) => m.id).map((m) => m.id!) as number[];
  await db.runAsync(
    `DELETE FROM milestones WHERE goal_id = ? ${keep.length ? `AND id NOT IN (${keep.map(() => '?').join(',')})` : ''}`,
    [goalId, ...keep],
  );
  let sort = 0;
  for (const m of list) {
    if (!m.title.trim()) continue;
    if (m.id) {
      await db.runAsync('UPDATE milestones SET title = ?, due_date = ?, sort = ? WHERE id = ?', [m.title.trim(), m.due_date ?? null, sort++, m.id]);
    } else {
      await db.runAsync('INSERT INTO milestones (goal_id, title, due_date, done, sort) VALUES (?, ?, ?, ?, ?)', [
        goalId,
        m.title.trim(),
        m.due_date ?? null,
        m.done ? 1 : 0,
        sort++,
      ]);
    }
  }
}

export async function createGoal(input: GoalInput) {
  const db = await getDb();
  let id = 0;
  await db.withTransactionAsync(async () => {
    const r = await db.runAsync(
      `INSERT INTO goals (title, description, horizon, category_id, target_date, progress_mode, manual_progress, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.title.trim(),
        input.description ?? null,
        input.horizon,
        input.category_id ?? null,
        input.target_date ?? null,
        input.progress_mode,
        input.manual_progress ?? 0,
        now(),
        now(),
      ],
    );
    id = r.lastInsertRowId;
    await writeMilestones(id, input.milestones);
  });
  emitChange('goals');
  return id;
}

export async function updateGoal(id: number, input: GoalInput) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE goals SET title = ?, description = ?, horizon = ?, category_id = ?, target_date = ?, progress_mode = ?,
         manual_progress = ?, updated_at = ? WHERE id = ?`,
      [
        input.title.trim(),
        input.description ?? null,
        input.horizon,
        input.category_id ?? null,
        input.target_date ?? null,
        input.progress_mode,
        input.manual_progress ?? 0,
        now(),
        id,
      ],
    );
    await writeMilestones(id, input.milestones);
  });
  emitChange('goals');
}

export async function setManualProgress(id: number, pct: number) {
  const db = await getDb();
  await db.runAsync('UPDATE goals SET manual_progress = ?, updated_at = ? WHERE id = ?', [Math.round(Math.min(100, Math.max(0, pct))), now(), id]);
  emitChange('goals');
}

export async function setGoalStatus(id: number, status: Goal['status']) {
  const db = await getDb();
  await db.runAsync('UPDATE goals SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?', [
    status,
    status === 'completed' ? now() : null,
    now(),
    id,
  ]);
  emitChange('goals');
}

export async function deleteGoal(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM goals WHERE id = ?', [id]);
  emitChange('goals', 'tasks', 'habits');
}

export async function toggleMilestone(id: number, done: boolean) {
  const db = await getDb();
  await db.runAsync('UPDATE milestones SET done = ?, completed_at = ? WHERE id = ?', [done ? 1 : 0, done ? now() : null, id]);
  emitChange('goals');
}

export async function addMilestone(goalId: number, title: string) {
  const db = await getDb();
  const max = await db.getFirstAsync<{ m: number | null }>('SELECT MAX(sort) AS m FROM milestones WHERE goal_id = ?', [goalId]);
  await db.runAsync('INSERT INTO milestones (goal_id, title, sort) VALUES (?, ?, ?)', [goalId, title.trim(), (max?.m ?? 0) + 1]);
  emitChange('goals');
}

export async function listHabitsForGoal(goalId: number) {
  const db = await getDb();
  return db.getAllAsync<{ id: number; name: string; color: string; icon: string }>(
    'SELECT id, name, color, icon FROM habits WHERE goal_id = ? AND archived = 0 ORDER BY sort',
    [goalId],
  );
}
