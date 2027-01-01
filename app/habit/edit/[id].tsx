import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { countActiveHabits, createHabit, getHabit, updateHabit } from '@/db/habits';
import { listGoals } from '@/db/goals';
import { Button, Chip, ChipRow, Field, Row, Screen, Segmented, T, haptic, space } from '@/components/ui';
import { CategoryPicker, ColorPicker, DateField, IconPicker, TimeField } from '@/components/pickers';
import { HabitSchedule, describeSchedule, parseSchedule } from '@/lib/habitSchedule';
import { WEEKDAYS_MIN, todayISO } from '@/lib/dates';
import { FREE_LIMITS } from '@/lib/pro';
import { SWATCHES } from '@/theme/palettes';

const SUGGESTIONS = [
  { name: 'Drink water', icon: 'water', color: '#3F8FB0' },
  { name: 'Walk 20 minutes', icon: 'walk', color: '#5FA38A' },
  { name: 'Read', icon: 'book', color: '#9583B8' },
  { name: 'Sleep by 11', icon: 'moon', color: '#6B83A6' },
  { name: 'Workout', icon: 'barbell', color: '#C27E6A' },
  { name: 'Meditate', icon: 'leaf', color: '#7C9A8E' },
];

type SchedType = HabitSchedule['type'];

