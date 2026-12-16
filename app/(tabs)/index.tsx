import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { useToday } from '@/hooks/useToday';
import { loadToday, TodayData } from '@/features/today';
import { Card, EmptyState, Fab, IconButton, ProgressBar, Row, Screen, SectionHeader, T, Tip, space, Badge, Dot } from '@/components/ui';
import { ProgressRing, BarChart } from '@/components/charts';
import { EventRow, HabitTile, TaskRow, useCategoryMap } from '@/components/items';
import { formatLongDate, formatRelativeDate, formatShortDate, formatTime, greetingFor, timeOf, WEEKDAYS_MIN, parseISODate } from '@/lib/dates';
import { kindMeta } from '@/db/documents';
import { PRO_WIDGETS, WidgetId } from '@/db/settings';
import type { Category } from '@/db/types';

export default function TodayScreen() {
  const { settings, isPro } = useApp();
  const today = useToday();
  const cats = useCategoryMap();
  const { width } = useWindowDimensions();
  const { data, refresh, loading } = useQuery(
    () => loadToday(today, settings.weekStartsOn, isPro),
    [today, settings.weekStartsOn, isPro],
    ['tasks', 'events', 'habits', 'goals', 'documents', 'notes'],
  );
  const [refreshing, setRefreshing] = useState(false);

  const widgets = useMemo(
    () => settings.dashboard.filter((w) => w.visible && (isPro || !PRO_WIDGETS.includes(w.id))),
    [settings.dashboard, isPro],
  );

  const name = settings.userName.trim();
  const contentWidth = width - space.lg * 2;

  return (
    <View style={{ flex: 1 }}>
      <Screen
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await refresh();
              setRefreshing(false);
            }}
          />
        }
      >
        <Row style={{ justifyContent: 'space-between', marginTop: space.md }}>
          <View style={{ flex: 1 }}>
            <T variant="caption" muted>
              {formatLongDate(today)}
            </T>
            <T variant="display">
              {greetingFor()}
              {name ? `, ${name}` : ''}
            </T>
          </View>
          <IconButton icon="options-outline" label="Customize dashboard" onPress={() => router.push('/customize')} />
        </Row>

        <Tip id="today-intro" title="Your command center" body="Tap a habit card to check it off, long-press for details. Use the options button to show, hide or reorder sections." style={{ marginTop: space.md }} />

        {!data && loading ? null : data ? (
          widgets.map((w) => (
            <Widget key={w.id} id={w.id} data={data} cats={cats} width={contentWidth} today={today} />
          ))
        ) : null}

        {data && widgets.length === 0 ? (
          <EmptyState icon="grid-outline" title="Your dashboard is empty" body="All sections are hidden. Choose what to show on your Today screen." action="Customize" onAction={() => router.push('/customize')} />
        ) : null}
      </Screen>
      <Fab onPress={() => router.push('/quick-add')} label="Quick add" />
    </View>
  );
}

function Widget({ id, data, cats, width, today }: { id: WidgetId; data: TodayData; cats: Map<number, Category>; width: number; today: string }) {
  switch (id) {
    case 'progress':
      return <ProgressWidget data={data} />;
    case 'agenda':
      return <AgendaWidget data={data} cats={cats} />;
    case 'tasks':
      return <TasksWidget data={data} cats={cats} />;
    case 'habits':
      return <HabitsWidget data={data} width={width} today={today} />;
    case 'reminders':
      return <RemindersWidget data={data} />;
    case 'goals':
      return <GoalsWidget data={data} />;
    case 'summary':
      return <SummaryWidget data={data} />;
    case 'week':
      return <WeekWidget data={data} width={width} />;
    case 'notes':
      return <PinnedNotesWidget data={data} />;
    case 'focus':
      return <FocusWidget data={data} cats={cats} />;
    case 'streaks':
      return <StreaksWidget data={data} />;
  }
}

