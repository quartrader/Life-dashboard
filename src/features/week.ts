/** "This week" list: tasks due, overdue tasks, events still to come and expiring records. */
import { listOpenTasks, listTasksInRange } from '@/db/tasks';
import { listOccurrences } from '@/db/events';
import { kindMeta, listDocuments } from '@/db/documents';
import type { EventOccurrence, Task } from '@/db/types';
import { ISODate, addDays, startOfWeek } from '@/lib/dates';

export type WeekItem =
  | { kind: 'task'; key: string; date: ISODate; title: string; done: boolean; overdue: boolean; task: Task }
  | { kind: 'event'; key: string; date: ISODate; title: string; occ: EventOccurrence }
  | { kind: 'doc'; key: string; date: ISODate; title: string; id: number; icon: string };

export async function loadWeek(today: ISODate, weekStartsOn: number): Promise<WeekItem[]> {
  const from = startOfWeek(today, weekStartsOn);
  const to = addDays(from, 6);
  const [tasks, overdue, events, docs] = await Promise.all([
    listTasksInRange(from, to),
    listOpenTasks('overdue'),
    // Today's events already sit in the Today timeline.
    today < to ? listOccurrences(addDays(today, 1), to) : Promise.resolve([]),
    listDocuments(),
  ]);
  const taskItem = (t: Task): WeekItem => ({
    kind: 'task',
    key: `t${t.id}`,
    date: t.due_date!,
    title: t.title,
    done: t.completed_at != null,
    overdue: t.completed_at == null && t.due_date! < today,
    task: t,
  });
  // A daily event would flood the list, so each event shows its next date only.
  const seen = new Set<number>();
  const items: WeekItem[] = [
    ...overdue.filter((t) => t.due_date! < from).map(taskItem),
    ...tasks.filter((t) => !t.projected).map(taskItem),
    ...[...events]
      .sort((a, b) => a.start - b.start)
      .filter((o) => {
        if (o.date <= today || seen.has(o.event.id)) return false;
        seen.add(o.event.id);
        return true;
      })
      .map((o): WeekItem => ({ kind: 'event', key: `e${o.event.id}`, date: o.date, title: o.event.title, occ: o })),
    ...docs
      .filter((d) => d.next >= today && d.next <= to)
      .map((d): WeekItem => ({ kind: 'doc', key: `d${d.id}`, date: d.next, title: d.title, id: d.id, icon: kindMeta(d.kind).icon })),
  ];
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

/** Keep the card short: open items win over finished ones, in date order. */
export function trimWeek(items: WeekItem[], max: number) {
  if (items.length <= max) return { shown: items, hidden: 0 };
  const isDone = (i: WeekItem) => i.kind === 'task' && i.done;
  const keep = new Set([...items.filter((i) => !isDone(i)), ...items.filter(isDone)].slice(0, max).map((i) => i.key));
  return { shown: items.filter((i) => keep.has(i.key)), hidden: items.length - max };
}
