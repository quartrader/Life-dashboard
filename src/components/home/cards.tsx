/** The home screen cards: stat tiles, Today timeline, This week, Habit tracker, Top 3 goals, banner. */
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Path } from 'react-native-svg';
import { useApp } from '@/theme/AppProvider';
import { setTaskCompleted } from '@/db/tasks';
import { HabitWithStats, setLog } from '@/db/habits';
import { METRIC_IDS, MetricId, metricCaption, metricParts } from '@/db/metrics';
import { trimWeek, WeekItem } from '@/features/week';
import type { TodayData } from '@/features/today';
import type { Category } from '@/db/types';
import { haptic } from '@/components/ui';
import { ISODate, WEEKDAYS_MIN, WEEKDAYS_SHORT, addDays, combineDateTime, formatShortDate, formatTime, monthName, parseISODate, startOfWeek, timeOf, weekday } from '@/lib/dates';
import { isScheduledOn, parseSchedule } from '@/lib/habitSchedule';
import { EmptyLine, GAP, HomeCard, MetricIcon, Txt, outlineIcon, useAccents } from './kit';

type Cats = Map<number, Category>;

export const METRIC_LABELS: Record<MetricId, string> = { steps: 'Steps', screen: 'Screen time', weight: 'Weight', calories: 'Calories' };
export const METRIC_ACCENT = { steps: 'blue', screen: 'purple', weight: 'amber', calories: 'teal' } as const;

// ---------- Stat tiles ----------