function ProgressWidget({ data }: { data: TodayData }) {
  const c = useApp().colors;
  const pct = Math.round(data.progress * 100);
  const msg =
    data.total === 0
      ? 'Nothing scheduled yet. Add a task or habit to start your day.'
      : pct === 100
        ? 'Everything done. Enjoy the rest of your day.'
        : pct >= 50
          ? 'More than halfway there. Keep the momentum.'
          : 'A calm start. One thing at a time.';
  return (
    <Card style={{ marginTop: space.lg }}>
      <Row gap={space.lg}>
        <ProgressRing value={data.progress} size={78} stroke={8}>
          <T variant="heading">{pct}%</T>
        </ProgressRing>
        <View style={{ flex: 1 }}>
          <T variant="heading">Daily progress</T>
          <T variant="caption" muted style={{ marginTop: 2 }}>
            {data.completed} of {data.total} done today
          </T>
          <T variant="caption" color={c.textMuted} style={{ marginTop: 6 }}>
            {msg}
          </T>
        </View>
      </Row>
      <Row style={{ marginTop: space.md, justifyContent: 'space-between' }}>
        <Stat label="Tasks" value={`${data.doneTasks.length}/${data.tasks.length}`} />
        <Stat label="Habits" value={`${data.habitsDone}/${data.habits.length}`} />
        <Stat label="Events" value={`${data.events.length}`} />
      </Row>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <T variant="heading">{value}</T>
      <T variant="caption" muted>
        {label}
      </T>
    </View>
  );
}

function AgendaWidget({ data, cats }: { data: TodayData; cats: Map<number, Category> }) {
  const { settings, colors: c } = useApp();
  type Item = { key: string; sort: number; node: React.ReactNode };
  const items: Item[] = [
    ...data.events.map((o) => ({ key: `e${o.event.id}-${o.date}`, sort: o.event.all_day ? -1 : o.start, node: <EventRow occ={o} cats={cats} /> })),
    ...data.openTasks
      .filter((t) => t.due_time)
      .map((t) => ({
        key: `t${t.id}`,
        sort: new Date().setHours(...(t.due_time!.split(':').map(Number) as [number, number]), 0, 0),
        node: (
          <Pressable onPress={() => router.push(`/task/${t.id}`)}>
            <Row style={{ paddingVertical: 9 }} gap={space.md}>
              <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: c.textFaint }} />
              <View style={{ flex: 1 }}>
                <T variant="label" numberOfLines={1}>
                  {t.title}
                </T>
                <T variant="caption" muted>
                  Task · {formatTime(t.due_time, settings.use24h)}
                </T>
              </View>
              <Ionicons name="checkbox-outline" size={15} color={c.textFaint} />
            </Row>
          </Pressable>
        ),
      })),
  ].sort((a, b) => a.sort - b.sort);
  const nowMs = Date.now();
  const next = data.events.find((o) => !o.event.all_day && o.start > nowMs);

  return (
    <>
      <SectionHeader title="Agenda" action="Calendar" onAction={() => router.push('/calendar')} />
      <Card padding={items.length ? space.md : space.lg}>
        {items.length ? (
          <>
            {next ? (
              <Badge label={`Next: ${next.event.title} at ${formatTime(timeOf(next.start), settings.use24h)}`} bg={c.primarySoft} color={c.primary} />
            ) : null}
            {items.map((i) => (
              <React.Fragment key={i.key}>{i.node}</React.Fragment>
            ))}
          </>
        ) : (
          <Pressable onPress={() => router.push('/event/new')}>
            <Row>
              <Ionicons name="calendar-clear-outline" size={20} color={c.textFaint} />
              <T muted style={{ flex: 1 }}>
                No events today. Tap to add one.
              </T>
            </Row>
          </Pressable>
        )}
      </Card>
    </>
  );
}

function TasksWidget({ data, cats }: { data: TodayData; cats: Map<number, Category> }) {
  const c = useApp().colors;
  const list = [...data.openTasks.slice(0, 6), ...data.doneTasks.slice(0, 3)];
  return (
    <>
      <SectionHeader title={`Tasks due today · ${data.openTasks.length}`} action="All tasks" onAction={() => router.push('/tasks')} />
      <Card padding={space.md}>
        {list.length ? (
          <>
            {list.map((t) => (
              <TaskRow key={t.id} task={t} cats={cats} compact />
            ))}
            {data.openTasks.length > 6 ? (
              <Pressable onPress={() => router.push('/tasks')}>
                <T variant="caption" color={c.primary} style={{ paddingTop: 6 }}>
                  +{data.openTasks.length - 6} more
                </T>
              </Pressable>
            ) : null}
          </>
        ) : (
          <Pressable onPress={() => router.push('/task/new')}>
            <Row>
              <Ionicons name="checkmark-done-outline" size={20} color={c.textFaint} />
              <T muted style={{ flex: 1 }}>
                No tasks due today. Tap to add one.
              </T>
            </Row>
          </Pressable>
        )}
      </Card>
    </>
  );
}

