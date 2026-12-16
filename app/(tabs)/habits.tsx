import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { useToday } from '@/hooks/useToday';
import { listHabits, listHabitsWithStats, moveHabit, setHabitArchived, setLog, HabitWithStats } from '@/db/habits';
import { Badge, Card, EmptyState, Fab, IconButton, Row, Screen, SectionHeader, T, Tip, haptic, space } from '@/components/ui';
import { FREE_LIMITS } from '@/lib/pro';
import { WEEKDAYS_MIN, addDays, parseISODate } from '@/lib/dates';
import { describeSchedule, isScheduledOn, parseSchedule, weekProgress } from '@/lib/habitSchedule';

export default function HabitsScreen() {
  const { settings, isPro, colors: c } = useApp();
  const today = useToday();
  const [reorder, setReorder] = useState(false);
  const { data } = useQuery(() => listHabitsWithStats(settings.weekStartsOn, today), [today, settings.weekStartsOn], ['habits']);
  const { data: all } = useQuery(() => listHabits(true), [], ['habits']);
  const archived = (all ?? []).filter((h) => h.archived);
  const count = data?.length ?? 0;
  const atLimit = !isPro && count >= FREE_LIMITS.habits;

  const add = () => {
    if (atLimit) {
      Alert.alert('Habit limit reached', `The free plan includes ${FREE_LIMITS.habits} active habits. Upgrade to Pro for unlimited habits, or archive one you no longer track.`, [
        { text: 'Not now', style: 'cancel' },
        { text: 'See Pro', onPress: () => router.push('/pro') },
      ]);
      return;
    }
    router.push('/habit/edit/new');
  };

  const doneToday = (data ?? []).filter((h) => h.todayStatus === 'done').length;

  return (
    <View style={{ flex: 1 }}>
      <Screen
        title="Habits"
        large
        subtitle={count ? `${doneToday} of ${count} done today${!isPro ? ` · ${count}/${FREE_LIMITS.habits} on free plan` : ''}` : undefined}
        right={count > 1 ? <IconButton icon={reorder ? 'checkmark' : 'swap-vertical'} label={reorder ? 'Done reordering' : 'Reorder habits'} onPress={() => setReorder(!reorder)} /> : null}
      >
        {count ? <Tip id="habit-week" title="Check in from the week row" body="Tap a day to mark it done, tap again to mark it skipped (skips don't break your streak), and once more to clear it." /> : null}
        {data && count === 0 ? (
          <EmptyState icon="leaf-outline" title="Start a habit" body="Small daily actions add up. Choose a schedule (daily, specific days, every few days or a weekly target) and track your streak." action="New habit" onAction={add} />
        ) : null}
        <View style={{ gap: space.sm }}>
          {(data ?? []).map((h, i) => (
            <HabitCard key={h.habit.id} item={h} today={today} reorder={reorder} first={i === 0} last={i === count - 1} />
          ))}
        </View>
        {archived.length ? (
          <>
            <SectionHeader title={`Archived · ${archived.length}`} />
            <Card padding={space.md}>
              {archived.map((h) => (
                <Row key={h.id} style={{ paddingVertical: 8, justifyContent: 'space-between' }}>
                  <Pressable onPress={() => router.push(`/habit/${h.id}`)} style={{ flex: 1 }}>
                    <T muted>{h.name}</T>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      if (atLimit) return router.push('/pro');
                      setHabitArchived(h.id, false);
                    }}
                    hitSlop={8}
                  >
                    <T variant="label" color={c.primary}>
                      Restore
                    </T>
                  </Pressable>
                </Row>
              ))}
            </Card>
          </>
        ) : null}
      </Screen>
      <Fab onPress={add} label="New habit" />
    </View>
  );
}

function HabitCard({ item, today, reorder, first, last }: { item: HabitWithStats; today: string; reorder: boolean; first: boolean; last: boolean }) {
  const { colors: c, settings } = useApp();
  const { habit, stats } = item;
  const sched = parseSchedule(habit.schedule);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const statusOf = (d: string) => item.statusByDate[d] ?? null;
  const wp = sched.type === 'weekly' ? weekProgress(sched.times, item.doneDates, today, settings.weekStartsOn) : null;

  const cycle = (d: string) => {
    const s = statusOf(d);
    const next = s === null ? 'done' : s === 'done' ? 'skipped' : null;
    haptic(next === 'done' ? 'success' : 'light');
    setLog(habit.id, d, next);
  };

  return (
    <Card onPress={reorder ? undefined : () => router.push(`/habit/${habit.id}`)} padding={space.md}>
      <Row gap={space.md}>
        <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: habit.color + '22', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={habit.icon as any} size={20} color={habit.color} />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="label" numberOfLines={1}>
            {habit.name}
          </T>
          <T variant="caption" muted>
            {wp ? `${wp.count}/${wp.target} this week` : describeSchedule(sched)}
          </T>
        </View>
        {reorder ? (
          <Row gap={0}>
            <IconButton icon="arrow-up" label="Move up" onPress={() => moveHabit(habit.id, -1)} color={first ? c.border : c.text} />
            <IconButton icon="arrow-down" label="Move down" onPress={() => moveHabit(habit.id, 1)} color={last ? c.border : c.text} />
          </Row>
        ) : (
          <View style={{ alignItems: 'flex-end' }}>
            <Row gap={4}>
              <Ionicons name="flame" size={15} color={stats.currentStreak ? '#D9822B' : c.textFaint} />
              <T variant="heading">{stats.currentStreak}</T>
            </Row>
            <T variant="caption" faint>
              best {stats.bestStreak}
            </T>
          </View>
        )}
      </Row>
      {!reorder ? (
        <Row style={{ marginTop: space.md, justifyContent: 'space-between' }}>
          {days.map((d) => {
            const s = statusOf(d);
            const scheduled = isScheduledOn(sched, habit.start_date, d);
            const isToday = d === today;
            return (
              <Pressable key={d} onPress={() => d >= habit.start_date && cycle(d)} hitSlop={4} accessibilityLabel={`${d}: ${s ?? (scheduled ? 'not done' : 'not scheduled')}`} style={{ alignItems: 'center', gap: 4 }}>
                <T variant="caption" color={isToday ? c.text : c.textFaint} style={isToday ? { fontWeight: '700' } : undefined}>
                  {WEEKDAYS_MIN[parseISODate(d).getDay()]}
                </T>
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: s === 'done' ? habit.color : 'transparent',
                    borderWidth: s === 'done' ? 0 : 1.5,
                    borderColor: s === 'skipped' ? c.textFaint : scheduled && d >= habit.start_date ? habit.color + '88' : c.border,
                    borderStyle: s === 'skipped' ? 'dashed' : 'solid',
                  }}
                >
                  {s === 'done' ? <Ionicons name="checkmark" size={17} color="#fff" /> : s === 'skipped' ? <Ionicons name="remove" size={15} color={c.textFaint} /> : null}
                </View>
              </Pressable>
            );
          })}
        </Row>
      ) : null}
      {!reorder && stats.missed > 0 && sched.type !== 'weekly' && stats.missedDates.some((d) => d >= addDays(today, -6)) ? (
        <View style={{ marginTop: space.sm }}>
          <Badge label={`${stats.missedDates.filter((d) => d >= addDays(today, -6)).length} missed this week`} color={c.danger} bg={c.dangerSoft} />
        </View>
      ) : null}
    </Card>
  );
}