export function StatTiles({ data, wide }: { data: TodayData; wide: boolean }) {
  const { settings, colors: c } = useApp();
  const a = useAccents();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
      {METRIC_IDS.map((id) => {
        const s = data.metrics[id];
        const caption = metricCaption(id, s, settings.weightUnit, settings.calorieTarget);
        return (
          <Pressable
            key={id}
            onPress={() => router.push(`/metric/${id}`)}
            accessibilityRole="button"
            style={({ pressed }) => ({
              flexGrow: 1,
              flexBasis: wide ? '22%' : '45%',
              padding: 11,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: c.border,
              backgroundColor: c.surface,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <MetricIcon id={id} color={a[METRIC_ACCENT[id]]} />
            <Txt size={12.5} color={c.textMuted} style={{ marginTop: 8 }}>
              {METRIC_LABELS[id]}
            </Txt>
            <Txt size={25} fit style={{ marginTop: 1, letterSpacing: -0.5 }}>
              {s.value === null
                ? '–'
                : metricParts(id, s.value, settings.weightUnit).map(([n, u], i) => (
                    <React.Fragment key={u}>
                      {i ? ' ' : ''}
                      {n}
                      <Txt size={15}>{u}</Txt>
                    </React.Fragment>
                  ))}
            </Txt>
            <Txt size={10.5} fit color={a[METRIC_ACCENT[id]]} style={{ marginTop: 3 }}>
              {caption}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- Today ----------

interface Slot {
  key: string;
  at: number | null; // null = all day
  title: string;
  sub: string | null;
  color: string;
  done: boolean;
  href: string;
}

/** "7:00" like a wall planner; the 24-hour setting still applies. */
const clock = (ms: number, h24: boolean) => formatTime(timeOf(ms), h24).replace(/ [AP]M$/, '');

export function TodayCard({ data, cats, today }: { data: TodayData; cats: Cats; today: ISODate }) {
  const { settings, colors: c } = useApp();
  const a = useAccents();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const cycle = [a.blue, a.purple, a.teal, a.amber, a.green];
  const dayStart = parseISODate(today).getTime();
  const slots: Slot[] = [
    ...data.events.map((o) => ({
      key: `e${o.event.id}-${o.date}`,
      at: o.event.all_day || o.start < dayStart ? null : o.start,
      title: o.event.title,
      sub: o.event.location || o.event.notes?.split('\n')[0] || null,
      color: cats.get(o.event.category_id ?? -1)?.color ?? '',
      done: false,
      href: `/event/${o.event.id}?date=${o.date}`,
    })),
    ...data.tasks
      .filter((t) => t.due_time && t.due_date === today)
      .map((t) => ({
        key: `t${t.id}`,
        at: combineDateTime(today, t.due_time),
        title: t.title,
        sub: t.notes?.split('\n')[0] || null,
        color: cats.get(t.category_id ?? -1)?.color ?? '',
        done: t.completed_at != null,
        href: `/task/${t.id}`,
      })),
  ].sort((x, y) => (x.at ?? 0) - (y.at ?? 0));
  const nowIdx = slots.filter((s) => s.at === null || s.at <= now).length;
  const d = parseISODate(today);

  const nowLine = (
    <View key="now" style={{ flexDirection: 'row', alignItems: 'center', height: 22 }}>
      <TimeCol label={clock(now, settings.use24h)} dot />
      <View style={{ flex: 1, height: 1, backgroundColor: c.text, marginLeft: -6 }} />
      <Txt size={11} style={{ marginLeft: 6 }}>
        now
      </Txt>
    </View>
  );

  return (
    <HomeCard
      title="Today"
      onTitlePress={() => router.push('/calendar')}
      right={
        <Txt size={12.5} color={c.textMuted}>
          {`${WEEKDAYS_SHORT[d.getDay()]}, ${monthName(d.getMonth(), true)} ${d.getDate()}`}
        </Txt>
      }
    >
      {slots.length ? (
        <View style={{ gap: 7 }}>
          <View style={{ position: 'absolute', left: 47.5, top: 14, bottom: 14, width: 1, backgroundColor: c.textFaint }} />
          {slots.flatMap((s, i) => {
            const color = s.color || cycle[i % cycle.length];
            const row = (
              <View key={s.key} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                <View style={{ height: 32, justifyContent: 'center' }}>
                  <TimeCol label={s.at === null ? 'All day' : clock(s.at, settings.use24h)} dot />
                </View>
                <Pressable
                  onPress={() => router.push(s.href as any)}
                  accessibilityRole="button"
                  accessibilityLabel={`${s.title}, ${s.at === null ? 'all day' : formatTime(timeOf(s.at), settings.use24h)}`}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: 32,
                    justifyContent: 'center',
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: color + 'AA',
                    backgroundColor: color + '66',
                    opacity: pressed || s.done ? 0.55 : 1,
                  })}
                >
                  <Txt lines={2} style={s.done ? { textDecorationLine: 'line-through' } : undefined}>
                    {s.title}
                  </Txt>
                  {s.sub ? (
                    <View style={{ alignSelf: 'flex-start', maxWidth: '100%', marginTop: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: color + '40' }}>
                      <Txt size={11} lines={1}>
                        {s.sub}
                      </Txt>
                    </View>
                  ) : null}
                </Pressable>
              </View>
            );
            return i === nowIdx ? [nowLine, row] : [row];
          })}
          {nowIdx === slots.length ? nowLine : null}
        </View>
      ) : (
        <EmptyLine text="Nothing planned today. Tap to add an event." onPress={() => router.push('/event/new')} />
      )}
    </HomeCard>
  );
}

function TimeCol({ label, dot }: { label: string; dot?: boolean }) {
  const c = useApp().colors;
  return (
    <View style={{ width: 58, flexDirection: 'row', alignItems: 'center' }}>
      <Txt size={11.5} lines={1} color={c.textMuted} style={{ width: 42, textAlign: 'right', paddingRight: 4 }}>
        {label}
      </Txt>
      {dot ? <View style={{ width: 7, height: 7, borderRadius: 4, marginLeft: 2.5, backgroundColor: c.text }} /> : null}
    </View>
  );
}

// ---------- This week ----------

export function WeekCard({ data, cats, today }: { data: TodayData; cats: Cats; today: ISODate }) {
  const { settings, colors: c } = useApp();
  const a = useAccents();
  const { shown, hidden } = trimWeek(data.weekItems, 8);
  const dayColor = [a.blue, a.teal, a.purple, a.blue, a.amber, a.green, a.purple]; // Sun..Sat
  const weekStart = startOfWeek(today, settings.weekStartsOn);

  const subtitle = (i: WeekItem): string | null => {
    if (i.kind === 'doc') return 'important date';
    if (i.kind === 'event') {
      const t = i.occ.event.all_day ? 'all day' : formatTime(timeOf(i.occ.start), settings.use24h);
      return i.occ.event.location ? `${i.occ.event.location} · ${t}` : t;
    }
    if (i.done) return 'done';
    const parts = [i.overdue ? `overdue, ${formatShortDate(i.date)}` : null, i.task.due_time ? formatTime(i.task.due_time, settings.use24h) : null];
    const s = parts.filter(Boolean).join(' · ');
    return s || i.task.notes?.split('\n')[0] || cats.get(i.task.category_id ?? -1)?.name || null;
  };

  return (
    <HomeCard title="This week" onTitlePress={() => router.push('/tasks')}>
      {shown.length ? (
        shown.map((i, idx) => {
          const tag = i.date < weekStart ? 'Late' : WEEKDAYS_SHORT[weekday(i.date)];
          const color = i.date < weekStart ? c.danger : dayColor[weekday(i.date)];
          const sub = subtitle(i);
          const open = () => router.push((i.kind === 'task' ? `/task/${i.task.id}` : i.kind === 'event' ? `/event/${i.occ.event.id}?date=${i.occ.date}` : `/documents/${i.id}`) as any);
          const done = i.kind === 'task' && i.done;
          return (
            <View key={i.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 7, borderTopWidth: idx ? 1 : 0, borderTopColor: c.surfaceAlt }}>
              {i.kind === 'task' ? (
                <Pressable
                  hitSlop={9}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: done }}
                  accessibilityLabel={i.title}
                  onPress={() => {
                    haptic(done ? 'light' : 'success');
                    setTaskCompleted(i.task.id, !done);
                  }}
                  style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.3, borderColor: done ? a.teal : c.textMuted, alignItems: 'center', justifyContent: 'center' }}
                >
                  {done ? <Ionicons name="checkmark" size={14} color={a.teal} /> : null}
                </Pressable>
              ) : (
                <View style={{ width: 22, alignItems: 'center' }}>
                  <Ionicons name={i.kind === 'event' ? 'calendar-outline' : outlineIcon(i.icon)} size={18} color={c.textMuted} />
                </View>
              )}
              <Pressable onPress={open} accessibilityRole="button" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Txt lines={1} color={done ? c.textMuted : c.text}>
                    {i.title}
                  </Txt>
                  {sub ? (
                    <Txt size={11} lines={1} color={i.kind === 'task' && i.overdue ? c.danger : c.textMuted}>
                      {sub}
                    </Txt>
                  ) : null}
                </View>
                <View style={{ minWidth: 40, alignItems: 'center', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: color + '99', backgroundColor: color + '1F' }}>
                  <Txt size={11.5}>{tag}</Txt>
                </View>
              </Pressable>
            </View>
          );
        })
      ) : (
        <EmptyLine text="A clear week. Tap to add a task." onPress={() => router.push(`/task/new?date=${today}`)} />
      )}
      {hidden ? (
        <Pressable onPress={() => router.push('/calendar')} hitSlop={8}>
          <Txt size={12} color={a.teal} style={{ paddingTop: 6 }}>
            +{hidden} more
          </Txt>
        </Pressable>
      ) : null}
    </HomeCard>
  );
}

