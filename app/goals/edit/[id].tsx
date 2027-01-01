import { useEffect, useState } from 'react';
import { Alert, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { countActiveGoals, createGoal, getGoal, updateGoal } from '@/db/goals';
import { Button, Card, Field, IconButton, Row, Screen, Segmented, T, haptic, space } from '@/components/ui';
import { CategoryPicker, DateField } from '@/components/pickers';
import type { GoalHorizon, GoalProgressMode } from '@/db/types';
import { FREE_LIMITS } from '@/lib/pro';

interface MsDraft {
  id?: number;
  title: string;
  done?: boolean;
  key: string;
}

export default function GoalEditor() {
  const { id, category } = useLocalSearchParams<{ id: string; category?: string }>();
  const isNew = id === 'new';
  const { colors: c, isPro } = useApp();
  const [loaded, setLoaded] = useState(isNew);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [horizon, setHorizon] = useState<GoalHorizon>('short');
  const [categoryId, setCategoryId] = useState<number | null>(category ? Number(category) : null);
  const [target, setTarget] = useState<string | null>(null);
  const [mode, setMode] = useState<GoalProgressMode>('milestones');
  const [manual, setManual] = useState(0);
  const [ms, setMs] = useState<MsDraft[]>([]);
  const [newMs, setNewMs] = useState('');

  useEffect(() => {
    if (isNew) return;
    getGoal(Number(id)).then((r) => {
      if (!r) return router.back();
      const g = r.goal;
      setTitle(g.title);
      setDescription(g.description ?? '');
      setHorizon(g.horizon);
      setCategoryId(g.category_id);
      setTarget(g.target_date);
      setMode(g.progress_mode);
      setManual(g.manual_progress);
      setMs(r.milestones.map((m) => ({ id: m.id, title: m.title, done: !!m.done, key: `m${m.id}` })));
      setLoaded(true);
    });
  }, [id, isNew]);

  const save = async () => {
    if (!title.trim()) return Alert.alert('Name your goal', 'For example "Run a 10K".');
    if (isNew && !isPro && (await countActiveGoals()) >= FREE_LIMITS.goals) {
      return Alert.alert('Goal limit reached', `The free plan includes ${FREE_LIMITS.goals} active goals.`, [
        { text: 'Not now', style: 'cancel' },
        { text: 'See Pro', onPress: () => router.replace('/pro') },
      ]);
    }
    const milestones = [...ms, ...(newMs.trim() ? [{ title: newMs.trim(), key: 'pending' }] : [])].map((m) => ({ id: m.id, title: m.title, done: m.done }));
    const input = { title, description: description.trim() || null, horizon, category_id: categoryId, target_date: target, progress_mode: mode, manual_progress: manual, milestones };
    if (isNew) {
      const newId = await createGoal(input);
      haptic('success');
      router.replace(`/goals/${newId}`);
    } else {
      await updateGoal(Number(id), input);
      haptic('success');
      router.back();
    }
  };

  const addMs = () => {
    if (!newMs.trim()) return;
    setMs([...ms, { title: newMs.trim(), key: `n${Date.now()}` }]);
    setNewMs('');
  };

  if (!loaded) return <Screen back title="Goal">{null}</Screen>;

  return (
    <Screen
      back
      title={isNew ? 'New goal' : 'Edit goal'}
      footer={
        <View style={{ padding: space.lg, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}>
          <Button title={isNew ? 'Create goal' : 'Save changes'} onPress={save} icon="checkmark" />
        </View>
      }
    >
      <Field label="Goal" value={title} onChangeText={setTitle} placeholder="e.g. Run a 10K" autoFocus={isNew} />
      <Field label="Description" value={description} onChangeText={setDescription} placeholder="What does success look like?" multiline />
      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        Horizon
      </T>
      <Segmented<GoalHorizon>
        options={[
          { value: 'short', label: 'Short-term' },
          { value: 'long', label: 'Long-term' },
        ]}
        value={horizon}
        onChange={setHorizon}
        style={{ marginBottom: space.md }}
      />
      <DateField label="Target date" value={target} onChange={setTarget} placeholder="No target date" />
      <CategoryPicker value={categoryId} onChange={setCategoryId} />
      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        Track progress by
      </T>
      <Segmented<GoalProgressMode>
        options={[
          { value: 'milestones', label: 'Milestones' },
          { value: 'tasks', label: 'Linked tasks' },
          { value: 'manual', label: 'Manual %' },
        ]}
        value={mode}
        onChange={setMode}
        style={{ marginBottom: space.sm }}
      />
      <T variant="caption" muted style={{ marginBottom: space.md, marginLeft: 2 }}>
        {mode === 'milestones'
          ? 'Progress = milestones checked off.'
          : mode === 'tasks'
            ? 'Progress = completed tasks linked to this goal. Link tasks from the task editor.'
            : 'Update the percentage yourself from the goal page.'}
      </T>
      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        Milestones
      </T>
      <Card padding={space.md}>
        {ms.map((m, i) => (
          <Row key={m.key} style={{ paddingVertical: 2 }}>
            <Ionicons name={m.done ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={m.done ? c.primary : c.textFaint} />
            <TextInput value={m.title} onChangeText={(t) => setMs(ms.map((x, j) => (j === i ? { ...x, title: t } : x)))} style={{ flex: 1, fontSize: 15, color: c.text, paddingVertical: 8 }} />
            <IconButton icon="close" size={18} label="Remove milestone" color={c.textFaint} onPress={() => setMs(ms.filter((_, j) => j !== i))} style={{ width: 30, height: 30 }} />
          </Row>
        ))}
        <Row>
          <Ionicons name="add" size={20} color={c.primary} />
          <TextInput value={newMs} onChangeText={setNewMs} onSubmitEditing={addMs} blurOnSubmit={false} placeholder="Add a milestone" placeholderTextColor={c.textFaint} style={{ flex: 1, fontSize: 15, color: c.text, paddingVertical: 8 }} />
        </Row>
      </Card>
    </Screen>
  );
}
