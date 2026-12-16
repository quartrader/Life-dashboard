import { useState } from 'react';
import { Alert, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { listGoals, GoalWithProgress } from '@/db/goals';
import { Badge, Card, EmptyState, Fab, ProgressBar, Row, Screen, Segmented, T, Tip, space, Dot } from '@/components/ui';
import { useCategoryMap } from '@/components/items';
import { ProgressRing } from '@/components/charts';
import { FREE_LIMITS } from '@/lib/pro';
import { diffDays, formatShortDate, todayISO } from '@/lib/dates';

type Tab = 'active' | 'completed' | 'archived';

export default function GoalsScreen() {
  const { isPro, colors: c } = useApp();
  const [tab, setTab] = useState<Tab>('active');
  const cats = useCategoryMap();
  const { data } = useQuery(() => listGoals(tab), [tab], ['goals', 'tasks', 'habits']);
  const { data: active } = useQuery(() => listGoals('active'), [], ['goals']);
  const activeCount = active?.length ?? 0;
  const atLimit = !isPro && activeCount >= FREE_LIMITS.goals;

  const add = () => {
    if (atLimit) {
      return Alert.alert('Goal limit reached', `The free plan includes ${FREE_LIMITS.goals} active goals. Upgrade to Pro for unlimited goals, or complete or archive one.`, [
        { text: 'Not now', style: 'cancel' },
        { text: 'See Pro', onPress: () => router.push('/pro') },
      ]);
    }
    router.push('/goals/edit/new');
  };

  const short = (data ?? []).filter((g) => g.horizon === 'short');
  const long = (data ?? []).filter((g) => g.horizon === 'long');

  return (
    <View style={{ flex: 1 }}>
      <Screen back title="Goals" subtitle={!isPro ? `${activeCount}/${FREE_LIMITS.goals} active on free plan` : undefined}>
        <Segmented<Tab>
          options={[
            { value: 'active', label: 'Active' },
            { value: 'completed', label: 'Completed' },
            { value: 'archived', label: 'Archived' },
          ]}
          value={tab}
          onChange={setTab}
        />
        <Tip id="goals-intro" title="Measure progress your way" body="Track a goal by milestones, by the tasks linked to it, or with a manual percentage. Link habits to see what supports it." style={{ marginTop: space.md }} />
        {data && data.length === 0 ? (
          <EmptyState
            icon="flag-outline"
            title={tab === 'active' ? 'No active goals' : `No ${tab} goals`}
            body={tab === 'active' ? 'Set a short-term goal for this month or a long-term one for the year ahead.' : 'Goals you finish or set aside show up here.'}
            action={tab === 'active' ? 'New goal' : undefined}
            onAction={add}
          />
        ) : null}
        {[
          { title: 'Short-term', items: short },
          { title: 'Long-term', items: long },
        ].map((g) =>
          g.items.length ? (
            <View key={g.title}>
              <T variant="overline" muted style={{ marginTop: space.xl, marginBottom: space.sm }}>
                {g.title}
              </T>
              <View style={{ gap: space.sm }}>
                {g.items.map((goal) => (
                  <GoalCard key={goal.id} goal={goal} color={(goal.category_id && cats.get(goal.category_id)?.color) || c.primary} catName={goal.category_id ? cats.get(goal.category_id)?.name : undefined} />
                ))}
              </View>
            </View>
          ) : null,
        )}
      </Screen>
      {tab === 'active' ? <Fab onPress={add} label="New goal" /> : null}
    </View>
  );
}

function GoalCard({ goal, color, catName }: { goal: GoalWithProgress; color: string; catName?: string }) {
  const c = useApp().colors;
  const days = goal.target_date ? diffDays(todayISO(), goal.target_date) : null;
  const detail =
    goal.progress_mode === 'milestones'
      ? `${goal.ms_done}/${goal.ms_total} milestones`
      : goal.progress_mode === 'tasks'
        ? `${goal.task_done}/${goal.task_total} tasks`
        : 'Manual progress';
  return (
    <Card onPress={() => router.push(`/goals/${goal.id}`)}>
      <Row gap={space.md}>
        <ProgressRing value={goal.progress} size={54} stroke={6} color={color}>
          <T variant="caption" style={{ fontWeight: '700' }}>
            {Math.round(goal.progress * 100)}%
          </T>
        </ProgressRing>
        <View style={{ flex: 1 }}>
          <T variant="label" numberOfLines={2}>
            {goal.title}
          </T>
          <Row gap={8} style={{ marginTop: 3, flexWrap: 'wrap' }}>
            <T variant="caption" muted>
              {detail}
            </T>
            {catName ? (
              <Row gap={4}>
                <Dot color={color} size={7} />
                <T variant="caption" muted>
                  {catName}
                </T>
              </Row>
            ) : null}
          </Row>
        </View>
        {days !== null && goal.status === 'active' ? (
          <Badge label={days < 0 ? 'Overdue' : days === 0 ? 'Today' : days <= 60 ? `${days}d left` : formatShortDate(goal.target_date!)} color={days < 0 ? c.danger : c.textMuted} bg={days < 0 ? c.dangerSoft : undefined} />
        ) : null}
      </Row>
      {goal.habit_count ? (
        <T variant="caption" faint style={{ marginTop: 8 }}>
          {goal.habit_count} supporting habit{goal.habit_count > 1 ? 's' : ''}
        </T>
      ) : null}
      <View style={{ marginTop: 10 }}>
        <ProgressBar value={goal.progress} color={color} height={4} />
      </View>
    </Card>
  );
}