// ---------- Habit tracker ----------

const COL = 20;

export function HabitCard({ data, today }: { data: TodayData; today: ISODate }) {
  const { settings, colors: c } = useApp();
  const from = startOfWeek(today, settings.weekStartsOn);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const shown = data.allHabits.slice(0, 7);
  const hidden = data.allHabits.length - shown.length;
  return (
    <HomeCard title="Habit tracker" onTitlePress={() => router.push('/habits')}>
      {shown.length ? (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 2 }}>
            {days.map((d) => (
              <Txt key={d} size={10.5} color={d === today ? c.text : c.textMuted} weight={d === today ? '700' : '400'} style={{ width: COL, textAlign: 'center' }}>
                {WEEKDAYS_MIN[weekday(d)]}
              </Txt>
            ))}
          </View>
          {shown.map((h) => (
            <HabitRow key={h.habit.id} item={h} days={days} today={today} />
          ))}
          {hidden > 0 ? (
            <Pressable onPress={() => router.push('/habits')} hitSlop={8}>
              <Txt size={12} color={c.primary} style={{ paddingTop: 6 }}>
                +{hidden} more
              </Txt>
            </Pressable>
          ) : null}
        </>
      ) : (
        <EmptyLine text="Tap to create your first habit." onPress={() => router.push('/habit/edit/new')} />
      )}
    </HomeCard>
  );
}

