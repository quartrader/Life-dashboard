import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { useToday } from '@/hooks/useToday';
import { goalSummary, lifetimeTotals, periodStats, PeriodStats } from '@/db/stats';
import { Card, IconButton, ProLock, Row, Screen, SectionHeader, Segmented, T, space } from '@/components/ui';
import { BarChart, CalendarHeatmap, HBarList, ProgressRing } from '@/components/charts';
import { WEEKDAYS, WEEKDAYS_MIN, addDays, addMonths, endOfMonth, formatMonthYear, formatShortDate, parseISODate, startOfMonth, startOfWeek } from '@/lib/dates';

type Range = 'week' | '30' | '90';
const HABIT_COLOR = '#C9A15A';

function pct(v: number | null) {
  return v === null ? '–' : `${Math.round(v * 100)}%`;
}

export default function StatsScreen() {
  const { settings, isPro, colors: c } = useApp();
  const today = useToday();
  const { width } = useWindowDimensions();
  const [range, setRange] = useState<Range>('week');
  const [month, setMonth] = useState(startOfMonth(today));
  const ws = settings.weekStartsOn;
  const effectiveRange: Range = isPro ? range : 'week';

  const { data } = useQuery(
    async () => {
      const thisWeekStart = startOfWeek(today, ws);
      const [week, lastWeek, goals, totals] = await Promise.all([
        periodStats(thisWeekStart, addDays(thisWeekStart, 6), today, ws),
        periodStats(addDays(thisWeekStart, -7), addDays(thisWeekStart, -1), today, ws),
        goalSummary(),
        lifetimeTotals(),
      ]);
      const span = effectiveRange === '30' ? 30 : effectiveRange === '90' ? 90 : 7;
      const period = effectiveRange === 'week' ? week : await periodStats(addDays(today, 1 - span), today, today, ws);
      const prev = effectiveRange === 'week' ? lastWeek : await periodStats(addDays(today, 1 - 2 * span), addDays(today, -span), today, ws);
      return { week, lastWeek, goals, totals, period, prev };
    },
    [today, ws, effectiveRange],
    ['tasks', 'habits', 'goals', 'notes', 'events'],
  );
  const { data: monthStats } = useQuery(() => periodStats(startOfMonth(month), endOfMonth(month), today, ws), [month, today, ws], ['tasks', 'habits']);

  const chartW = width - space.lg * 4;
  if (!data) return <Screen back title="Life statistics">{null}</Screen>;
  const { period, prev, week, lastWeek, goals, totals } = data;

  // Weekly productivity summary
  const weekDone = week.tasksCompleted + week.habitCompleted;
  const lastDone = lastWeek.tasksCompleted + lastWeek.habitCompleted;
  const delta = lastDone ? Math.round(((weekDone - lastDone) / lastDone) * 100) : null;
  const bestDay = [...week.days].sort((a, b) => b.tasksDone + b.habitsDone - (a.tasksDone + a.habitsDone))[0];

  // Aggregate long ranges into weekly buckets for a readable chart.
  const buckets = bucketDays(period, effectiveRange);

  const monthValues: Record<string, number> = {};
  for (const d of monthStats?.days ?? []) monthValues[d.date] = d.tasksDone + d.habitsDone;
  const monthTotal = Object.values(monthValues).reduce((s, v) => s + v, 0);
  const activeDays = Object.values(monthValues).filter((v) => v > 0).length;

  return (
    <Screen back title="Life statistics">
      {isPro ? (
        <Segmented<Range>
          options={[
            { value: 'week', label: 'This week' },
            { value: '30', label: '30 days' },
            { value: '90', label: '90 days' },
          ]}
          value={range}
          onChange={setRange}
          style={{ marginBottom: space.md }}
        />
      ) : null}

      <Row gap={space.sm}>
        <RingStat label="Task completion" value={period.taskCompletionRate} detail={`${period.tasksDueCompleted}/${period.tasksDue} due tasks`} color={c.primary} prev={prev.taskCompletionRate} />
        <RingStat label="Habit consistency" value={period.habitConsistency} detail={`${period.habitCompleted}/${period.habitScheduled} check-ins`} color={HABIT_COLOR} prev={prev.habitConsistency} />
      </Row>
      <Card style={{ marginTop: space.sm }}>
        <Row gap={space.md}>
          <ProgressRing value={goals.averageProgress ?? 0} size={56} stroke={6} color="#C27E6A">
            <T variant="caption" style={{ fontWeight: '700' }}>
              {pct(goals.averageProgress)}
            </T>
          </ProgressRing>
          <View style={{ flex: 1 }}>
            <T variant="label">Goal progress</T>
            <T variant="caption" muted>
              Average across {goals.active.length} active goal{goals.active.length === 1 ? '' : 's'} · {goals.completedCount} achieved
            </T>
          </View>
        </Row>
        {goals.active.length ? (
          <View style={{ marginTop: space.md }}>
            <HBarList items={goals.active.slice(0, 5).map((g) => ({ label: g.title, value: g.progress, max: 1, color: '#C27E6A' }))} format={(v) => `${Math.round(v * 100)}%`} />
          </View>
        ) : null}
      </Card>

      <SectionHeader title={effectiveRange === 'week' ? 'Weekly productivity' : `Activity · last ${effectiveRange} days`} />
      <Card>
        {effectiveRange === 'week' ? (
          <T style={{ marginBottom: space.md }}>
            {weekDone === 0
              ? 'No completed tasks or habits yet this week.'
              : `You've completed ${week.tasksCompleted} task${week.tasksCompleted === 1 ? '' : 's'} and ${week.habitCompleted} habit check-in${week.habitCompleted === 1 ? '' : 's'} this week${
                  delta !== null ? `, ${delta >= 0 ? `${delta}% more` : `${-delta}% fewer`} than last week` : ''
                }.${bestDay && bestDay.tasksDone + bestDay.habitsDone > 0 ? ` Most productive day: ${WEEKDAYS[parseISODate(bestDay.date).getDay()]}.` : ''}`}
          </T>
        ) : null}
        <BarChart
          width={chartW}
          labels={buckets.labels}
          detailLabels={buckets.details}
          series={[
            { name: 'Tasks', color: c.primary, values: buckets.tasks },
            { name: 'Habits', color: HABIT_COLOR, values: buckets.habits },
          ]}
        />
      </Card>

      <SectionHeader title="Monthly activity" />
      <Card>
        <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
          <IconButton icon="chevron-back" label="Previous month" onPress={() => setMonth(addMonths(month, -1))} />
          <T variant="heading">{formatMonthYear(month)}</T>
          <IconButton icon="chevron-forward" label="Next month" onPress={() => setMonth(addMonths(month, 1))} />
        </Row>
        <CalendarHeatmap month={month} values={monthValues} color={c.primary} weekStartsOn={ws} width={chartW} unit="completed" />
        <T variant="caption" muted style={{ marginTop: space.sm }}>
          {monthTotal} tasks and habits completed · active on {activeDays} day{activeDays === 1 ? '' : 's'}
          {monthStats?.taskCompletionRate != null ? ` · ${pct(monthStats.taskCompletionRate)} of due tasks done` : ''}
        </T>
      </Card>

      <SectionHeader title="Advanced analytics" />
      {isPro ? (
        <>
          <Card>
            <T variant="label" style={{ marginBottom: space.md }}>
              Habit consistency by habit
            </T>
            {period.perHabit.length ? (
              <HBarList items={period.perHabit.map((h) => ({ label: h.habit.name, value: h.consistency, max: 1, color: h.habit.color, detail: `${h.completed}/${h.scheduled}` }))} format={(v) => `${Math.round(v * 100)}%`} />
            ) : (
              <T muted>No scheduled habits in this period.</T>
            )}
          </Card>
          <Card style={{ marginTop: space.sm }}>
            <T variant="label" style={{ marginBottom: space.md }}>
              Completed tasks by life area
            </T>
            {period.byCategory.length ? (
              <HBarList items={period.byCategory.map((b) => ({ label: b.name ?? 'No area', value: b.n, color: b.color ?? c.textFaint }))} format={(v) => `${v}`} />
            ) : (
              <T muted>No completed tasks in this period.</T>
            )}
          </Card>
          <Card style={{ marginTop: space.sm }}>
            <T variant="label" style={{ marginBottom: space.md }}>
              Day-of-week pattern
            </T>
            <BarChart
              width={chartW}
              labels={weekdayOrder(ws).map((d) => WEEKDAYS_MIN[d])}
              detailLabels={weekdayOrder(ws).map((d) => `${WEEKDAYS[d]}s, average`)}
              series={[{ name: 'Avg. completed', color: c.primary, values: weekdayAverages(period, ws) }]}
              height={110}
            />
          </Card>
        </>
      ) : (
        <ProLock feature="30/90-day trends, per-habit consistency, life-area breakdown and weekday patterns" />
      )}

      <SectionHeader title="All time" />
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Total value={totals?.tasks ?? 0} label="Tasks done" />
          <Total value={totals?.habits ?? 0} label="Check-ins" />
          <Total value={totals?.events ?? 0} label="Events" />
          <Total value={totals?.notes ?? 0} label="Notes" />
        </Row>
      </Card>
    </Screen>
  );
}

