import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@/hooks/useQuery';
import { useToday } from '@/hooks/useToday';
import { loadArea } from '@/features/area';
import { Card, Chip, ChipRow, EmptyState, IconButton, ListRow, ProgressBar, Row, Screen, SectionHeader, T, space } from '@/components/ui';
import { EventRow, TaskRow, useCategoryMap } from '@/components/items';
import { outlineIcon } from '@/components/home/kit';
import { describeSchedule, parseSchedule } from '@/lib/habitSchedule';

export default function AreaScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const today = useToday();
  const cats = useCategoryMap();
  const { data } = useQuery(() => loadArea(id, today), [id, today], ['tasks', 'events', 'habits', 'goals', 'notes', 'categories']);
  const cat = data?.category;
  if (!data) return <Screen back>{null}</Screen>;
  if (!cat) return <Screen back title="Life area"><T muted>This area no longer exists.</T></Screen>;

  const q = `?category=${id}`;
  const empty = !data.tasks.length && !data.events.length && !data.habits.length && !data.goals.length && !data.notes.length;
  const add: [string, string][] = [
    ['Task', `/task/new${q}`],
    ['Event', `/event/new${q}`],
    ['Habit', `/habit/edit/new${q}`],
    ['Goal', `/goals/edit/new${q}`],
    ['Note', `/notes/new${q}`],
  ];

  return (
    <Screen back title={cat.name} right={<IconButton icon="color-palette-outline" label="Edit life areas" onPress={() => router.push('/categories')} />}>
      <ChipRow>
        {add.map(([label, href]) => (
          <Chip key={label} small icon="add" label={label} onPress={() => router.push(href as any)} />
        ))}
      </ChipRow>

      {empty ? <EmptyState icon={outlineIcon(cat.icon)} title={`Nothing in ${cat.name} yet`} body="Tasks, events, habits, goals and notes you file under this area show up here." /> : null}

      {data.tasks.length ? (
        <>
          <SectionHeader title={`Tasks · ${data.tasks.length}`} />
          <Card padding={space.md}>
            {data.tasks.map((t) => (
              <TaskRow key={t.id} task={t} cats={cats} compact />
            ))}
          </Card>
        </>
      ) : null}
      {data.events.length ? (
        <>
          <SectionHeader title="Next 30 days" />
          <Card padding={space.md}>
            {data.events.map((o) => (
              <EventRow key={o.event.id} occ={o} cats={cats} showDate />
            ))}
          </Card>
        </>
      ) : null}
      {data.habits.length ? (
        <>
          <SectionHeader title="Habits" />
          <Card padding={space.md}>
            {data.habits.map((h) => (
              <ListRow key={h.id} icon={outlineIcon(h.icon)} iconColor={h.color} title={h.name} subtitle={describeSchedule(parseSchedule(h.schedule))} onPress={() => router.push(`/habit/${h.id}`)} />
            ))}
          </Card>
        </>
      ) : null}
      {data.goals.length ? (
        <>
          <SectionHeader title="Goals" />
          <View style={{ gap: space.sm }}>
            {data.goals.map((g) => (
              <Card key={g.id} padding={space.md} onPress={() => router.push(`/goals/${g.id}`)}>
                <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                  <T variant="label" numberOfLines={1} style={{ flex: 1 }}>
                    {g.title}
                  </T>
                  <T variant="caption" muted>
                    {Math.round(g.progress * 100)}%
                  </T>
                </Row>
                <ProgressBar value={g.progress} color={cat.color} />
              </Card>
            ))}
          </View>
        </>
      ) : null}
      {data.notes.length ? (
        <>
          <SectionHeader title="Notes" />
          <Card padding={space.md}>
            {data.notes.map((n) => (
              <ListRow key={n.id} icon="document-text-outline" title={n.title || 'Untitled'} subtitle={n.is_checklist ? `${n.item_done}/${n.item_total} checked` : n.body || undefined} onPress={() => router.push(`/notes/${n.id}`)} />
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