function HabitRow({ item, days, today }: { item: HabitWithStats; days: ISODate[]; today: ISODate }) {
  const c = useApp().colors;
  const { habit, statusByDate } = item;
  const sched = parseSchedule(habit.schedule);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 32 }}>
      <Pressable onPress={() => router.push(`/habit/${habit.id}`)} accessibilityRole="button" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <Ionicons name={outlineIcon(habit.icon)} size={17} color={habit.color} />
        <Txt size={12} lines={2} color={c.textMuted} style={{ flex: 1, paddingRight: 4 }}>
          {habit.name}
        </Txt>
      </Pressable>
      {days.map((d) => {
        const status = statusByDate[d];
        const done = status === 'done';
        const editable = d <= today && d >= habit.start_date;
        // Days the habit isn't planned for show as a small mark instead of an empty circle.
        const planned = sched.type === 'weekly' || isScheduledOn(sched, habit.start_date, d);
        return (
          <Pressable
            key={d}
            disabled={!editable}
            onPress={() => {
              haptic(done ? 'light' : 'success');
              setLog(habit.id, d, done ? null : 'done');
            }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: done, disabled: !editable }}
            accessibilityLabel={`${habit.name}, ${WEEKDAYS_SHORT[weekday(d)]}${status === 'skipped' ? ', skipped' : ''}`}
            style={{ width: COL, height: 32, alignItems: 'center', justifyContent: 'center' }}
          >
            {status === 'skipped' ? (
              <View style={{ width: 9, height: 2, borderRadius: 1, backgroundColor: habit.color }} />
            ) : done || planned ? (
              <View style={{ width: 13, height: 13, borderRadius: 7, borderWidth: 1, borderColor: done ? habit.color : c.textFaint, backgroundColor: done ? habit.color : 'transparent' }} />
            ) : (
              <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: c.textFaint }} />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- Top 3 goals ----------

export function GoalsCard({ data }: { data: TodayData }) {
  const c = useApp().colors;
  const a = useAccents();
  const colors = [a.blue, a.teal, a.amber];
  return (
    <HomeCard title="Top 3 goals" onTitlePress={() => router.push('/goals')}>
      {data.goals.length ? (
        data.goals.slice(0, 3).map((g, i) => {
          const pct = Math.round(g.progress * 100);
          return (
            <Pressable
              key={g.id}
              onPress={() => router.push(`/goals/${g.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${g.title}, ${pct}%`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ width: 32, height: 32, borderRadius: 7, borderWidth: 1.3, borderColor: colors[i], backgroundColor: colors[i] + '1F', alignItems: 'center', justifyContent: 'center' }}>
                <Txt size={17} weight="500" color={colors[i]}>
                  {i + 1}
                </Txt>
              </View>
              <View style={{ flex: 1 }}>
                <Txt lines={1}>{g.title}</Txt>
                <View style={{ height: 6, borderRadius: 3, marginTop: 6, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
                  <View style={{ width: `${pct}%`, height: 6, borderRadius: 3, backgroundColor: colors[i] }} />
                </View>
              </View>
              <Txt size={12} color={c.textMuted} style={{ width: 36, textAlign: 'right' }}>
                {pct}%
              </Txt>
            </Pressable>
          );
        })
      ) : (
        <EmptyLine text="Tap to set your first goal." onPress={() => router.push('/goals/edit/new')} />
      )}
    </HomeCard>
  );
}

// ---------- Banner ----------

export function BannerCard({ wide }: { wide: boolean }) {
  const a = useAccents();
  const waves = [a.teal, a.blue, a.purple, a.teal, a.blue, a.purple, a.teal];
  return (
    <HomeCard style={{ paddingVertical: 24, overflow: 'hidden' }}>
      <Svg style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} width="100%" height="100%" viewBox="0 0 400 100" preserveAspectRatio="none">
        {waves.map((color, i) => (
          <Path
            key={i}
            d={`M0 ${58 + i * 5} C 60 ${52 + i * 3}, 110 ${98 - i * 2}, 190 ${84 + i} S 320 ${48 + i * 6}, 400 ${66 + i * 4}`}
            stroke={color}
            strokeOpacity={0.55 - i * 0.05}
            strokeWidth={0.9}
            fill="none"
          />
        ))}
        {[[22, 18], [44, 32], [70, 14], [352, 22], [378, 36]].map(([x, y]) => (
          <Circle key={x} cx={x} cy={y} r={0.9} fill={a.blue} opacity={0.6} />
        ))}
      </Svg>
      <Txt size={wide ? 20 : 15} fit style={{ textAlign: 'center', marginBottom: 14 }}>
        You're doing better than you think.
      </Txt>
    </HomeCard>
  );
}
