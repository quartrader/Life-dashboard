import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { useToday } from '@/hooks/useToday';
import { listOccurrences } from '@/db/events';
import { listTasksInRange } from '@/db/tasks';
import { Card, Fab, IconButton, Row, Screen, SectionHeader, Segmented, T, Tip, space, radius } from '@/components/ui';
import { EventRow, TaskRow, useCategoryMap } from '@/components/items';
import { MonthGrid } from '@/components/MonthGrid';
import {
  ISODate,
  WEEKDAYS_SHORT,
  addDays,
  addMonths,
  dateOf,
  eachDay,
  endOfMonth,
  formatLongDate,
  formatMonthYear,
  formatShortDate,
  formatTime,
  parseISODate,
  startOfMonth,
  startOfWeek,
  timeOf,
} from '@/lib/dates';
import type { Category, EventOccurrence, Task } from '@/db/types';

type View3 = 'day' | 'week' | 'month';
const HOUR_H = 56;

export default function CalendarScreen() {
  const { settings, colors: c } = useApp();
  const today = useToday();
  const cats = useCategoryMap();
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<View3>('month');
  const [selected, setSelected] = useState<ISODate>(today);
  const [month, setMonth] = useState(startOfMonth(today));
  const ws = settings.weekStartsOn;

  const range = useMemo(() => {
    if (mode === 'day') return { from: selected, to: selected };
    if (mode === 'week') {
      const s = startOfWeek(selected, ws);
      return { from: s, to: addDays(s, 6) };
    }
    return { from: startOfWeek(startOfMonth(month), ws), to: addDays(startOfWeek(endOfMonth(month), ws), 6) };
  }, [mode, selected, month, ws]);

  const { data } = useQuery(
    async () => {
      const [events, tasks] = await Promise.all([listOccurrences(range.from, range.to), listTasksInRange(range.from, range.to)]);
      return { events, tasks };
    },
    [range.from, range.to],
    ['events', 'tasks'],
  );

  const byDay = useMemo(() => {
    const m: Record<string, { events: EventOccurrence[]; tasks: (Task & { projected?: boolean })[] }> = {};
    for (const d of eachDay(range.from, range.to)) m[d] = { events: [], tasks: [] };
    for (const o of data?.events ?? []) {
      // Multi-day events appear on every day they span.
      const lastDay = o.end > o.start ? dateOf(o.end - 1) : o.date;
      for (const d of eachDay(o.date, lastDay > o.date ? lastDay : o.date)) m[d]?.events.push(o);
    }
    for (const t of data?.tasks ?? []) if (t.due_date) m[t.due_date]?.tasks.push(t);
    return m;
  }, [data, range]);

  const markers = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const [d, v] of Object.entries(byDay)) {
      const cols = [
        ...v.events.map((o) => (o.event.category_id ? cats.get(o.event.category_id)?.color : undefined) ?? c.primary),
        ...v.tasks.map((t) => (t.completed_at ? c.textFaint : (t.category_id ? cats.get(t.category_id)?.color : undefined) ?? c.textMuted)),
      ];
      if (cols.length) out[d] = cols;
    }
    return out;
  }, [byDay, cats, c]);

  const go = (dir: -1 | 1) => {
    if (mode === 'month') setMonth(addMonths(month, dir));
    else setSelected(addDays(selected, dir * (mode === 'week' ? 7 : 1)));
  };
  const title = mode === 'month' ? formatMonthYear(month) : mode === 'week' ? `Week of ${formatShortDate(range.from)}` : formatLongDate(selected);

  return (
    <View style={{ flex: 1 }}>
      <Screen
        title="Calendar"
        large
        right={
          <IconButton
            icon="today-outline"
            label="Go to today"
            onPress={() => {
              setSelected(today);
              setMonth(startOfMonth(today));
            }}
          />
        }
      >
        <Segmented<View3>
          options={[
            { value: 'day', label: 'Day' },
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
          ]}
          value={mode}
          onChange={(m) => {
            setMode(m);
            if (m === 'month') setMonth(startOfMonth(selected));
          }}
        />
        <Row style={{ justifyContent: 'space-between', marginTop: space.md, marginBottom: space.sm }}>
          <IconButton icon="chevron-back" label="Previous" onPress={() => go(-1)} />
          <T variant="heading">{title}</T>
          <IconButton icon="chevron-forward" label="Next" onPress={() => go(1)} />
        </Row>

        {mode === 'month' ? (
          <>
            <Card>
              <MonthGrid month={month} selected={selected} today={today} markers={markers} onSelect={setSelected} weekStartsOn={ws} width={width - space.lg * 4} />
            </Card>
            <Tip id="calendar-colors" title="Color-coded life areas" body="Dots use each life area's color. Manage areas and colors in More → Life areas." style={{ marginTop: space.md }} />
            <DayList date={selected} data={byDay[selected]} cats={cats} />
          </>
        ) : null}

        {mode === 'week' ? (
          <>
            <WeekStrip from={range.from} selected={selected} today={today} onSelect={setSelected} markers={markers} />
            {eachDay(range.from, range.to).map((d) => (
              <DayList key={d} date={d} data={byDay[d]} cats={cats} compact />
            ))}
          </>
        ) : null}

        {mode === 'day' ? <DayTimeline date={selected} data={byDay[selected]} cats={cats} width={width - space.lg * 2} today={today} /> : null}
      </Screen>
      <Fab onPress={() => router.push(`/event/new?date=${selected}`)} label="New event" />
    </View>
  );
}

