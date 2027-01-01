import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { DEFAULT_DASHBOARD, PRO_WIDGETS, WidgetId } from '@/db/settings';
import { Badge, Button, Card, IconButton, Row, Screen, SectionHeader, T, Tip, space } from '@/components/ui';
import { Switch } from 'react-native';

const META: Record<WidgetId, { title: string; body: string; icon: any }> = {
  stats: { title: 'Body & balance', body: 'Steps, screen time, weight and calories', icon: 'pulse-outline' },
  thisweek: { title: 'This week', body: 'Tasks, events and dates through the week', icon: 'calendar-number-outline' },
  banner: { title: 'Encouragement', body: 'A kind word at the end of the page', icon: 'sparkles-outline' },
  progress: { title: 'Daily progress', body: 'Progress ring with tasks, habits and events', icon: 'pie-chart-outline' },
  agenda: { title: 'Today', body: "Today's events and timed tasks", icon: 'calendar-outline' },
  tasks: { title: 'Tasks due', body: 'Tasks due today and overdue', icon: 'checkmark-circle-outline' },
  habits: { title: 'Habit tracker', body: 'Your week at a glance, tap a dot to check in', icon: 'leaf-outline' },
  reminders: { title: 'Important reminders', body: 'Documents and dates due within 30 days', icon: 'alarm-outline' },
  goals: { title: 'Top 3 goals', body: 'Progress on your next three goals', icon: 'flag-outline' },
  summary: { title: 'Daily summary', body: 'A plain-language overview of your day', icon: 'reader-outline' },
  week: { title: 'Last 7 days', body: 'Tasks and habits completed per day', icon: 'bar-chart-outline' },
  notes: { title: 'Pinned notes', body: 'Quick access to pinned notes', icon: 'pin-outline' },
  focus: { title: 'Focus', body: 'Your three most important open tasks', icon: 'locate-outline' },
  streaks: { title: 'Streaks', body: 'Your longest running habit streaks', icon: 'flame-outline' },
};

export default function CustomizeDashboard() {
  const { settings, update, isPro, colors: c } = useApp();
  const list = settings.homeLayout;

  const setVisible = (id: WidgetId, visible: boolean) => update({ homeLayout: list.map((w) => (w.id === id ? { ...w, visible } : w)) });
  const move = (idx: number, dir: -1 | 1) => {
    const next = [...list];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    update({ homeLayout: next });
  };

  return (
    <Screen back title="Customize dashboard">
      <Tip id="customize" title="Make Today yours" body={isPro ? 'Show, hide and reorder sections. Changes apply instantly.' : 'Show or hide sections. Reordering and extra widgets are part of Pro.'} />
      <Card padding={space.md}>
        {list.map((w, idx) => {
          const meta = META[w.id];
          const locked = !isPro && PRO_WIDGETS.includes(w.id);
          return (
            <Row key={w.id} gap={space.md} style={{ paddingVertical: 10, borderTopWidth: idx ? 1 : 0, borderTopColor: c.border }}>
              <Ionicons name={meta.icon} size={20} color={locked ? c.textFaint : c.primary} />
              <View style={{ flex: 1 }}>
                <Row gap={6}>
                  <T variant="label" color={locked ? c.textFaint : c.text}>
                    {meta.title}
                  </T>
                  {PRO_WIDGETS.includes(w.id) ? <Badge label="PRO" color={c.primary} bg={c.primarySoft} /> : null}
                </Row>
                <T variant="caption" muted>
                  {meta.body}
                </T>
              </View>
              {isPro ? (
                <>
                  <IconButton icon="chevron-up" size={18} label={`Move ${meta.title} up`} onPress={() => move(idx, -1)} color={idx === 0 ? c.border : c.textMuted} style={{ width: 30 }} />
                  <IconButton icon="chevron-down" size={18} label={`Move ${meta.title} down`} onPress={() => move(idx, 1)} color={idx === list.length - 1 ? c.border : c.textMuted} style={{ width: 30 }} />
                </>
              ) : null}
              <Switch
                value={w.visible && !locked}
                disabled={locked}
                onValueChange={(v) => setVisible(w.id, v)}
                trackColor={{ true: c.primary, false: c.surfaceAlt }}
                thumbColor="#fff"
              />
            </Row>
          );
        })}
      </Card>
      {!isPro ? (
        <>
          <SectionHeader title="Pro" />
          <Button title="Unlock reordering & extra widgets" variant="secondary" icon="sparkles" onPress={() => router.push('/pro')} />
        </>
      ) : null}
      <Button title="Reset to default layout" variant="ghost" onPress={() => update({ homeLayout: DEFAULT_DASHBOARD })} style={{ marginTop: space.lg }} />
    </Screen>
  );
}
