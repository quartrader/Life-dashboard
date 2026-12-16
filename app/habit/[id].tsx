import { useMemo, useState } from 'react';
import { Alert, TextInput, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { useToday } from '@/hooks/useToday';
import { deleteHabit, getHabit, getLogs, listHabitNotes, setHabitArchived, setLog, setLogNote } from '@/db/habits';
import { Button, Card, IconButton, Row, Screen, SectionHeader, T, Tip, radius, space, Badge } from '@/components/ui';
import { BarChart, CalendarHeatmap } from '@/components/charts';
import { Sheet } from '@/components/pickers';
import { addDays, addMonths, eachDay, formatLongDate, formatMonthYear, formatShortDate, formatTime, startOfMonth, startOfWeek } from '@/lib/dates';
import { computeHabitStats, describeSchedule, parseSchedule } from '@/lib/habitSchedule';

export default function HabitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const hid = Number(id);
  const { colors: c, settings } = useApp();
  const today = useToday();
  const { width } = useWindowDimensions();
  const [month, setMonth] = useState(startOfMonth(today));
  const [dayEdit, setDayEdit] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const { data } = useQuery(
    async () => {
      const habit = await getHabit(hid);
      if (!habit) return null;
      const logs = await getLogs(hid);
      const notes = await listHabitNotes(hid);
      return { habit, logs, notes };
    },
    [hid],
    ['habits'],
  );

  const computed = useMemo(() => {
    if (!data) return null;
    const sched = parseSchedule(data.habit.schedule);
    const all = computeHabitStats(sched, data.habit.start_date, data.logs, today, undefined, settings.weekStartsOn);
    const last30 = computeHabitStats(sched, data.habit.start_date, data.logs, today, addDays(today, -29), settings.weekStartsOn);
    // Weekly completion % for the last 12 weeks.
    const weeks: { label: string; detail: string; pct: number }[] = [];
    const thisWeek = startOfWeek(today, settings.weekStartsOn);
    for (let i = 11; i >= 0; i--) {
      const ws = addDays(thisWeek, -7 * i);
      const we = addDays(ws, 6) > today ? today : addDays(ws, 6);
      if (we < data.habit.start_date) {
        weeks.push({ label: '', detail: formatShortDate(ws), pct: 0 });
        continue;
      }
      const st = computeHabitStats(sched, data.habit.start_date, data.logs.filter((l) => l.date <= we), we, ws, settings.weekStartsOn);
      weeks.push({ label: i % 3 === 0 ? formatShortDate(ws).split(' ').slice(0, 2).join(' ') : '', detail: `Week of ${formatShortDate(ws)}`, pct: Math.round(st.consistency * 100) });
    }
    const values: Record<string, number> = {};
    for (const l of data.logs) if (l.status === 'done') values[l.date] = 1;
    return { sched, all, last30, weeks, values, missed: new Set(all.missedDates) };
  }, [data, today, settings.weekStartsOn]);

  if (!data || !computed) return <Screen back title="Habit">{null}</Screen>;
  const { habit } = data;
  const log = dayEdit ? data.logs.find((l) => l.date === dayEdit) : undefined;

  const remove = () =>
    Alert.alert('Delete habit?', 'All check-ins and notes for this habit will be deleted. Archive it instead to keep its history.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Archive', onPress: () => setHabitArchived(hid, true).then(() => router.back()) },
      { text: 'Delete', style: 'destructive', onPress: () => deleteHabit(hid).then(() => router.back()) },
    ]);

  const unit = computed.all.streakUnit;
  return (
    <Screen
      back
      title={habit.name}
      subtitle={`${describeSchedule(computed.sched)}${habit.reminder_time ? ` · reminder ${formatTime(habit.reminder_time, settings.use24h)}` : ''}${habit.archived ? ' · archived' : ''}`}
      right={
        <>
          <IconButton icon="create-outline" label="Edit habit" onPress={() => router.push(`/habit/edit/${hid}`)} />
          <IconButton icon="trash-outline" label="Delete habit" color={c.danger} onPress={remove} />
        </>
      }
    >
      <Row gap={space.sm}>
        <StatCard icon="flame" color="#D9822B" value={`${computed.all.currentStreak}`} label={`Current streak (${unit})`} />
        <StatCard icon="trophy" color={habit.color} value={`${computed.all.bestStreak}`} label={`Best streak (${unit})`} />
      </Row>
      <Row gap={space.sm} style={{ marginTop: space.sm }}>
        <StatCard icon="pie-chart" color={c.primary} value={computed.last30.scheduled ? `${Math.round(computed.last30.consistency * 100)}%` : '–'} label="Consistency, 30 days" />
        <StatCard icon="close-circle" color={c.danger} value={`${computed.last30.missed}`} label={unit === 'weeks' ? 'Missed weeks, 30 days' : 'Missed days, 30 days'} />
      </Row>

      <SectionHeader title="Completion calendar" />
      <Card>
        <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
          <IconButton icon="chevron-back" label="Previous month" onPress={() => setMonth(addMonths(month, -1))} />
          <T variant="heading">{formatMonthYear(month)}</T>
          <IconButton icon="chevron-forward" label="Next month" onPress={() => setMonth(addMonths(month, 1))} />
        </Row>
        <CalendarHeatmap
          month={month}
          values={computed.values}
          color={habit.color}
          weekStartsOn={settings.weekStartsOn}
          width={width - space.lg * 4}
          missed={unit === 'days' ? computed.missed : undefined}
          unit="check-in"
          onDayPress={(d) => {
            if (d > today || d < habit.start_date) return;
            setNoteDraft(data.logs.find((l) => l.date === d)?.note ?? '');
            setDayEdit(d);
          }}
        />
        <Row gap={12} style={{ marginTop: space.md, flexWrap: 'wrap' }}>
          <Legend color={habit.color} label="Done" />
          {unit === 'days' ? <Legend color="transparent" border={c.danger} dashed label="Missed" /> : null}
          <T variant="caption" faint>
            Tap a day to edit it or add a note
          </T>
        </Row>
      </Card>

      <SectionHeader title="Weekly progress · last 12 weeks" />
      <Card>
        <BarChart
          width={width - space.lg * 4}
          labels={computed.weeks.map((w) => w.label)}
          detailLabels={computed.weeks.map((w) => w.detail)}
          series={[{ name: 'Completion %', color: habit.color, values: computed.weeks.map((w) => w.pct) }]}
          height={130}
        />
      </Card>

      {unit === 'days' && computed.last30.missedDates.length ? (
        <>
          <SectionHeader title="Recently missed" />
          <Card padding={space.md}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {computed.last30.missedDates
                .slice(-12)
                .reverse()
                .map((d) => (
                  <Badge key={d} label={formatShortDate(d)} color={c.danger} bg={c.dangerSoft} />
                ))}
            </View>
            <T variant="caption" faint style={{ marginTop: 8 }}>
              Missed a day for a good reason? Open it in the calendar and mark it skipped.
            </T>
          </Card>
        </>
      ) : null}

      <SectionHeader
        title="Notes"
        action="Add for today"
        onAction={() => {
          setNoteDraft(data.logs.find((l) => l.date === today)?.note ?? '');
          setDayEdit(today);
        }}
      />
      {data.notes.length ? (
        <Card padding={space.md}>
          {data.notes.map((n) => (
            <View key={n.id} style={{ paddingVertical: 8 }}>
              <T variant="caption" muted>
                {formatLongDate(n.date)}
              </T>
              <T>{n.note}</T>
            </View>
          ))}
        </Card>
      ) : (
        <Tip id="habit-notes" title="Reflect as you go" body="Add a short note to any day: how it went, what helped, what got in the way." />
      )}
      {habit.description ? (
        <>
          <SectionHeader title="Why this habit" />
          <Card>
            <T>{habit.description}</T>
          </Card>
        </>
      ) : null}
      <T variant="caption" faint center style={{ marginTop: space.lg }}>
        Tracking since {formatShortDate(habit.start_date, true)} · {eachDay(habit.start_date, today).length} days
      </T>

      <Sheet visible={!!dayEdit} onClose={() => setDayEdit(null)} title={dayEdit ? formatLongDate(dayEdit) : ''}>
        {dayEdit ? (
          <>
            <Row gap={space.sm}>
              {(['done', 'skipped', null] as const).map((s) => {
                const sel = (log?.status ?? null) === s;
                return (
                  <Button
                    key={String(s)}
                    small
                    variant={sel ? 'primary' : 'secondary'}
                    title={s === 'done' ? 'Done' : s === 'skipped' ? 'Skipped' : 'Not done'}
                    onPress={() => setLog(hid, dayEdit, s)}
                    style={{ flex: 1 }}
                  />
                );
              })}
            </Row>
            <TextInput
              value={noteDraft}
              onChangeText={setNoteDraft}
              placeholder="Note for this day (optional)"
              placeholderTextColor={c.textFaint}
              multiline
              style={{ marginTop: space.md, minHeight: 90, backgroundColor: c.surface, borderRadius: radius.md, padding: 12, color: c.text, fontSize: 15, textAlignVertical: 'top', borderWidth: 1, borderColor: c.border }}
            />
            <Button
              title="Save note"
              style={{ marginTop: space.md }}
              onPress={async () => {
                await setLogNote(hid, dayEdit, noteDraft.trim());
                setDayEdit(null);
              }}
            />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

function StatCard({ icon, color, value, label }: { icon: any; color: string; value: string; label: string }) {
  return (
    <Card style={{ flex: 1 }} padding={space.md}>
      <Ionicons name={icon} size={18} color={color} />
      <T variant="title" style={{ marginTop: 6 }}>
        {value}
      </T>
      <T variant="caption" muted>
        {label}
      </T>
    </Card>
  );
}

function Legend({ color, label, border, dashed }: { color: string; label: string; border?: string; dashed?: boolean }) {
  return (
    <Row gap={5}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color, borderWidth: border ? 1.5 : 0, borderColor: border, borderStyle: dashed ? 'dashed' : 'solid' }} />
      <T variant="caption" muted>
        {label}
      </T>
    </Row>
  );
}
