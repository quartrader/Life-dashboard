import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '@/theme/AppProvider';
import { createEvent, deleteEvent, endSeriesBefore, getEvent, skipOccurrence, updateEvent } from '@/db/events';
import { Button, Card, Field, IconButton, Row, Screen, T, Toggle, haptic, space } from '@/components/ui';
import { CategoryPicker, DateField, RecurrencePicker, ReminderPicker, TimeField } from '@/components/pickers';
import { Recurrence, parseRecurrence, serializeRecurrence, describeRecurrence } from '@/lib/recurrence';
import { addDays, combineDateTime, dateOf, diffDays, formatLongDate, timeOf, todayISO } from '@/lib/dates';

function addHour(t: string) {
  const [h, m] = t.split(':').map(Number);
  return `${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function EventEditor() {
  const { id, date, time, category } = useLocalSearchParams<{ id: string; date?: string; time?: string; category?: string }>();
  const isNew = id === 'new';
  const { colors: c } = useApp();
  const initialTime = time ?? (() => {
    const h = Math.min(22, new Date().getHours() + 1);
    return `${String(h).padStart(2, '0')}:00`;
  })();
  const [loaded, setLoaded] = useState(isNew);
  const [title, setTitle] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [startDate, setStartDate] = useState(date ?? todayISO());
  const [startTime, setStartTime] = useState(initialTime);
  const [endDate, setEndDate] = useState(date ?? todayISO());
  const [endTime, setEndTime] = useState(addHour(initialTime));
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(category ? Number(category) : null);
  const [recurrence, setRecurrence] = useState<Recurrence | null>(null);
  const [reminder, setReminder] = useState<number | null>(isNew ? 10 : null);
  const occurrenceDate = !isNew ? date : undefined;

  useEffect(() => {
    if (isNew) return;
    getEvent(Number(id)).then((e) => {
      if (!e) return router.back();
      setTitle(e.title);
      setAllDay(!!e.all_day);
      setStartDate(dateOf(e.start_at));
      setStartTime(timeOf(e.start_at));
      setEndDate(e.all_day ? dateOf(Math.max(e.start_at, e.end_at - 1)) : dateOf(e.end_at));
      setEndTime(timeOf(e.end_at));
      setLocation(e.location ?? '');
      setNotes(e.notes ?? '');
      setCategoryId(e.category_id);
      setRecurrence(parseRecurrence(e.recurrence));
      setReminder(e.reminder_offset);
      setLoaded(true);
    });
  }, [id, isNew]);

  const save = async () => {
    if (!title.trim()) return Alert.alert('Add a title', 'Give your event a name.');
    let start: number;
    let end: number;
    if (allDay) {
      start = combineDateTime(startDate, null);
      end = combineDateTime(addDays(endDate < startDate ? startDate : endDate, 1), null);
    } else {
      start = combineDateTime(startDate, startTime);
      end = combineDateTime(endDate, endTime);
      if (end <= start) return Alert.alert('Check the times', 'The event must end after it starts.');
    }
    const input = {
      title,
      notes: notes.trim() || null,
      location: location.trim() || null,
      category_id: categoryId,
      start_at: start,
      end_at: end,
      all_day: allDay,
      recurrence: serializeRecurrence(recurrence),
      reminder_offset: reminder,
    };
    if (isNew) await createEvent(input);
    else await updateEvent(Number(id), input);
    haptic('success');
    router.back();
  };

  const remove = () => {
    const eid = Number(id);
    const done = () => router.back();
    if (recurrence && occurrenceDate) {
      Alert.alert('Delete recurring event', `Which events do you want to delete?`, [
        { text: 'Only this one', onPress: () => skipOccurrence(eid, occurrenceDate).then(done) },
        { text: 'This and following', onPress: () => endSeriesBefore(eid, occurrenceDate).then(done) },
        { text: 'All events', style: 'destructive', onPress: () => deleteEvent(eid).then(done) },
        { text: 'Cancel', style: 'cancel' },
      ]);
    } else {
      Alert.alert('Delete event?', 'This cannot be undone.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteEvent(eid).then(done) },
      ]);
    }
  };

  if (!loaded) return <Screen back title="Event">{null}</Screen>;

  return (
    <Screen
      back
      title={isNew ? 'New event' : 'Edit event'}
      right={!isNew ? <IconButton icon="trash-outline" label="Delete event" color={c.danger} onPress={remove} /> : null}
      footer={
        <View style={{ padding: space.lg, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}>
          <Button title={isNew ? 'Add event' : 'Save changes'} onPress={save} icon="checkmark" />
        </View>
      }
    >
      {!isNew && recurrence && occurrenceDate ? (
        <Card tint={c.primarySoft} padding={space.md} style={{ marginBottom: space.md }}>
          <T variant="caption" muted>
            Viewing the occurrence on {formatLongDate(occurrenceDate)}. {describeRecurrence(recurrence, startDate)}. Changes apply to the whole series.
          </T>
        </Card>
      ) : null}
      <Field label="Title" value={title} onChangeText={setTitle} placeholder="e.g. Dentist appointment" autoFocus={isNew} />
      <Card padding={space.md} style={{ marginBottom: space.md }}>
        <Toggle label="All day" value={allDay} onChange={setAllDay} />
      </Card>
      <Row gap={space.sm}>
        <DateField
          label="Starts"
          value={startDate}
          clearable={false}
          onChange={(d) => {
            if (!d) return;
            const span = diffDays(startDate, endDate);
            setStartDate(d);
            setEndDate(addDays(d, Math.max(0, span)));
          }}
        />
        {!allDay ? (
          <TimeField
            label="At"
            value={startTime}
            clearable={false}
            onChange={(t) => {
              if (!t) return;
              setStartTime(t);
              if (endDate === startDate && endTime <= t) setEndTime(addHour(t));
            }}
          />
        ) : null}
      </Row>
      <Row gap={space.sm}>
        <DateField label="Ends" value={endDate} clearable={false} onChange={(d) => d && setEndDate(d)} />
        {!allDay ? <TimeField label="At" value={endTime} clearable={false} onChange={(t) => t && setEndTime(t)} /> : null}
      </Row>
      <RecurrencePicker value={recurrence} onChange={setRecurrence} startDate={startDate} />
      <ReminderPicker value={reminder} onChange={setReminder} hint={allDay && reminder !== null ? 'For all-day events, reminders are based on your default reminder time.' : undefined} />
      <CategoryPicker value={categoryId} onChange={setCategoryId} />
      <Field label="Location" value={location} onChangeText={setLocation} placeholder="Optional" />
      <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Optional" multiline />
    </Screen>
  );
}