export default function HabitEditor() {
  const { id, category } = useLocalSearchParams<{ id: string; category?: string }>();
  const isNew = id === 'new';
  const { colors: c, isPro } = useApp();
  const [loaded, setLoaded] = useState(isNew);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('leaf');
  const [color, setColor] = useState(SWATCHES[0]);
  const [categoryId, setCategoryId] = useState<number | null>(category ? Number(category) : null);
  const [goalId, setGoalId] = useState<number | null>(null);
  const [type, setType] = useState<SchedType>('daily');
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [every, setEvery] = useState(2);
  const [times, setTimes] = useState(3);
  const [startDate, setStartDate] = useState(todayISO());
  const [reminder, setReminder] = useState<string | null>(null);
  const { data: goals } = useQuery(() => listGoals('active'), [], ['goals']);

  useEffect(() => {
    if (isNew) return;
    getHabit(Number(id)).then((h) => {
      if (!h) return router.back();
      setName(h.name);
      setDescription(h.description ?? '');
      setIcon(h.icon);
      setColor(h.color);
      setCategoryId(h.category_id);
      setGoalId(h.goal_id);
      const s = parseSchedule(h.schedule);
      setType(s.type);
      if (s.type === 'weekdays') setDays(s.days);
      if (s.type === 'interval') setEvery(s.every);
      if (s.type === 'weekly') setTimes(s.times);
      setStartDate(h.start_date);
      setReminder(h.reminder_time);
      setLoaded(true);
    });
  }, [id, isNew]);

  const schedule: HabitSchedule =
    type === 'daily' ? { type } : type === 'weekdays' ? { type, days } : type === 'interval' ? { type, every } : { type, times };

  const save = async () => {
    if (!name.trim()) return Alert.alert('Name your habit', 'For example "Read 10 pages".');
    if (isNew && !isPro && (await countActiveHabits()) >= FREE_LIMITS.habits) {
      return Alert.alert('Habit limit reached', `The free plan includes ${FREE_LIMITS.habits} active habits.`, [
        { text: 'Not now', style: 'cancel' },
        { text: 'See Pro', onPress: () => router.replace('/pro') },
      ]);
    }
    const input = {
      name,
      description: description.trim() || null,
      icon,
      color,
      category_id: categoryId,
      goal_id: goalId,
      schedule: JSON.stringify(schedule),
      start_date: startDate,
      reminder_time: reminder,
    };
    if (isNew) await createHabit(input);
    else await updateHabit(Number(id), input);
    haptic('success');
    router.back();
  };

  if (!loaded) return <Screen back title="Habit">{null}</Screen>;

  return (
    <Screen
      back
      title={isNew ? 'New habit' : 'Edit habit'}
      footer={
        <View style={{ padding: space.lg, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}>
          <Button title={isNew ? 'Create habit' : 'Save changes'} onPress={save} icon="checkmark" />
        </View>
      }
    >
      {isNew && !name ? (
        <View style={{ marginBottom: space.md }}>
          <T variant="overline" muted style={{ marginBottom: 6 }}>
            Ideas
          </T>
          <ChipRow>
            {SUGGESTIONS.map((s) => (
              <Chip
                key={s.name}
                label={s.name}
                color={s.color}
                onPress={() => {
                  setName(s.name);
                  setIcon(s.icon);
                  setColor(s.color);
                }}
              />
            ))}
          </ChipRow>
        </View>
      ) : null}
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Read 10 pages" />
      <Field label="Why it matters (optional)" value={description} onChangeText={setDescription} placeholder="A short motivation you'll see in reminders" />

      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        Schedule
      </T>
      <Segmented<SchedType>
        options={[
          { value: 'daily', label: 'Daily' },
          { value: 'weekdays', label: 'Days' },
          { value: 'interval', label: 'Every N' },
          { value: 'weekly', label: 'Weekly' },
        ]}
        value={type}
        onChange={setType}
      />
      <View style={{ marginTop: space.md, marginBottom: space.md }}>
        {type === 'weekdays' ? (
          <Row style={{ justifyContent: 'space-between' }}>
            {WEEKDAYS_MIN.map((d, i) => {
              const sel = days.includes(i);
              return (
                <Pressable
                  key={i}
                  onPress={() => {
                    const next = sel ? days.filter((x) => x !== i) : [...days, i];
                    if (next.length) setDays(next.sort());
                  }}
                  accessibilityLabel={`Toggle ${d}`}
                  style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? color : c.surface, borderWidth: 1, borderColor: sel ? color : c.border }}
                >
                  <T variant="label" color={sel ? '#fff' : c.text}>
                    {d}
                  </T>
                </Pressable>
              );
            })}
          </Row>
        ) : null}
        {type === 'interval' || type === 'weekly' ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <T>{type === 'interval' ? 'Repeat every' : 'Times per week'}</T>
            <Row>
              <Button small variant="secondary" title="−" onPress={() => (type === 'interval' ? setEvery(Math.max(2, every - 1)) : setTimes(Math.max(1, times - 1)))} />
              <T variant="heading" style={{ minWidth: 30, textAlign: 'center' }}>
                {type === 'interval' ? every : times}
              </T>
              <Button small variant="secondary" title="+" onPress={() => (type === 'interval' ? setEvery(Math.min(30, every + 1)) : setTimes(Math.min(7, times + 1)))} />
              {type === 'interval' ? <T muted>days</T> : null}
            </Row>
          </Row>
        ) : null}
        <T variant="caption" muted style={{ marginTop: 8 }}>
          {describeSchedule(schedule)}
          {type === 'weekly' ? '. Any days count; your streak counts weeks that hit the target.' : ''}
        </T>
      </View>

      <Row gap={space.sm}>
        <DateField label="Start date" value={startDate} clearable={false} onChange={(d) => d && setStartDate(d)} />
        <TimeField label="Daily reminder" value={reminder} onChange={setReminder} placeholder="No reminder" />
      </Row>
      <IconPicker value={icon} onChange={setIcon} color={color} />
      <ColorPicker value={color} onChange={setColor} />
      <CategoryPicker value={categoryId} onChange={setCategoryId} />
      {goals && goals.length ? (
        <View style={{ marginBottom: space.md }}>
          <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
            Supports goal
          </T>
          <ChipRow>
            <Chip label="None" selected={goalId == null} onPress={() => setGoalId(null)} />
            {goals.map((g) => (
              <Chip key={g.id} label={g.title} icon="flag-outline" selected={goalId === g.id} onPress={() => setGoalId(g.id)} />
            ))}
          </ChipRow>
        </View>
      ) : null}
    </Screen>
  );
}
