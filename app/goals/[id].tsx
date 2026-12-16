import { useState } from 'react';
import { Alert, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { useToday } from '@/hooks/useToday';
import { addMilestone, deleteGoal, getGoal, listHabitsForGoal, setGoalStatus, setManualProgress, toggleMilestone, countActiveGoals } from '@/db/goals';
import { listTasksForGoal } from '@/db/tasks';
import { listHabitsWithStats } from '@/db/habits';
import { Button, Card, Check, IconButton, Row, Screen, SectionHeader, T, space, Badge } from '@/components/ui';
import { ProgressRing } from '@/components/charts';
import { TaskRow, useCategoryMap } from '@/components/items';
import { dateOf, diffDays, formatLongDate, formatShortDate } from '@/lib/dates';
import { FREE_LIMITS } from '@/lib/pro';

export default function GoalDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gid = Number(id);
  const { colors: c, settings, isPro } = useApp();
  const today = useToday();
  const cats = useCategoryMap();
  const [newMs, setNewMs] = useState('');
  const { data } = useQuery(
    async () => {
      const g = await getGoal(gid);
      if (!g) return null;
      const [tasks, habitIds, habitStats] = await Promise.all([listTasksForGoal(gid), listHabitsForGoal(gid), listHabitsWithStats(settings.weekStartsOn, today)]);
      const habits = habitStats.filter((h) => habitIds.some((x) => x.id === h.habit.id));
      return { ...g, tasks, habits };
    },
    [gid, today],
    ['goals', 'tasks', 'habits'],
  );

  if (!data) return <Screen back title="Goal">{null}</Screen>;
  const { goal, milestones, tasks, habits } = data;
  const color = (goal.category_id && cats.get(goal.category_id)?.color) || c.primary;
  const days = goal.target_date ? diffDays(today, goal.target_date) : null;

  const remove = () =>
    Alert.alert('Delete goal?', 'Milestones are deleted. Linked tasks and habits are kept but unlinked.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteGoal(gid).then(() => router.back()) },
    ]);

  const reactivate = async () => {
    if (!isPro && (await countActiveGoals()) >= FREE_LIMITS.goals) return router.push('/pro');
    setGoalStatus(gid, 'active');
  };

  const addMs = async () => {
    if (!newMs.trim()) return;
    await addMilestone(gid, newMs);
    setNewMs('');
  };

  return (
    <Screen
      back
      title={goal.title}
      subtitle={`${goal.horizon === 'short' ? 'Short-term' : 'Long-term'} goal${goal.status !== 'active' ? ` · ${goal.status}` : ''}`}
      right={
        <>
          <IconButton icon="create-outline" label="Edit goal" onPress={() => router.push(`/goals/edit/${gid}`)} />
          <IconButton icon="trash-outline" label="Delete goal" color={c.danger} onPress={remove} />
        </>
      }
    >
      <Card>
        <Row gap={space.lg}>
          <ProgressRing value={goal.progress} size={92} stroke={9} color={color}>
            <T variant="title">{Math.round(goal.progress * 100)}%</T>
          </ProgressRing>
          <View style={{ flex: 1 }}>
            {goal.target_date ? (
              <>
                <T variant="caption" muted>
                  Target date
                </T>
                <T variant="heading">{formatShortDate(goal.target_date, true)}</T>
                {goal.status === 'active' && days !== null ? (
                  <Badge label={days < 0 ? `${-days} days overdue` : days === 0 ? 'Due today' : `${days} days left`} color={days < 0 ? c.danger : c.primary} bg={days < 0 ? c.dangerSoft : c.primarySoft} />
                ) : null}
              </>
            ) : (
              <T muted>No target date</T>
            )}
            <T variant="caption" faint style={{ marginTop: 6 }}>
              Progress from {goal.progress_mode === 'milestones' ? 'milestones' : goal.progress_mode === 'tasks' ? 'linked tasks' : 'manual updates'}
            </T>
          </View>
        </Row>
        {goal.description ? <T style={{ marginTop: space.md }}>{goal.description}</T> : null}
        {goal.progress_mode === 'manual' && goal.status === 'active' ? (
          <Row style={{ marginTop: space.md, justifyContent: 'space-between' }}>
            <Button small variant="secondary" title="−10%" onPress={() => setManualProgress(gid, goal.manual_progress - 10)} />
            <Button small variant="secondary" title="−1%" onPress={() => setManualProgress(gid, goal.manual_progress - 1)} />
            <Button small variant="secondary" title="+1%" onPress={() => setManualProgress(gid, goal.manual_progress + 1)} />
            <Button small variant="secondary" title="+10%" onPress={() => setManualProgress(gid, goal.manual_progress + 10)} />
          </Row>
        ) : null}
      </Card>

      <SectionHeader title={`Milestones · ${goal.ms_done}/${goal.ms_total}`} />
      <Card padding={space.md}>
        {milestones.map((m) => (
          <Row key={m.id} style={{ paddingVertical: 8 }} gap={space.md}>
            <Check checked={!!m.done} onPress={() => toggleMilestone(m.id, !m.done)} color={color} />
            <View style={{ flex: 1 }}>
              <T style={m.done ? { textDecorationLine: 'line-through', color: c.textFaint } : undefined}>{m.title}</T>
              {m.due_date ? (
                <T variant="caption" muted>
                  By {formatShortDate(m.due_date)}
                </T>
              ) : null}
            </View>
          </Row>
        ))}
        <Row style={{ paddingVertical: 4 }}>
          <Ionicons name="add" size={20} color={c.primary} />
          <TextInput
            value={newMs}
            onChangeText={setNewMs}
            onSubmitEditing={addMs}
            placeholder="Add a milestone"
            placeholderTextColor={c.textFaint}
            style={{ flex: 1, fontSize: 15, color: c.text, paddingVertical: 8 }}
          />
        </Row>
      </Card>

      <SectionHeader title={`Related tasks · ${goal.task_done}/${tasks.length}`} action="Add task" onAction={() => router.push(`/task/new?goal=${gid}`)} />
      <Card padding={space.md}>
        {tasks.length ? tasks.slice(0, 30).map((t) => <TaskRow key={t.id} task={t} cats={cats} compact />) : <T muted>Link tasks to this goal from the task editor, or add one here.</T>}
      </Card>

      <SectionHeader title="Supporting habits" action="Add habit" onAction={() => router.push('/habit/edit/new')} />
      <Card padding={space.md}>
        {habits.length ? (
          habits.map((h) => (
            <Row key={h.habit.id} style={{ paddingVertical: 8, justifyContent: 'space-between' }}>
              <Row gap={8} style={{ flex: 1 }}>
                <Ionicons name={h.habit.icon as any} size={18} color={h.habit.color} />
                <T variant="label" numberOfLines={1} style={{ flex: 1 }} >
                  {h.habit.name}
                </T>
              </Row>
              <T variant="caption" muted>
                {Math.round(h.stats.consistency * 100)}% consistent · {h.stats.currentStreak} {h.stats.streakUnit}
              </T>
            </Row>
          ))
        ) : (
          <T muted>Link a habit to this goal in the habit editor.</T>
        )}
      </Card>

      <View style={{ marginTop: space.xl, gap: space.sm }}>
        {goal.status === 'active' ? (
          <>
            <Button title="Mark goal achieved" icon="trophy-outline" onPress={() => setGoalStatus(gid, 'completed')} />
            <Button title="Archive" variant="ghost" onPress={() => setGoalStatus(gid, 'archived').then(() => router.back())} />
          </>
        ) : (
          <>
            {goal.completed_at ? (
              <T muted center>
                Achieved on {formatLongDate(dateOf(goal.completed_at))}
              </T>
            ) : null}
            <Button title="Make active again" variant="secondary" onPress={reactivate} />
          </>
        )}
      </View>
    </Screen>
  );
}
