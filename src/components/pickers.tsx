/**
 * Form pickers shared by editors: date/time, category, priority, reminder,
 * recurrence, color and icon.
 */
import React, { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useApp, useColors } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { listCategories } from '@/db/categories';
import type { Priority } from '@/db/types';
import { ISODate, formatRelativeDate, formatShortDate, formatTime, parseISODate, toISODate, WEEKDAYS_MIN, weekday } from '@/lib/dates';
import { Recurrence, describeRecurrence, Frequency } from '@/lib/recurrence';
import { Button, Chip, ChipRow, IconName, Row, Segmented, T, radius, space, Field } from './ui';
import { SWATCHES } from '@/theme/palettes';

// ---------- Sheet ----------

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: c.overlay }} onPress={onClose} accessibilityLabel="Close" />
      <View style={{ backgroundColor: c.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, paddingBottom: space.xxl, maxHeight: '88%' }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: space.md }} />
        {title ? (
          <T variant="heading" style={{ marginBottom: space.md }}>
            {title}
          </T>
        ) : null}
        <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </View>
    </Modal>
  );
}

// ---------- Date & time ----------

function PickerButton({ icon, label, placeholder, onPress, onClear }: { icon: IconName; label: string | null; placeholder: string; onPress: () => void; onClear?: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: c.surface,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: c.border,
        paddingHorizontal: 14,
        paddingVertical: 12,
        opacity: pressed ? 0.7 : 1,
        flex: 1,
      })}
    >
      <Ionicons name={icon} size={18} color={label ? c.primary : c.textFaint} />
      <T style={{ flex: 1 }} color={label ? c.text : c.textFaint}>
        {label ?? placeholder}
      </T>
      {label && onClear ? (
        <Pressable onPress={onClear} hitSlop={10} accessibilityLabel="Clear">
          <Ionicons name="close-circle" size={18} color={c.textFaint} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

function IOSPicker({ visible, mode, value, onDone, onClose }: { visible: boolean; mode: 'date' | 'time'; value: Date; onDone: (d: Date) => void; onClose: () => void }) {
  const [v, setV] = useState(value);
  return (
    <Sheet visible={visible} onClose={onClose}>
      <DateTimePicker value={v} mode={mode} display={mode === 'date' ? 'inline' : 'spinner'} onChange={(_, d) => d && setV(d)} />
      <Button title="Done" onPress={() => onDone(v)} />
    </Sheet>
  );
}

export function DateField({
  value,
  onChange,
  placeholder = 'No date',
  clearable = true,
  label,
}: {
  value: ISODate | null;
  onChange: (d: ISODate | null) => void;
  placeholder?: string;
  clearable?: boolean;
  label?: string;
}) {
  const [ios, setIos] = useState(false);
  const open = () => {
    const current = value ? parseISODate(value) : new Date();
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: current, mode: 'date', onChange: (e, d) => e.type === 'set' && d && onChange(toISODate(d)) });
    } else setIos(true);
  };
  return (
    <View style={{ marginBottom: space.md, flex: 1 }}>
      {label ? (
        <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
          {label}
        </T>
      ) : null}
      <PickerButton
        icon="calendar-outline"
        label={value ? (formatRelativeDate(value) === formatShortDate(value) ? formatShortDate(value, true) : `${formatRelativeDate(value)} · ${formatShortDate(value)}`) : null}
        placeholder={placeholder}
        onPress={open}
        onClear={clearable ? () => onChange(null) : undefined}
      />
      {ios ? (
        <IOSPicker
          visible
          mode="date"
          value={value ? parseISODate(value) : new Date()}
          onClose={() => setIos(false)}
          onDone={(d) => {
            setIos(false);
            onChange(toISODate(d));
          }}
        />
      ) : null}
    </View>
  );
}

export function TimeField({
  value,
  onChange,
  placeholder = 'Any time',
  clearable = true,
  label,
}: {
  value: string | null;
  onChange: (t: string | null) => void;
  placeholder?: string;
  clearable?: boolean;
  label?: string;
}) {
  const { settings } = useApp();
  const [ios, setIos] = useState(false);
  const toDate = () => {
    const d = new Date();
    if (value) {
      const [h, m] = value.split(':').map(Number);
      d.setHours(h, m, 0, 0);
    } else d.setMinutes(0, 0, 0);
    return d;
  };
  const fmt = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: toDate(), mode: 'time', is24Hour: settings.use24h, onChange: (e, d) => e.type === 'set' && d && onChange(fmt(d)) });
    } else setIos(true);
  };
  return (
    <View style={{ marginBottom: space.md, flex: 1 }}>
      {label ? (
        <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
          {label}
        </T>
      ) : null}
      <PickerButton icon="time-outline" label={value ? formatTime(value, settings.use24h) : null} placeholder={placeholder} onPress={open} onClear={clearable ? () => onChange(null) : undefined} />
      {ios ? (
        <IOSPicker
          visible
          mode="time"
          value={toDate()}
          onClose={() => setIos(false)}
          onDone={(d) => {
            setIos(false);
            onChange(fmt(d));
          }}
        />
      ) : null}
    </View>
  );
}

