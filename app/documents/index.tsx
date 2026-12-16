import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { listDocuments, kindMeta, DocumentWithStatus } from '@/db/documents';
import { Badge, Card, EmptyState, Fab, Row, Screen, SectionHeader, T, Tip, space } from '@/components/ui';
import { formatShortDate } from '@/lib/dates';

export default function DocumentsScreen() {
  const { data } = useQuery(listDocuments, [], ['documents']);
  const expired = (data ?? []).filter((d) => d.status === 'expired');
  const soon = (data ?? []).filter((d) => d.status === 'soon');
  const later = (data ?? []).filter((d) => d.status === 'ok');

  return (
    <View style={{ flex: 1 }}>
      <Screen back title="Important info" subtitle="Expiry dates, renewals and dates to remember">
        <Tip
          id="documents-privacy"
          title="Reminders only, by design"
          body="Life Dashboard stores the name and date of each record, never document numbers or scans. Keep sensitive details in the original document."
        />
        {data && data.length === 0 ? (
          <EmptyState icon="shield-checkmark-outline" title="Never miss a renewal" body="Add passport and ID expiry dates, warranties, insurance renewals, birthdays and anniversaries. You'll be reminded ahead of time." action="Add a record" onAction={() => router.push('/documents/new')} />
        ) : null}
        {[
          { title: 'Expired', items: expired },
          { title: 'Coming up', items: soon },
          { title: 'Later', items: later },
        ].map((g) =>
          g.items.length ? (
            <View key={g.title}>
              <SectionHeader title={`${g.title} · ${g.items.length}`} />
              <Card padding={space.md}>
                {g.items.map((d) => (
                  <DocRow key={d.id} d={d} />
                ))}
              </Card>
            </View>
          ) : null,
        )}
      </Screen>
      <Fab onPress={() => router.push('/documents/new')} label="Add record" />
    </View>
  );
}

function DocRow({ d }: { d: DocumentWithStatus }) {
  const c = useApp().colors;
  const meta = kindMeta(d.kind);
  const color = d.status === 'expired' ? c.danger : d.status === 'soon' ? (d.daysLeft <= 7 ? c.warning : c.primary) : c.textMuted;
  const label = d.daysLeft < 0 ? `${-d.daysLeft} days ago` : d.daysLeft === 0 ? 'Today' : d.daysLeft === 1 ? 'Tomorrow' : d.daysLeft < 60 ? `in ${d.daysLeft} days` : d.daysLeft < 730 ? `in ${Math.round(d.daysLeft / 30)} months` : `in ${Math.round(d.daysLeft / 365)} years`;
  return (
    <Card onPress={() => router.push(`/documents/${d.id}`)} padding={space.sm} style={{ shadowOpacity: 0, elevation: 0, borderWidth: 0 }}>
      <Row gap={space.md}>
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: color + '1F', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={meta.icon as any} size={19} color={color} />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="label" numberOfLines={1}>
            {d.title}
          </T>
          <T variant="caption" muted>
            {meta.label} · {meta.dateLabel.toLowerCase()} {formatShortDate(d.next, true)}
            {d.repeats_yearly ? ' · yearly' : ''}
          </T>
        </View>
        <Badge label={label} color={color} bg={color + '1A'} />
      </Row>
    </Card>
  );
}
