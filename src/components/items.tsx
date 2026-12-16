/** Reusable rows/cards for tasks, events and habits. */
import { Alert, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useApp, useColors } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { listCategories } from '@/db/categories';
import type { Category, EventOccurrence, Task } from '@/db/types';
import { setTaskCompleted, rescheduleTask, deleteTask } from '@/db/tasks';
import { setLog, HabitWithStats } from '@/db/habits';
import { formatRelativeDate, formatTime, timeOf, todayISO, addDays } from '@/lib/dates';
import { parseSchedule, describeSchedule, weekProgress } from '@/lib/habitSchedule';
import { Check, Row, T, Dot, haptic, radius, space } from './ui';
import { PRIORITIES } from './pickers';

export function useCategoryMap() {
  const { data } = useQuery(listCategories, [], ['categories']);
  const map = new Map<number, Category>();
  (data ?? []).forEach((c) => map.set(c.id, c));
  return map;
}

export function TaskRow({ task, cats, showDate = true, compact }: { task: Task & { projected?: boolean }; cats: Map<number, Category>; showDate?: boolean; compact?: boolean }) {
  const c = useColors();
  const { settings } = useApp();
  const done = task.completed_at != null;
  const cat = task.category_id ? cats.get(task.category_id) : undefined;
  const today = todayISO();
  const overdue = !done && task.due_date != null && task.due_date < today;
  const prio = PRIORITIES[task.priority];
  const meta: string[] = [];
  if (showDate && task.due_date) meta.push(formatRelativeDate(task.due_date));
  if (task.due_time) meta.push(formatTime(task.due_time, settings.use24h));

  const longPress = () => {
    if (done || task.projected) return;
    haptic();
    Alert.alert(task.title, undefined, [
      { text: 'Move to today', onPress: () => rescheduleTask(task.id, today) },
      { text: 'Move to tomorrow', onPress: () => rescheduleTask(task.id, addDays(today, 1)) },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteTask(task.id),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  return (
    <Pressable
      onPress={() => router.push(`/task/${task.id}`)}
      onLongPress={longPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : task.projected ? 0.55 : 1 })}
    >
      <Row style={{ paddingVertical: compact ? 8 : 11 }} gap={space.md}>
        {task.projected ? (
          <Ionicons name="repeat" size={22} color={c.textFaint} />
        ) : (
          <Check checked={done} onPress={() => setTaskCompleted(task.id, !done)} color={cat?.color} label={`Complete ${task.title}`} />
        )}
        <View style={{ flex: 1 }}>
          <T variant="label" numberOfLines={2} color={done ? c.textFaint : c.text} style={done ? { textDecorationLine: 'line-through' } : undefined}>
            {task.title}
          </T>
          {meta.length || cat || task.recurrence || task.subtask_total ? (
            <Row gap={8} style={{ marginTop: 3, flexWrap: 'wrap' }}>
              {meta.length ? (
                <T variant="caption" color={overdue ? c.danger : c.textMuted}>
                  {meta.join(' · ')}
                </T>
              ) : null}
              {cat ? (
                <Row gap={4}>
                  <Dot color={cat.color} size={7} />
                  <T variant="caption" muted>
                    {cat.name}
                  </T>
                </Row>
              ) : null}
              {task.recurrence ? <Ionicons name="repeat" size={13} color={c.textMuted} /> : null}
              {task.subtask_total ? (
                <Row gap={3}>
                  <Ionicons name="list" size={13} color={c.textMuted} />
                  <T variant="caption" muted>
                    {task.subtask_done}/{task.subtask_total}
                  </T>
                </Row>
              ) : null}
              {task.reminder_offset != null && !done ? <Ionicons name="notifications-outline" size={13} color={c.textMuted} /> : null}
            </Row>
          ) : null}
        </View>
        {task.priority > 0 && !done ? <Ionicons name="flag" size={15} color={prio.color(c)} /> : null}
      </Row>
    </Pressable>
  );
}

export function EventRow({ occ, cats, showDate }: { occ: EventOccurrence; cats: Map<number, Category>; showDate?: boolean }) {
  const c = useColors();
  const { settings } = useApp();
  const cat = occ.event.category_id ? cats.get(occ.event.category_id) : undefined;
  const color = cat?.color ?? c.primary;
  const time = occ.event.all_day ? 'All day' : `${formatTime(timeOf(occ.start), settings.use24h)} – ${formatTime(timeOf(occ.end), settings.use24h)}`;
  return (
    <Pressable onPress={() => router.push(`/event/${occ.event.id}?date=${occ.date}`)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      <Row style={{ paddingVertical: 9 }} gap={space.md}>
        <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: color }} />
        <View style={{ flex: 1 }}>
          <T variant="label" numberOfLines={1}>
            {occ.event.title}
          </T>
          <T variant="caption" muted numberOfLines={1}>
            {showDate ? `${formatRelativeDate(occ.date)} · ` : ''}
            {time}
            {occ.event.location ? ` · ${occ.event.location}` : ''}
          </T>
        </View>
        {occ.event.recurrence ? <Ionicons name="repeat" size={14} color={c.textFaint} /> : null}
      </Row>
    </Pressable>
  );
}

/** Small habit card for the dashboard grid / habit list. Tap toggles today; long-press opens. */
export function HabitTile({ item, width, today }: { item: HabitWithStats; width: number; today: string }) {
  const c = useColors();
  const { settings } = useApp();
  const { habit, stats, todayStatus } = item;
  const sched = parseSchedule(habit.schedule);
  const done = todayStatus === 'done';
  const wp = sched.type === 'weekly' ? weekProgress(sched.times, item.doneDates, today, settings.weekStartsOn) : null;
  return (
    <Pressable
      onPress={() => {
        haptic(done ? 'light' : 'success');
        setLog(habit.id, today, done ? null : 'done');
      }}
      onLongPress={() => router.push(`/habit/${habit.id}`)}
      accessibilityLabel={`${habit.name}, ${done ? 'done today' : 'not done today'}. Long press for details.`}
      style={({ pressed }) => ({
        width,
        padding: 14,
        borderRadius: radius.lg,
        backgroundColor: done ? habit.color : c.surface,
        borderWidth: 1,
        borderColor: done ? habit.color : c.border,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? 'rgba(255,255,255,0.22)' : habit.color + '22' }}>
          <Ionicons name={habit.icon as any} size={18} color={done ? '#fff' : habit.color} />
        </View>
        <Ionicons name={done ? 'checkmark-circle' : todayStatus === 'skipped' ? 'remove-circle-outline' : 'ellipse-outline'} size={22} color={done ? '#fff' : c.textFaint} />
      </Row>
      <T variant="label" numberOfLines={1} color={done ? '#fff' : c.text} style={{ marginTop: 10 }}>
        {habit.name}
      </T>
      <T variant="caption" color={done ? 'rgba(255,255,255,0.85)' : c.textMuted} numberOfLines={1}>
        {wp ? `${wp.count}/${wp.target} this week` : describeSchedule(sched)}
        {stats.currentStreak > 0 ? ` · ${stats.currentStreak}${stats.streakUnit === 'weeks' ? 'w' : 'd'} streak` : ''}
      </T>
    </Pressable>
  );
}