function WeekStrip({ from, selected, today, onSelect, markers }: { from: ISODate; selected: ISODate; today: ISODate; onSelect: (d: ISODate) => void; markers: Record<string, string[]> }) {
  const c = useApp().colors;
  return (
    <Row gap={6} style={{ marginBottom: space.sm }}>
      {eachDay(from, addDays(from, 6)).map((d) => {
        const sel = d === selected;
        return (
          <Pressable key={d} onPress={() => onSelect(d)} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.md, backgroundColor: sel ? c.primary : d === today ? c.primarySoft : c.surface }}>
            <T variant="caption" color={sel ? c.onPrimary : c.textMuted}>
              {WEEKDAYS_SHORT[parseISODate(d).getDay()]}
            </T>
            <T variant="heading" color={sel ? c.onPrimary : c.text}>
              {parseISODate(d).getDate()}
            </T>
            <View style={{ width: 5, height: 5, borderRadius: 3, marginTop: 2, backgroundColor: markers[d]?.length ? (sel ? c.onPrimary : c.primary) : 'transparent' }} />
          </Pressable>
        );
      })}
    </Row>
  );
}

function DayList({ date, data, cats, compact }: { date: ISODate; data?: { events: EventOccurrence[]; tasks: Task[] }; cats: Map<number, Category>; compact?: boolean }) {
  const c = useApp().colors;
  const events = data?.events ?? [];
  const tasks = data?.tasks ?? [];
  const empty = !events.length && !tasks.length;
  if (compact && empty) {
    return (
      <Row style={{ paddingVertical: 8, paddingHorizontal: 4, justifyContent: 'space-between' }}>
        <T variant="overline" muted>
          {formatLongDate(date)}
        </T>
        <T variant="caption" faint>
          Free
        </T>
      </Row>
    );
  }
  return (
    <>
      <SectionHeader title={formatLongDate(date)} action="Add" onAction={() => router.push(`/event/new?date=${date}`)} style={compact ? { marginTop: space.md } : undefined} />
      <Card padding={space.md}>
        {empty ? (
          <T muted>Nothing planned.</T>
        ) : (
          <>
            {events.map((o) => (
              <EventRow key={`${o.event.id}-${o.date}`} occ={o} cats={cats} />
            ))}
            {events.length && tasks.length ? <View style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} /> : null}
            {tasks.map((t) => (
              <TaskRow key={`${t.id}-${t.due_date}`} task={t} cats={cats} showDate={false} compact />
            ))}
          </>
        )}
      </Card>
    </>
  );
}