function HabitsWidget({ data, width, today }: { data: TodayData; width: number; today: string }) {
  const c = useApp().colors;
  const tileW = (width - space.sm) / 2;
  return (
    <>
      <SectionHeader title={`Habits · ${data.habitsDone}/${data.habits.length}`} action="All habits" onAction={() => router.push('/habits')} />
      {data.habits.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {data.habits.map((h) => (
            <HabitTile key={h.habit.id} item={h} width={tileW} today={today} />
          ))}
        </View>
      ) : (
        <Card onPress={() => router.push('/habit/edit/new')}>
          <Row>
            <Ionicons name="leaf-outline" size={20} color={c.textFaint} />
            <T muted style={{ flex: 1 }}>
              {data.allHabits.length ? 'No habits scheduled today.' : 'Build a routine. Tap to create your first habit.'}
            </T>
          </Row>
        </Card>
      )}
    </>
  );
}

function RemindersWidget({ data }: { data: TodayData }) {
  const c = useApp().colors;
  if (!data.docs.length) return null;
  return (
    <>
      <SectionHeader title="Important reminders" action="Documents" onAction={() => router.push('/documents')} />
      <Card padding={space.md}>
        {data.docs.slice(0, 4).map((d) => {
          const meta = kindMeta(d.kind);
          const color = d.status === 'expired' ? c.danger : d.daysLeft <= 7 ? c.warning : c.primary;
          return (
            <Pressable key={d.id} onPress={() => router.push(`/documents/${d.id}`)}>
              <Row style={{ paddingVertical: 8 }} gap={space.md}>
                <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: color + '22', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={meta.icon as any} size={17} color={color} />
                </View>
                <View style={{ flex: 1 }}>
                  <T variant="label" numberOfLines={1}>
                    {d.title}
                  </T>
                  <T variant="caption" muted>
                    {meta.dateLabel} {formatShortDate(d.next)}
                  </T>
                </View>
                <Badge
                  label={d.daysLeft < 0 ? `${-d.daysLeft}d ago` : d.daysLeft === 0 ? 'Today' : `${d.daysLeft}d`}
                  color={color}
                  bg={color + '1F'}
                />
              </Row>
            </Pressable>
          );
        })}
      </Card>
    </>
  );
}

function GoalsWidget({ data }: { data: TodayData }) {
  const c = useApp().colors;
  return (
    <>
      <SectionHeader title="Goals" action="All goals" onAction={() => router.push('/goals')} />
      {data.goals.length ? (
        <View style={{ gap: space.sm }}>
          {data.goals.slice(0, 3).map((g) => (
            <Card key={g.id} onPress={() => router.push(`/goals/${g.id}`)} padding={space.md}>
              <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <T variant="label" numberOfLines={1} style={{ flex: 1 }}>
                  {g.title}
                </T>
                <T variant="caption" muted>
                  {Math.round(g.progress * 100)}%
                </T>
              </Row>
              <ProgressBar value={g.progress} />
              {g.target_date ? (
                <T variant="caption" faint style={{ marginTop: 6 }}>
                  Target {formatRelativeDate(g.target_date)}
                </T>
              ) : null}
            </Card>
          ))}
        </View>
      ) : (
        <Card onPress={() => router.push('/goals/edit/new')}>
          <Row>
            <Ionicons name="flag-outline" size={20} color={c.textFaint} />
            <T muted style={{ flex: 1 }}>
              Set a goal and track it with milestones.
            </T>
          </Row>
        </Card>
      )}
    </>
  );
}

