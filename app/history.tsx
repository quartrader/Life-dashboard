import { useCallback, useEffect, useState } from 'react';
import { FlatList, TextInput, View, Alert } from 'react-native';
import { useApp } from '@/theme/AppProvider';
import { subscribe } from '@/db/bus';
import { clearCompletedHistory, listCompleted } from '@/db/tasks';
import { EmptyState, IconButton, Row, Screen, T, radius, space } from '@/components/ui';
import { TaskRow, useCategoryMap } from '@/components/items';
import { dateOf, formatRelativeDate } from '@/lib/dates';
import type { Task } from '@/db/types';
import { Ionicons } from '@expo/vector-icons';

const PAGE = 50;

/** Completed task history, paginated so it stays fast with thousands of entries. */
export default function HistoryScreen() {
  const { colors: c } = useApp();
  const cats = useCategoryMap();
  const [items, setItems] = useState<Task[]>([]);
  const [done, setDone] = useState(false);
  const [search, setSearch] = useState('');

  const load = useCallback(
    async (reset: boolean) => {
      const offset = reset ? 0 : items.length;
      const rows = await listCompleted(PAGE, offset, search);
      setItems(reset ? rows : [...items, ...rows]);
      setDone(rows.length < PAGE);
    },
    [items, search],
  );

  useEffect(() => {
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);
  useEffect(() => subscribe((t) => (t.has('tasks') || t.has('all')) && load(true)), [load]);

  const clearOld = () =>
    Alert.alert('Clear old history?', 'Delete completed tasks finished more than 90 days ago. Statistics for that period will no longer include them.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => clearCompletedHistory(Date.now() - 90 * 86400000) },
    ]);

  return (
    <Screen back title="Completed" scroll={false} right={<IconButton icon="trash-bin-outline" label="Clear old history" onPress={clearOld} />}>
      <View style={{ paddingHorizontal: space.lg, flex: 1 }}>
        <Row style={{ marginBottom: space.sm, backgroundColor: c.surface, borderRadius: radius.pill, paddingHorizontal: 14, borderWidth: 1, borderColor: c.border }}>
          <Ionicons name="search" size={17} color={c.textFaint} />
          <TextInput value={search} onChangeText={setSearch} placeholder="Search history" placeholderTextColor={c.textFaint} style={{ flex: 1, paddingVertical: 10, fontSize: 15, color: c.text }} />
        </Row>
        <FlatList
          data={items}
          keyExtractor={(t) => String(t.id)}
          onEndReached={() => !done && load(false)}
          onEndReachedThreshold={0.4}
          contentContainerStyle={{ paddingBottom: 80 }}
          ListEmptyComponent={<EmptyState icon="trophy-outline" title="No completed tasks yet" body="Tasks you finish are kept here so you can look back on your progress." />}
          renderItem={({ item, index }) => {
            const d = dateOf(item.completed_at!);
            const prev = index > 0 ? dateOf(items[index - 1].completed_at!) : null;
            return (
              <View>
                {d !== prev ? (
                  <T variant="overline" muted style={{ marginTop: space.lg, marginBottom: 4 }}>
                    {formatRelativeDate(d)}
                  </T>
                ) : null}
                <TaskRow task={item} cats={cats} />
              </View>
            );
          }}
        />
      </View>
    </Screen>
  );
}