function DayTimeline({ date, data, cats, width, today }: { date: ISODate; data?: { events: EventOccurrence[]; tasks: Task[] }; cats: Map<number, Category>; width: number; today: ISODate }) {
  const { colors: c, settings } = useApp();
  const scrollRef = useRef<any>(null);
  const events = data?.events ?? [];
  const allDay = events.filter((o) => o.event.all_day || o.date !== date);
  const timed = events.filter((o) => !o.event.all_day && o.date === date);
  const tasks = data?.tasks ?? [];
  const dayStart = parseISODate(date).getTime();
  const gutter = 48;
  const colWidth = width - gutter - 8;

  // Assign overlapping events to columns.
  const layout = useMemo(() => {
    const sorted = [...timed].sort((a, b) => a.start - b.start);
    const cols: number[] = [];
    const placed = sorted.map((o) => {
      let col = cols.findIndex((end) => end <= o.start);
      if (col < 0) {
        col = cols.length;
        cols.push(o.end);
      } else cols[col] = o.end;
      return { o, col };
    });
    return { placed, n: Math.max(1, cols.length) };
  }, [timed]);

  useEffect(() => {
    const first = timed[0] ? (timed[0].start - dayStart) / 3600000 : 8;
    const h = date === today ? new Date().getHours() - 1 : first - 0.5;
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, h) * HOUR_H, animated: false }), 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const nowOffset = date === today ? ((Date.now() - dayStart) / 3600000) * HOUR_H : null;

  return (
    <>
      {allDay.length || tasks.length ? (
        <Card padding={space.md} style={{ marginBottom: space.md }}>
          {allDay.map((o) => (
            <EventRow key={`${o.event.id}-${o.date}`} occ={o} cats={cats} />
          ))}
          {tasks.map((t) => (
            <TaskRow key={`${t.id}-${t.due_date}`} task={t} cats={cats} showDate={false} compact />
          ))}
        </Card>
      ) : null}
      <Card padding={0} style={{ height: 520, overflow: 'hidden' }}>
        <ScrollView ref={scrollRef} nestedScrollEnabled>
          <View style={{ height: HOUR_H * 24 }}>
            {Array.from({ length: 24 }, (_, h) => (
              <Pressable
                key={h}
                onPress={() => router.push(`/event/new?date=${date}&time=${String(h).padStart(2, '0')}:00`)}
                style={{ position: 'absolute', top: h * HOUR_H, left: 0, right: 0, height: HOUR_H, flexDirection: 'row' }}
                accessibilityLabel={`Add event at ${h}:00`}
              >
                <View style={{ width: gutter, alignItems: 'flex-end', paddingRight: 6 }}>
                  <T variant="caption" faint style={{ marginTop: -7 }}>
                    {h === 0 ? '' : formatTime(`${String(h).padStart(2, '0')}:00`, settings.use24h).replace(':00', '')}
                  </T>
                </View>
                <View style={{ flex: 1, borderTopWidth: 1, borderTopColor: c.border }} />
              </Pressable>
            ))}
            {layout.placed.map(({ o, col }) => {
              const top = ((o.start - dayStart) / 3600000) * HOUR_H;
              const h = Math.max(24, ((o.end - o.start) / 3600000) * HOUR_H - 2);
              const w = colWidth / layout.n;
              const color = (o.event.category_id ? cats.get(o.event.category_id)?.color : undefined) ?? c.primary;
              return (
                <Pressable
                  key={`${o.event.id}-${o.start}`}
                  onPress={() => router.push(`/event/${o.event.id}?date=${o.date}`)}
                  style={{ position: 'absolute', top, left: gutter + 4 + col * w, width: w - 4, height: h, borderRadius: 8, backgroundColor: color + '2A', borderLeftWidth: 3, borderLeftColor: color, padding: 6 }}
                >
                  <T variant="caption" numberOfLines={h > 40 ? 2 : 1} style={{ fontWeight: '600' }}>
                    {o.event.title}
                  </T>
                  {h > 40 ? (
                    <T variant="caption" muted numberOfLines={1}>
                      {formatTime(timeOf(o.start), settings.use24h)} – {formatTime(timeOf(o.end), settings.use24h)}
                    </T>
                  ) : null}
                </Pressable>
              );
            })}
            {nowOffset !== null ? (
              <View pointerEvents="none" style={{ position: 'absolute', top: nowOffset, left: gutter - 4, right: 0, flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.danger }} />
                <View style={{ flex: 1, height: 1.5, backgroundColor: c.danger }} />
              </View>
            ) : null}
          </View>
        </ScrollView>
      </Card>
      <T variant="caption" faint center style={{ marginTop: space.sm }}>
        Tap an empty hour to add an event there.
      </T>
    </>
  );
}