function RingStat({ label, value, detail, color, prev }: { label: string; value: number | null; detail: string; color: string; prev: number | null }) {
  const c = useApp().colors;
  const diff = value !== null && prev !== null ? Math.round((value - prev) * 100) : null;
  return (
    <Card style={{ flex: 1 }} padding={space.md}>
      <ProgressRing value={value ?? 0} size={60} stroke={6} color={color}>
        <T variant="label">{pct(value)}</T>
      </ProgressRing>
      <T variant="label" style={{ marginTop: 8 }}>
        {label}
      </T>
      <T variant="caption" muted>
        {detail}
      </T>
      {diff !== null && diff !== 0 ? (
        <T variant="caption" color={diff > 0 ? c.success : c.danger}>
          {diff > 0 ? '▲' : '▼'} {Math.abs(diff)} pts vs previous
        </T>
      ) : null}
    </Card>
  );
}

function Total({ value, label }: { value: number; label: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <T variant="heading">{value}</T>
      <T variant="caption" muted>
        {label}
      </T>
    </View>
  );
}

function bucketDays(p: PeriodStats, range: Range) {
  if (range === 'week' || range === '30') {
    return {
      labels: p.days.map((d) => (range === 'week' ? WEEKDAYS_MIN[parseISODate(d.date).getDay()] : String(parseISODate(d.date).getDate()))),
      details: p.days.map((d) => formatShortDate(d.date)),
      tasks: p.days.map((d) => d.tasksDone),
      habits: p.days.map((d) => d.habitsDone),
    };
  }
  const out = { labels: [] as string[], details: [] as string[], tasks: [] as number[], habits: [] as number[] };
  for (let i = 0; i < p.days.length; i += 7) {
    const chunk = p.days.slice(i, i + 7);
    out.labels.push(formatShortDate(chunk[0].date).split(' ').slice(0, 2).join(' '));
    out.details.push(`${formatShortDate(chunk[0].date)} – ${formatShortDate(chunk[chunk.length - 1].date)}`);
    out.tasks.push(chunk.reduce((s, d) => s + d.tasksDone, 0));
    out.habits.push(chunk.reduce((s, d) => s + d.habitsDone, 0));
  }
  return out;
}

function weekdayOrder(ws: number) {
  return Array.from({ length: 7 }, (_, i) => (i + ws) % 7);
}

function weekdayAverages(p: PeriodStats, ws: number) {
  const sums = new Array(7).fill(0);
  const counts = new Array(7).fill(0);
  for (const d of p.days) {
    const wd = parseISODate(d.date).getDay();
    sums[wd] += d.tasksDone + d.habitsDone;
    counts[wd]++;
  }
  return weekdayOrder(ws).map((wd) => (counts[wd] ? Math.round((sums[wd] / counts[wd]) * 10) / 10 : 0));
}
