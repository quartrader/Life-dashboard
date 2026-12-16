import { useMemo, useState } from 'react';
import { TextInput, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { useToday } from '@/hooks/useToday';
import { listOpenTasks, listTasksInRange, TaskFilter } from '@/db/tasks';
import { listCategories } from '@/db/categories';
import { Card, Chip, ChipRow, EmptyState, Fab, IconButton, Row, Screen, SectionHeader, Segmented, T, Tip, radius, space } from '@/components/ui';
import { TaskRow, useCategoryMap } from '@/components/items';
import { MonthGrid } from '@/components/MonthGrid';
import { addDays, addMonths, endOfMonth, formatLongDate, formatMonthYear, formatRelativeDate, startOfMonth, startOfWeek } from '@/lib/dates';
import type { Task } from '@/db/types';

const FILTERS: { value: TaskFilter; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'someday', label: 'Someday' },
  { value: 'all', label: 'All' },
];

export default function TasksScreen() {
  const { colors: c, settings } = useApp();
  const today = useToday();
  const cats = useCategoryMap();
  const { width } = useWindowDimensions();
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [filter, setFilter] = useState<TaskFilter>('today');
  const [category, setCategory] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState(startOfMonth(today));
  const [selected, setSelected] = useState(today);

  const { data: categories } = useQuery(listCategories, [], ['categories']);
  const { data: tasks } = useQuery(() => listOpenTasks(filter, { categoryId: category, search }), [filter, category, search, today], ['tasks']);
  const gridFrom = startOfWeek(startOfMonth(month), settings.weekStartsOn);
  const gridTo = addDays(startOfWeek(endOfMonth(month), settings.weekStartsOn), 6);
  const { data: rangeTasks } = useQuery(() => (view === 'calendar' ? listTasksInRange(gridFrom, gridTo) : Promise.resolve([])), [view, gridFrom, gridTo], ['tasks']);

  const groups = useMemo(() => groupTasks(tasks ?? [], today, filter), [tasks, today, filter]);
  const markers = useMemo(() => {
    const m: Record<string, string[]> = {};
    for (const t of rangeTasks ?? []) {
      if (!t.due_date) continue;
      (m[t.due_date] ??= []).push(t.completed_at ? c.textFaint : t.category_id ? cats.get(t.category_id)?.color ?? c.primary : c.primary);
    }
    return m;
  }, [rangeTasks, cats, c]);
  const dayTasks = (rangeTasks ?? []).filter((t) => t.due_date === selected);

  return (
    <View style={{ flex: 1 }}>
      <Screen
        title="Tasks"
        large
        right={
          <>
            <IconButton icon={view === 'list' ? 'calendar-outline' : 'list-outline'} label={view === 'list' ? 'Calendar view' : 'List view'} onPress={() => setView(view === 'list' ? 'calendar' : 'list')} />
            <IconButton icon="time-outline" label="Completed history" onPress={() => router.push('/history')} />
          </>
        }
      >
        {view === 'list' ? (
          <>
            <Segmented options={FILTERS} value={filter} onChange={setFilter} />
            <Row style={{ marginTop: space.md, backgroundColor: c.surface, borderRadius: radius.pill, paddingHorizontal: 14, borderWidth: 1, borderColor: c.border }}>
              <Ionicons name="search" size={17} color={c.textFaint} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search tasks"
                placeholderTextColor={c.textFaint}
                style={{ flex: 1, paddingVertical: 10, fontSize: 15, color: c.text }}
              />
              {search ? <IconButton icon="close-circle" size={18} label="Clear search" color={c.textFaint} onPress={() => setSearch('')} /> : null}
            </Row>
            <View style={{ marginTop: space.md }}>
              <ChipRow>
                <Chip small label="All areas" selected={category == null} onPress={() => setCategory(null)} />
                {(categories ?? []).map((cat) => (
                  <Chip small key={cat.id} label={cat.name} color={cat.color} selected={category === cat.id} onPress={() => setCategory(category === cat.id ? null : cat.id)} />
                ))}
              </ChipRow>
            </View>
            <Tip id="tasks-gestures" title="Quick actions" body="Long-press a task to move it to today or tomorrow, or delete it. Completed recurring tasks automatically roll to their next date." style={{ marginTop: space.md }} />

            {tasks && tasks.length === 0 ? (
              <EmptyState
                icon={search ? 'search' : 'checkmark-done-circle-outline'}
                title={search ? 'No matching tasks' : filter === 'today' ? 'Nothing due today' : 'No tasks here'}
                body={search ? 'Try a different word.' : 'Add a task with a date, priority and life area. You can break big tasks into subtasks.'}
                action={search ? undefined : 'New task'}
                onAction={() => router.push('/task/new')}
              />
            ) : (
              groups.map((g) => (
                <View key={g.title}>
                  <SectionHeader title={`${g.title} · ${g.items.length}`} />
                  <Card padding={space.md}>
                    {g.items.map((t) => (
                      <TaskRow key={t.id} task={t} cats={cats} showDate={g.showDate} />
                    ))}
                  </Card>
                </View>
              ))
            )}
          </>
        ) : (
          <>
            <Card>
              <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
                <IconButton icon="chevron-back" label="Previous month" onPress={() => setMonth(addMonths(month, -1))} />
                <T variant="heading">{formatMonthYear(month)}</T>
                <IconButton icon="chevron-forward" label="Next month" onPress={() => setMonth(addMonths(month, 1))} />
              </Row>
              <MonthGrid month={month} selected={selected} today={today} markers={markers} onSelect={setSelected} weekStartsOn={settings.weekStartsOn} width={width - space.lg * 4} />
            </Card>
            <SectionHeader title={formatLongDate(selected)} action="Add" onAction={() => router.push(`/task/new?date=${selected}`)} />
            <Card padding={space.md}>
              {dayTasks.length ? dayTasks.map((t) => <TaskRow key={`${t.id}-${t.due_date}`} task={t} cats={cats} showDate={false} />) : <T muted>No tasks on this day.</T>}
            </Card>
          </>
        )}
      </Screen>
      <Fab onPress={() => router.push(view === 'calendar' ? `/task/new?date=${selected}` : '/task/new')} label="New task" />
    </View>
  );
}

function groupTasks(tasks: Task[], today: string, filter: TaskFilter) {
  if (filter === 'someday') return tasks.length ? [{ title: 'No date', items: tasks, showDate: false }] : [];
  const overdue: Task[] = [];
  const todayList: Task[] = [];
  const byDate = new Map<string, Task[]>();
  const noDate: Task[] = [];
  for (const t of tasks) {
    if (!t.due_date) noDate.push(t);
    else if (t.due_date < today) overdue.push(t);
    else if (t.due_date === today) todayList.push(t);
    else {
      if (!byDate.has(t.due_date)) byDate.set(t.due_date, []);
      byDate.get(t.due_date)!.push(t);
    }
  }
  const out: { title: string; items: Task[]; showDate: boolean }[] = [];
  if (overdue.length) out.push({ title: 'Overdue', items: overdue, showDate: true });
  if (todayList.length) out.push({ title: 'Today', items: todayList, showDate: false });
  for (const [d, items] of byDate) out.push({ title: formatRelativeDate(d, today), items, showDate: false });
  if (noDate.length) out.push({ title: 'No date', items: noDate, showDate: false });
  return out;
}
