import type { ISODate } from '@/lib/dates';

export interface Category {
  id: number;
  name: string;
  color: string;
  icon: string;
  sort: number;
  /** Fixed side-menu slot on the home screen (see AREA_SLUGS); null for other areas. */
  slug: string | null;
}

export type Priority = 0 | 1 | 2 | 3;

export interface Task {
  id: number;
  title: string;
  notes: string | null;
  priority: Priority;
  category_id: number | null;
  goal_id: number | null;
  due_date: ISODate | null;
  due_time: string | null;
  reminder_offset: number | null;
  recurrence: string | null;
  series_id: number | null;
  completed_at: number | null;
  created_at: number;
  updated_at: number;
  // joined
  subtask_total?: number;
  subtask_done?: number;
}

export interface Subtask {
  id: number;
  task_id: number;
  title: string;
  done: number;
  sort: number;
}

export interface EventRow {
  id: number;
  title: string;
  notes: string | null;
  location: string | null;
  category_id: number | null;
  start_at: number;
  end_at: number;
  all_day: number;
  recurrence: string | null;
  exdates: string;
  reminder_offset: number | null;
  created_at: number;
  updated_at: number;
}

/** A concrete occurrence of an event on a date (recurring events expand to many). */
export interface EventOccurrence {
  event: EventRow;
  date: ISODate;
  start: number;
  end: number;
}

export interface Habit {
  id: number;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  category_id: number | null;
  goal_id: number | null;
  schedule: string;
  start_date: ISODate;
  reminder_time: string | null;
  archived: number;
  sort: number;
  created_at: number;
  updated_at: number;
}

export interface HabitLog {
  id: number;
  habit_id: number;
  date: ISODate;
  status: 'done' | 'skipped';
  note: string | null;
  created_at: number;
}

export type GoalHorizon = 'short' | 'long';
export type GoalProgressMode = 'milestones' | 'tasks' | 'manual';

export interface Goal {
  id: number;
  title: string;
  description: string | null;
  horizon: GoalHorizon;
  category_id: number | null;
  target_date: ISODate | null;
  progress_mode: GoalProgressMode;
  manual_progress: number;
  status: 'active' | 'completed' | 'archived';
  completed_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface Milestone {
  id: number;
  goal_id: number;
  title: string;
  due_date: ISODate | null;
  done: number;
  completed_at: number | null;
  sort: number;
}

export interface Note {
  id: number;
  title: string;
  body: string;
  category_id: number | null;
  is_checklist: number;
  pinned: number;
  favorite: number;
  created_at: number;
  updated_at: number;
  item_total?: number;
  item_done?: number;
}

export interface ChecklistItem {
  id: number;
  note_id: number;
  text: string;
  done: number;
  sort: number;
}

export type DocumentKind = 'passport' | 'id' | 'license' | 'warranty' | 'insurance' | 'subscription' | 'important_date' | 'custom';

export interface DocumentRecord {
  id: number;
  title: string;
  kind: DocumentKind;
  date: ISODate;
  repeats_yearly: number;
  remind_days: string;
  notes: string | null;
  created_at: number;
  updated_at: number;
}
