import { View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { countActiveGoals } from '@/db/goals';
import { listNotes } from '@/db/notes';
import { listUpcomingDocuments } from '@/db/documents';
import { Card, Divider, ListRow, Screen, SectionHeader, T, Row, space } from '@/components/ui';
import { Ionicons } from '@expo/vector-icons';

export default function MoreScreen() {
  const { isPro, colors: c } = useApp();
  const { data } = useQuery(
    async () => {
      const [goals, notes, docs] = await Promise.all([countActiveGoals(), listNotes('all'), listUpcomingDocuments(30)]);
      return { goals, notes: notes.length, docs: docs.length };
    },
    [],
    ['goals', 'notes', 'documents'],
  );
  return (
    <Screen title="More" large>
      {!isPro ? (
        <Card tint={c.primary} onPress={() => router.push('/pro')} style={{ marginBottom: space.md }}>
          <Row>
            <Ionicons name="sparkles" size={22} color={c.onPrimary} />
            <View style={{ flex: 1 }}>
              <T variant="heading" color={c.onPrimary}>
                Life Dashboard Pro
              </T>
              <T variant="caption" color={c.onPrimary} style={{ opacity: 0.85 }}>
                Unlimited habits & goals, analytics, themes, backup. One-time purchase.
              </T>
            </View>
            <Ionicons name="chevron-forward" size={20} color={c.onPrimary} />
          </Row>
        </Card>
      ) : null}
      <Card padding={space.md}>
        <ListRow icon="flag" iconColor="#C27E6A" title="Goals" subtitle={data ? `${data.goals} active` : undefined} onPress={() => router.push('/goals')} />
        <Divider inset={48} />
        <ListRow icon="document-text" iconColor="#9583B8" title="Notes" subtitle={data ? `${data.notes} notes` : undefined} onPress={() => router.push('/notes')} />
        <Divider inset={48} />
        <ListRow icon="shield-checkmark" iconColor="#6B83A6" title="Important info" subtitle={data ? (data.docs ? `${data.docs} due within 30 days` : 'Documents, warranties & dates') : undefined} onPress={() => router.push('/documents')} />
        <Divider inset={48} />
        <ListRow icon="stats-chart" iconColor="#5FA38A" title="Life statistics" subtitle="Completion, consistency and trends" onPress={() => router.push('/stats')} />
      </Card>
      <SectionHeader title="Personalize" />
      <Card padding={space.md}>
        <ListRow icon="grid" title="Customize dashboard" onPress={() => router.push('/customize')} />
        <Divider inset={48} />
        <ListRow icon="pricetags" title="Life areas" subtitle="Categories and colors" onPress={() => router.push('/categories')} />
        <Divider inset={48} />
        <ListRow icon="time" title="Completed tasks" onPress={() => router.push('/history')} />
        <Divider inset={48} />
        <ListRow icon="settings" title="Settings" subtitle="Theme, notifications, backup" onPress={() => router.push('/settings')} />
      </Card>
    </Screen>
  );
}
