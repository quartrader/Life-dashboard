import { listTasksForDay } from '@/db/tasks';
import { listOccurrencesOn } from '@/db/events';
import { listHabitsWithStats } from '@/db/habits';
import { listGoals } from '@/db/goals';
import { listUpcomingDocuments } from '@/db/documents';
import { listNotes } from '@/db/notes';
import { periodStats } from '@/db/stats';
import { loadMetricSummaries } from '@/db/metrics';
import { loadWeek } from './week';
import { ISODate, addDays } from '@/lib/dates';
import { isScheduledOn, parseSchedule } from '@/lib/habitSchedule';

export async function loadToday(today: ISODate, weekStartsOn: number, withExtras: boolean) {
  const [tasks, events, habits, goals, docs, metrics, weekItems] = await Promise.all([
    listTasksForDay(today),
    listOccurrencesOn(today),
    listHabitsWithStats(weekStartsOn, today),
    listGoals('active'),
    listUpcomingDocuments(30),
    loadMetricSummaries(today, weekStartsOn),
    loadWeek(today, weekStartsOn),
  ]);
  const todaysHabits = habits.filter((h) => {
    const s = parseSchedule(h.habit.schedule);
    // Weekly-target habits can be done on any day, so they always appear.
    if (s.type === 'weekly') return true;
    return isScheduledOn(s, h.habit.start_date, today) || h.todayStatus !== null;
  });

  const openTasks = tasks.filter((t) => t.completed_at == null);
  const doneTasks = tasks.filter((t) => t.completed_at != null);
  const habitsDone = todaysHabits.filter((h) => h.todayStatus === 'done').length;
  const habitsCounted = todaysHabits.filter((h) => h.todayStatus !== 'skipped').length;
  const total = tasks.length + habitsCounted;
  const progress = total ? (doneTasks.length + habitsDone) / total : 0;

  let week = null;
  let pinned = null;
  if (withExtras) {
    [week, pinned] = await Promise.all([periodStats(addDays(today, -6), today, today, weekStartsOn), listNotes('pinned')]);
  }

  return {
    tasks,
    openTasks,
    doneTasks,
    events,
    habits: todaysHabits,
    allHabits: habits,
    habitsDone,
    goals,
    docs,
    metrics,
    weekItems,
    progress,
    total,
    completed: doneTasks.length + habitsDone,
    week,
    pinned,
  };
}

export type TodayData = Awaited<ReturnType<typeof loadToday>>;