// ---------- Category ----------

export function CategoryPicker({ value, onChange, label = 'Life area' }: { value: number | null; onChange: (id: number | null) => void; label?: string }) {
  const { data: cats } = useQuery(listCategories, [], ['categories']);
  return (
    <View style={{ marginBottom: space.md }}>
      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        {label}
      </T>
      <ChipRow>
        <Chip label="None" selected={value == null} onPress={() => onChange(null)} />
        {(cats ?? []).map((c) => (
          <Chip key={c.id} label={c.name} color={c.color} selected={value === c.id} onPress={() => onChange(c.id)} />
        ))}
      </ChipRow>
    </View>
  );
}

// ---------- Priority ----------

export const PRIORITIES: { value: Priority; label: string; color: (c: ReturnType<typeof useColors>) => string }[] = [
  { value: 0, label: 'None', color: (c) => c.textFaint },
  { value: 1, label: 'Low', color: (c) => c.success },
  { value: 2, label: 'Medium', color: (c) => c.warning },
  { value: 3, label: 'High', color: (c) => c.danger },
];

export function PriorityPicker({ value, onChange }: { value: Priority; onChange: (p: Priority) => void }) {
  const c = useColors();
  return (
    <View style={{ marginBottom: space.md }}>
      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        Priority
      </T>
      <ChipRow>
        {PRIORITIES.map((p) => (
          <Chip key={p.value} label={p.label} icon={p.value ? 'flag' : undefined} color={p.color(c)} selected={value === p.value} onPress={() => onChange(p.value)} />
        ))}
      </ChipRow>
    </View>
  );
}

// ---------- Reminder ----------

const REMINDER_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'None' },
  { value: 0, label: 'At time' },
  { value: 10, label: '10 min before' },
  { value: 30, label: '30 min before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
];

export function describeReminder(v: number | null) {
  return REMINDER_OPTIONS.find((o) => o.value === v)?.label ?? `${v} min before`;
}

