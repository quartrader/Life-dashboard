import { useEffect, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { createTask, deleteTask, getTask, setTaskCompleted, updateTask } from '@/db/tasks';
import { listGoals } from '@/db/goals';
import { Button, Card, Check, Chip, ChipRow, Field, IconButton, Row, Screen, T, haptic, radius, space } from '@/components/ui';
import { CategoryPicker, DateField, PriorityPicker, RecurrencePicker, ReminderPicker, TimeField } from '@/components/pickers';
import { Recurrence, parseRecurrence, serializeRecurrence } from '@/lib/recurrence';
import type { Priority } from '@/db/types';
import { dateOf, formatShortDate } from '@/lib/dates';

interface SubDraft {
  id?: number;
  title: string;
  done: boolean;
  key: string;
}

export default function TaskEditor() {
  const { id, date, goal, category } = useLocalSearchParams<{ id: string; date?: string; goal?: string; category?: string }>();
  const isNew = id === 'new';
  const { colors: c, settings } = useApp();
  const [loaded, setLoaded] = useState(isNew);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<Priority>(0);
  const [categoryId, setCategoryId] = useState<number | null>(category ? Number(category) : null);
  const [goalId, setGoalId] = useState<number | null>(goal ? Number(goal) : null);
  const [dueDate, setDueDate] = useState<string | null>(date ?? null);
  const [dueTime, setDueTime] = useState<string | null>(null);
  const [reminder, setReminder] = useState<number | null>(null);
  const [recurrence, setRecurrence] = useState<Recurrence | null>(null);
  const [subs, setSubs] = useState<SubDraft[]>([]);
  const [newSub, setNewSub] = useState('');
  const [completedAt, setCompletedAt] = useState<number | null>(null);
  const [isHistoryCopy, setIsHistoryCopy] = useState(false);
  const { data: goals } = useQuery(() => listGoals('active'), [], ['goals']);

  useEffect(() => {
    if (isNew) return;
    getTask(Number(id)).then((r) => {
      if (!r) {
        router.back();
        return;
      }
      const t = r.task;
      setTitle(t.title);
      setNotes(t.notes ?? '');
      setPriority(t.priority);
      setCategoryId(t.category_id);
      setGoalId(t.goal_id);
      setDueDate(t.due_date);
      setDueTime(t.due_time);
      setReminder(t.reminder_offset);
      setRecurrence(parseRecurrence(t.recurrence));
      setCompletedAt(t.completed_at);
      setIsHistoryCopy(t.series_id != null);
      setSubs(r.subtasks.map((s) => ({ id: s.id, title: s.title, done: !!s.done, key: `s${s.id}` })));
      setLoaded(true);
    });
  }, [id, isNew]);

  const save = async () => {
    if (!title.trim()) {
      Alert.alert('Add a title', 'Give your task a short name.');
      return;
    }
    const pendingSub = newSub.trim() ? [{ title: newSub.trim(), done: false }] : [];
    const input = {
      title,
      notes: notes.trim() || null,
      priority,
      category_id: categoryId,
      goal_id: goalId,
      due_date: dueDate,
      due_time: dueTime,
      reminder_offset: reminder,
      recurrence: serializeRecurrence(recurrence),
      subtasks: [...subs.map((s) => ({ id: s.id, title: s.title, done: s.done })), ...pendingSub],
    };
    if (isNew) await createTask(input);
    else await updateTask(Number(id), input);
    haptic('success');
    router.back();
  };

  const remove = () =>
    Alert.alert('Delete task?', recurrence ? 'This deletes the whole recurring series. Completed occurrences stay in your history.' : 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteTask(Number(id));
          router.back();
        },
      },
    ]);

  const addSub = () => {
    if (!newSub.trim()) return;
    setSubs([...subs, { title: newSub.trim(), done: false, key: `n${Date.now()}` }]);
    setNewSub('');
  };

  if (!loaded) return <Screen back title="Task">{null}</Screen>;

  return (
    <Screen
      back
      title={isNew ? 'New task' : 'Edit task'}
      right={!isNew ? <IconButton icon="trash-outline" label="Delete task" color={c.danger} onPress={remove} /> : null}
      footer={
        <View style={{ padding: space.lg, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}>
          <Button title={isNew ? 'Add task' : 'Save changes'} onPress={save} icon="checkmark" />
        </View>
      }
    >
      {!isNew ? (
        <Card tint={completedAt ? c.successSoft : c.surface} style={{ marginBottom: space.lg }} padding={space.md}>
          <Row>
            <Check
              checked={!!completedAt}
              onPress={async () => {
                await setTaskCompleted(Number(id), !completedAt);
                router.back();
              }}
            />
            <T style={{ flex: 1 }}>
              {completedAt
                ? `Completed ${formatShortDate(dateOf(completedAt))}`
                : recurrence
                  ? 'Mark this occurrence done'
                  : 'Mark as done'}
            </T>
          </Row>
        </Card>
      ) : null}
      <Field label="Title" value={title} onChangeText={setTitle} placeholder="e.g. Renew car insurance" autoFocus={isNew} returnKeyType="next" />
      <Row gap={space.sm}>
        <DateField label="Due date" value={dueDate} onChange={setDueDate} />
        {dueDate ? <TimeField label="Time" value={dueTime} onChange={setDueTime} /> : null}
      </Row>
      {dueDate ? (
        <>
          <ReminderPicker
            value={reminder}
            onChange={setReminder}
            hint={!dueTime && reminder !== null ? `No time set: reminder is based on ${settings.defaultReminderTime} (change in Settings).` : undefined}
          />
          {!isHistoryCopy ? <RecurrencePicker value={recurrence} onChange={setRecurrence} startDate={dueDate} /> : null}
        </>
      ) : null}
      <PriorityPicker value={priority} onChange={setPriority} />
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

      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        Subtasks
      </T>
      <Card padding={space.md} style={{ marginBottom: space.md }}>
        {subs.map((s, i) => (
          <Row key={s.key} style={{ paddingVertical: 4 }}>
            <Check size={20} checked={s.done} onPress={() => setSubs(subs.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))} />
            <TextInput
              value={s.title}
              onChangeText={(t) => setSubs(subs.map((x, j) => (j === i ? { ...x, title: t } : x)))}
              style={{ flex: 1, fontSize: 15, color: s.done ? c.textFaint : c.text, paddingVertical: 6 }}
            />
            <IconButton icon="close" size={18} label="Remove subtask" color={c.textFaint} onPress={() => setSubs(subs.filter((_, j) => j !== i))} style={{ width: 30, height: 30 }} />
          </Row>
        ))}
        <Row style={{ paddingVertical: 4 }}>
          <Ionicons name="add" size={20} color={c.primary} />
          <TextInput
            value={newSub}
            onChangeText={setNewSub}
            onSubmitEditing={addSub}
            blurOnSubmit={false}
            placeholder="Add a subtask"
            placeholderTextColor={c.textFaint}
            returnKeyType="done"
            style={{ flex: 1, fontSize: 15, color: c.text, paddingVertical: 6 }}
          />
          {newSub ? (
            <Pressable onPress={addSub} style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: c.primarySoft }}>
              <T variant="caption" color={c.primary}>
                Add
              </T>
            </Pressable>
          ) : null}
        </Row>
      </Card>
      <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Details, links, anything useful" multiline />
    </Screen>
  );
}
