import { useState } from 'react';
import { Alert, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { useToday } from '@/hooks/useToday';
import { METRIC_IDS, MetricId, kgTo, listMetric, metricText, setMetric, toKg } from '@/db/metrics';
import { Button, Card, Field, IconButton, Row, Screen, SectionHeader, Segmented, T, haptic, space } from '@/components/ui';
import { BarChart } from '@/components/charts';
import { DateField } from '@/components/pickers';
import { MetricIcon, useAccents } from '@/components/home/kit';
import { METRIC_ACCENT, METRIC_LABELS } from '@/components/home/cards';
import { WEEKDAYS_MIN, addDays, formatRelativeDate, formatShortDate, weekday } from '@/lib/dates';

const LIMITS: Record<MetricId, number> = { steps: 200000, screen: 1440, weight: 500, calories: 20000 };
const num = (s: string) => {
  const t = s.trim().replace(',', '.');
  return t === '' ? null : Number(t);
};

export default function MetricScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id: MetricId = METRIC_IDS.includes(params.id as MetricId) ? (params.id as MetricId) : 'steps';
  const { settings, update, colors: c } = useApp();
  const accent = useAccents()[METRIC_ACCENT[id]];
  const today = useToday();
  const { width } = useWindowDimensions();
  const [date, setDate] = useState(today);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [target, setTarget] = useState(settings.calorieTarget ? String(settings.calorieTarget) : '');
  const { data } = useQuery(() => listMetric(id), [id], ['metrics']);
  const logs = data ?? [];
  const current = logs.find((l) => l.date === date)?.value ?? null;
  const unit = settings.weightUnit;

  /** The typed amount in storage units, or null if it isn't usable. */
  const parse = (): number | null => {
    const x = num(a);
    const y = num(b);
    if (id === 'screen') {
      if (x === null && y === null) return null;
      const m = (x ?? 0) * 60 + (y ?? 0);
      return Number.isFinite(m) && (x ?? 0) >= 0 && (y ?? 0) >= 0 && m <= LIMITS.screen ? m : null;
    }
    if (x === null || !Number.isFinite(x) || x < 0) return null;
    const v = id === 'weight' ? toKg(x, unit) : Math.round(x);
    return v <= LIMITS[id] && (id !== 'weight' || v > 0) ? v : null;
  };

  const save = async (add: boolean) => {
    const v = parse();
    const next = v === null ? null : add ? (current ?? 0) + v : v;
    if (next === null || next > LIMITS[id]) return Alert.alert('Check the number', id === 'screen' ? 'Enter hours and minutes, up to 24 hours a day.' : 'Enter a number that fits one day.');
    await setMetric(id, date, next);
    haptic('success');
    setA('');
    setB('');
  };

  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const byDate = new Map(logs.map((l) => [l.date, l.value]));
  const canAdd = id !== 'weight' && current !== null;

  return (
    <Screen back title={METRIC_LABELS[id]}>
      <Card>
        <Row gap={space.md}>
          <MetricIcon id={id} color={accent} size={38} />
          <View style={{ flex: 1 }}>
            <T variant="title">{current === null ? 'Not logged' : metricText(id, current, unit)}</T>
            <T variant="caption" muted>
              {formatRelativeDate(date, today)}
            </T>
          </View>
        </Row>
      </Card>

      <SectionHeader title="Log" />
      <DateField value={date} clearable={false} onChange={(d) => d && setDate(d > today ? today : d)} />
      {id === 'screen' ? (
        <Row gap={space.md}>
          <Field label="Hours" value={a} onChangeText={setA} keyboardType="number-pad" placeholder="2" style={{ flex: 1 }} />
          <Field label="Minutes" value={b} onChangeText={setB} keyboardType="number-pad" placeholder="40" style={{ flex: 1 }} />
        </Row>
      ) : (
        <Field
          label={id === 'weight' ? `Weight (${unit})` : id === 'steps' ? 'Steps' : 'Calories (kcal)'}
          value={a}
          onChangeText={setA}
          keyboardType={id === 'weight' ? 'decimal-pad' : 'number-pad'}
          placeholder={id === 'weight' ? (kgTo(80, unit)).toFixed(1) : id === 'steps' ? '10000' : '600'}
        />
      )}
      <Row gap={space.md}>
        <Button title={current === null ? 'Save' : 'Replace'} variant={canAdd ? 'secondary' : 'primary'} onPress={() => save(false)} style={{ flex: 1 }} />
        {canAdd ? <Button title="Add to total" onPress={() => save(true)} style={{ flex: 1 }} /> : null}
      </Row>

      {id === 'weight' ? (
        <>
          <SectionHeader title="Unit" />
          <Segmented<'kg' | 'lb'> options={[{ value: 'kg', label: 'Kilograms' }, { value: 'lb', label: 'Pounds' }]} value={unit} onChange={(weightUnit) => update({ weightUnit })} />
        </>
      ) : null}
      {id === 'calories' ? (
        <>
          <SectionHeader title="Daily target" />
          <Field
            value={target}
            onChangeText={setTarget}
            onEndEditing={() => {
              const t = num(target);
              if (t === null) update({ calorieTarget: null });
              else if (Number.isFinite(t) && t > 0 && t <= LIMITS.calories) update({ calorieTarget: Math.round(t) });
              else setTarget(settings.calorieTarget ? String(settings.calorieTarget) : '');
            }}
            keyboardType="number-pad"
            placeholder="No target"
            hint="Shown next to today's calories on the home screen."
          />
        </>
      ) : null}

      {id !== 'weight' && week.some((d) => byDate.has(d)) ? (
        <>
          <SectionHeader title="Last 7 days" />
          <Card>
            <BarChart
              width={width - space.lg * 4}
              height={130}
              labels={week.map((d) => WEEKDAYS_MIN[weekday(d)])}
              detailLabels={week.map((d) => formatShortDate(d))}
              series={[{ name: id === 'screen' ? 'Minutes' : METRIC_LABELS[id], color: accent, values: week.map((d) => byDate.get(d) ?? 0) }]}
            />
          </Card>
        </>
      ) : null}

      {logs.length ? (
        <>
          <SectionHeader title="History" />
          <Card padding={space.md}>
            {logs.map((l, i) => (
              <Row key={l.date} style={{ paddingVertical: 4, borderTopWidth: i ? 1 : 0, borderTopColor: c.surfaceAlt }}>
                <T variant="label" style={{ flex: 1 }}>
                  {formatRelativeDate(l.date, today)}
                </T>
                <T muted>{metricText(id, l.value, unit)}</T>
                <IconButton icon="close" size={16} color={c.textFaint} label={`Delete ${formatShortDate(l.date)}`} onPress={() => setMetric(id, l.date, null)} style={{ width: 32, height: 32 }} />
              </Row>
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