export function ReminderPicker({ value, onChange, hint }: { value: number | null; onChange: (v: number | null) => void; hint?: string }) {
  return (
    <View style={{ marginBottom: space.md }}>
      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        Reminder
      </T>
      <ChipRow>
        {REMINDER_OPTIONS.map((o) => (
          <Chip key={String(o.value)} label={o.label} icon={o.value === null ? undefined : 'notifications-outline'} selected={value === o.value} onPress={() => onChange(o.value)} />
        ))}
      </ChipRow>
      {hint ? (
        <T variant="caption" faint style={{ marginTop: 4, marginLeft: 2 }}>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

// ---------- Recurrence ----------

export function RecurrencePicker({ value, onChange, startDate }: { value: Recurrence | null; onChange: (r: Recurrence | null) => void; startDate: ISODate | null }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Recurrence>(value ?? { freq: 'weekly', interval: 1 });
  const [endMode, setEndMode] = useState<'never' | 'until' | 'count'>(value?.until ? 'until' : value?.count ? 'count' : 'never');
  const start = startDate ?? toISODate(new Date());

  const presets: { label: string; r: Recurrence | null }[] = [
    { label: 'Never', r: null },
    { label: 'Daily', r: { freq: 'daily', interval: 1 } },
    { label: 'Weekdays', r: { freq: 'weekly', interval: 1, byWeekday: [1, 2, 3, 4, 5] } },
    { label: 'Weekly', r: { freq: 'weekly', interval: 1, byWeekday: [weekday(start)] } },
    { label: 'Monthly', r: { freq: 'monthly', interval: 1 } },
    { label: 'Yearly', r: { freq: 'yearly', interval: 1 } },
  ];
  const presetMatch = (r: Recurrence | null) => JSON.stringify(r) === JSON.stringify(value);

  return (
    <View style={{ marginBottom: space.md }}>
      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        Repeat
      </T>
      <ChipRow>
        {presets.map((p) => (
          <Chip key={p.label} label={p.label} selected={presetMatch(p.r)} onPress={() => onChange(p.r)} />
        ))}
        <Chip
          label="Custom…"
          icon="options-outline"
          selected={!!value && !presets.some((p) => presetMatch(p.r))}
          onPress={() => {
            setDraft(value ?? { freq: 'weekly', interval: 1, byWeekday: [weekday(start)] });
            setOpen(true);
          }}
        />
      </ChipRow>
      {value ? (
        <T variant="caption" muted style={{ marginTop: 6, marginLeft: 2 }}>
          {describeRecurrence(value, start)}
        </T>
      ) : null}

      <Sheet visible={open} onClose={() => setOpen(false)} title="Custom repeat">
        <Segmented<Frequency>
          options={[
            { value: 'daily', label: 'Day' },
            { value: 'weekly', label: 'Week' },
            { value: 'monthly', label: 'Month' },
            { value: 'yearly', label: 'Year' },
          ]}
          value={draft.freq}
          onChange={(freq) => setDraft({ ...draft, freq, byWeekday: freq === 'weekly' ? draft.byWeekday ?? [weekday(start)] : undefined })}
        />
        <Row style={{ marginTop: space.lg, justifyContent: 'space-between' }}>
          <T>Every</T>
          <Row>
            <Button small variant="secondary" title="−" onPress={() => setDraft({ ...draft, interval: Math.max(1, draft.interval - 1) })} />
            <T variant="heading" style={{ minWidth: 30, textAlign: 'center' }}>
              {draft.interval}
            </T>
            <Button small variant="secondary" title="+" onPress={() => setDraft({ ...draft, interval: Math.min(99, draft.interval + 1) })} />
            <T muted>{{ daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[draft.freq]}{draft.interval > 1 ? 's' : ''}</T>
          </Row>
        </Row>
        {draft.freq === 'weekly' ? (
          <Row style={{ marginTop: space.lg, justifyContent: 'space-between' }}>
            {WEEKDAYS_MIN.map((d, i) => {
              const sel = draft.byWeekday?.includes(i);
              return (
                <Pressable
                  key={i}
                  onPress={() => {
                    const set = new Set(draft.byWeekday ?? []);
                    sel ? set.delete(i) : set.add(i);
                    if (set.size === 0) return;
                    setDraft({ ...draft, byWeekday: [...set].sort() });
                  }}
                  style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? c.primary : c.surface, borderWidth: 1, borderColor: sel ? c.primary : c.border }}
                  accessibilityLabel={`Toggle ${d}`}
                >
                  <T variant="label" color={sel ? '#fff' : c.text}>
                    {d}
                  </T>
                </Pressable>
              );
            })}
          </Row>
        ) : null}
        <T variant="overline" muted style={{ marginTop: space.xl, marginBottom: 6 }}>
          Ends
        </T>
        <Segmented
          options={[
            { value: 'never', label: 'Never' },
            { value: 'until', label: 'On date' },
            { value: 'count', label: 'After' },
          ]}
          value={endMode}
          onChange={(m) => {
            setEndMode(m);
            setDraft({ ...draft, until: m === 'until' ? draft.until ?? start : null, count: m === 'count' ? draft.count ?? 10 : null });
          }}
        />
        <View style={{ marginTop: space.md }}>
          {endMode === 'until' ? <DateField value={draft.until ?? start} clearable={false} onChange={(d) => setDraft({ ...draft, until: d })} /> : null}
          {endMode === 'count' ? (
            <Field
              keyboardType="number-pad"
              value={String(draft.count ?? '')}
              onChangeText={(t) => setDraft({ ...draft, count: Math.max(1, parseInt(t || '1', 10) || 1) })}
              hint="Number of occurrences"
            />
          ) : null}
        </View>
        <T muted style={{ marginVertical: space.md }}>
          {describeRecurrence(draft, start)}
        </T>
        <Button
          title="Apply"
          onPress={() => {
            onChange(draft);
            setOpen(false);
          }}
        />
      </Sheet>
    </View>
  );
}

// ---------- Color & icon ----------

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const c = useColors();
  return (
    <View style={{ marginBottom: space.md }}>
      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        Color
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {SWATCHES.map((s) => (
          <Pressable
            key={s}
            onPress={() => onChange(s)}
            accessibilityLabel={`Color ${s}`}
            style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: s, borderWidth: 3, borderColor: value === s ? c.text : 'transparent' }}
          />
        ))}
      </View>
    </View>
  );
}

export const HABIT_ICONS: IconName[] = [
  'leaf', 'water', 'walk', 'bicycle', 'barbell', 'book', 'bed', 'cafe', 'nutrition', 'heart', 'medkit', 'musical-notes',
  'brush', 'code-slash', 'language', 'happy', 'sunny', 'moon', 'wallet', 'call', 'flower', 'paw', 'pencil', 'phone-portrait',
];

export function IconPicker({ value, onChange, color, icons = HABIT_ICONS }: { value: string; onChange: (i: string) => void; color: string; icons?: IconName[] }) {
  const c = useColors();
  return (
    <View style={{ marginBottom: space.md }}>
      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        Icon
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {icons.map((i) => {
          const sel = value === i;
          return (
            <Pressable
              key={i}
              onPress={() => onChange(i)}
              accessibilityLabel={`Icon ${i}`}
              style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? color : c.surface, borderWidth: 1, borderColor: sel ? color : c.border }}
            >
              <Ionicons name={i} size={20} color={sel ? '#fff' : c.textMuted} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