function SummaryWidget({ data }: { data: TodayData }) {
  const c = useApp().colors;
  const parts: string[] = [];
  const timed = data.events.filter((e) => !e.event.all_day).length;
  if (data.events.length) parts.push(`${data.events.length} event${data.events.length > 1 ? 's' : ''}${timed ? '' : ' (all day)'}`);
  if (data.openTasks.length) parts.push(`${data.openTasks.length} open task${data.openTasks.length > 1 ? 's' : ''}`);
  const habitsLeft = data.habits.filter((h) => h.todayStatus === null).length;
  if (habitsLeft) parts.push(`${habitsLeft} habit${habitsLeft > 1 ? 's' : ''} to check in`);
  const highPrio = data.openTasks.filter((t) => t.priority === 3).length;
  const best = [...data.allHabits].sort((a, b) => b.stats.currentStreak - a.stats.currentStreak)[0];
  return (
    <>
      <SectionHeader title="Daily summary" />
      <Card tint={c.primarySoft}>
        <T>{parts.length ? `Today you have ${parts.join(', ')}.` : 'Your day is clear. A good moment to plan ahead or rest.'}</T>
        {highPrio ? (
          <T variant="caption" muted style={{ marginTop: 6 }}>
            {highPrio} high-priority task{highPrio > 1 ? 's' : ''} need{highPrio > 1 ? '' : 's'} attention.
          </T>
        ) : null}
        {data.doneTasks.length ? (
          <T variant="caption" muted style={{ marginTop: 6 }}>
            Completed so far: {data.doneTasks.map((t) => t.title).slice(0, 3).join(', ')}
            {data.doneTasks.length > 3 ? ` and ${data.doneTasks.length - 3} more` : ''}.
          </T>
        ) : null}
        {best && best.stats.currentStreak >= 2 ? (
          <T variant="caption" muted style={{ marginTop: 6 }}>
            Longest active streak: {best.habit.name}, {best.stats.currentStreak} {best.stats.streakUnit}.
          </T>
        ) : null}
      </Card>
    </>
  );
}

function WeekWidget({ data, width }: { data: TodayData; width: number }) {
  const c = useApp().colors;
  if (!data.week) return null;
  const days = data.week.days;
  return (
    <>
      <SectionHeader title="Last 7 days" action="Statistics" onAction={() => router.push('/stats')} />
      <Card>
        <BarChart
          width={width - space.lg * 2}
          labels={days.map((d) => WEEKDAYS_MIN[parseISODate(d.date).getDay()])}
          detailLabels={days.map((d) => formatShortDate(d.date))}
          series={[
            { name: 'Tasks', color: c.primary, values: days.map((d) => d.tasksDone) },
            { name: 'Habits', color: '#C9A15A', values: days.map((d) => d.habitsDone) },
          ]}
          height={120}
        />
      </Card>
    </>
  );
}

function PinnedNotesWidget({ data }: { data: TodayData }) {
  if (!data.pinned) return null;
  return (
    <>
      <SectionHeader title="Pinned notes" action="Notes" onAction={() => router.push('/notes')} />
      {data.pinned.length ? (
        <View style={{ gap: space.sm }}>
          {data.pinned.slice(0, 3).map((n) => (
            <Card key={n.id} onPress={() => router.push(`/notes/${n.id}`)} padding={space.md}>
              <T variant="label" numberOfLines={1}>
                {n.title || 'Untitled'}
              </T>
              <T variant="caption" muted numberOfLines={2}>
                {n.is_checklist ? `${n.item_done}/${n.item_total} checked` : n.body}
              </T>
            </Card>
          ))}
        </View>
      ) : (
        <Card>
          <T muted>Pin a note to keep it here.</T>
        </Card>
      )}
    </>
  );
}

function FocusWidget({ data, cats }: { data: TodayData; cats: Map<number, Category> }) {
  const focus = [...data.openTasks].sort((a, b) => b.priority - a.priority || (a.due_date ?? '').localeCompare(b.due_date ?? '')).slice(0, 3);
  return (
    <>
      <SectionHeader title="Focus · top 3" />
      <Card padding={space.md}>
        {focus.length ? focus.map((t) => <TaskRow key={t.id} task={t} cats={cats} compact />) : <T muted>No open tasks for today. Nice.</T>}
      </Card>
    </>
  );
}

function StreaksWidget({ data }: { data: TodayData }) {
  const top = [...data.allHabits].filter((h) => h.stats.currentStreak > 0).sort((a, b) => b.stats.currentStreak - a.stats.currentStreak).slice(0, 4);
  return (
    <>
      <SectionHeader title="Streaks" />
      <Card padding={space.md}>
        {top.length ? (
          top.map((h) => (
            <Row key={h.habit.id} style={{ paddingVertical: 6, justifyContent: 'space-between' }}>
              <Row gap={8} style={{ flex: 1 }}>
                <Dot color={h.habit.color} />
                <T variant="label" numberOfLines={1} style={{ flex: 1 }}>
                  {h.habit.name}
                </T>
              </Row>
              <T variant="caption" muted>
                {h.stats.currentStreak} {h.stats.streakUnit} · best {h.stats.bestStreak}
              </T>
            </Row>
          ))
        ) : (
          <T muted>Complete habits on consecutive days to build streaks.</T>
        )}
      </Card>
    </>
  );
}
