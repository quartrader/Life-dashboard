import { listOpenTasks } from '@/db/tasks';
import { listOccurrences } from '@/db/events';
import { listHabits } from '@/db/habits';
import { listGoals } from '@/db/goals';
import { listNotes } from '@/db/notes';
import { listCategories } from '@/db/categories';
import { ISODate, addDays } from '@/lib/dates';

/** Everything filed under one life area, with events for the next 30 days. */
export async function loadArea(id: number, today: ISODate) {
  const [cats, tasks, events, habits, goals, notes] = await Promise.all([
    listCategories(),
    listOpenTasks('all', { categoryId: id }),
    listOccurrences(today, addDays(today, 30)),
    listHabits(),
    listGoals('active'),
    listNotes('all', { categoryId: id }),
  ]);
  // Repeating events show their next date only.
  const seen = new Set<number>();
  const next = events
    .filter((o) => o.event.category_id === id)
    .sort((a, b) => a.start - b.start)
    .filter((o) => !seen.has(o.event.id) && !!seen.add(o.event.id));
  return {
    category: cats.find((c) => c.id === id) ?? null,
    tasks,
    events: next,
    habits: habits.filter((h) => h.category_id === id),
    goals: goals.filter((g) => g.category_id === id),
    notes,
  };
}
