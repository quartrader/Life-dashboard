import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { useToday } from '@/hooks/useToday';
import { loadToday } from '@/features/today';
import { EmptyState, Fab } from '@/components/ui';
import { useCategoryMap } from '@/components/items';
import { PRO_WIDGETS, WidgetId } from '@/db/settings';
import { GAP } from '@/components/home/kit';
import { Sidebar } from '@/components/home/Sidebar';
import { BannerCard, GoalsCard, HabitCard, StatTiles, TodayCard, WeekCard } from '@/components/home/cards';
import { FocusWidget, PinnedNotesWidget, ProgressWidget, RemindersWidget, StreaksWidget, SummaryWidget, TasksWidget, WeekWidget } from '@/components/home/extraWidgets';

const EDGE = 10;
/** From this width (tablets, unfolded phones) cards sit two by two. */
const WIDE = 700;
/** Sections that share a row with their neighbour on wide screens. */
const HALF: WidgetId[] = ['agenda', 'thisweek', 'habits', 'goals'];

export default function HomeScreen() {
  const { settings, isPro, colors: c } = useApp();
  const today = useToday();
  const cats = useCategoryMap();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const sidebarW = wide ? 168 : 102;
  const contentW = width - EDGE * 2 - GAP - sidebarW;
  const { data, refresh } = useQuery(
    () => loadToday(today, settings.weekStartsOn, isPro),
    [today, settings.weekStartsOn, isPro],
    ['tasks', 'events', 'habits', 'goals', 'documents', 'notes', 'metrics'],
  );
  const [refreshing, setRefreshing] = useState(false);

  const rows = useMemo(() => {
    const ids = settings.homeLayout.filter((w) => w.visible && (isPro || !PRO_WIDGETS.includes(w.id))).map((w) => w.id);
    const out: WidgetId[][] = [];
    for (const id of ids) {
      const last = out[out.length - 1];
      if (wide && HALF.includes(id) && last?.length === 1 && HALF.includes(last[0])) last.push(id);
      else out.push([id]);
    }
    return out;
  }, [settings.homeLayout, isPro, wide]);

  const render = (id: WidgetId) => {
    if (!data) return null;
    switch (id) {
      case 'stats':
        return <StatTiles data={data} wide={wide} />;
      case 'agenda':
        return <TodayCard data={data} cats={cats} today={today} />;
      case 'thisweek':
        return <WeekCard data={data} cats={cats} today={today} />;
      case 'habits':
        return <HabitCard data={data} today={today} />;
      case 'goals':
        return <GoalsCard data={data} />;
      case 'banner':
        return <BannerCard wide={wide} />;
      case 'progress':
        return <ProgressWidget data={data} />;
      case 'tasks':
        return <TasksWidget data={data} cats={cats} />;
      case 'reminders':
        return <RemindersWidget data={data} />;
      case 'summary':
        return <SummaryWidget data={data} />;
      case 'week':
        return <WeekWidget data={data} width={contentW} />;
      case 'notes':
        return <PinnedNotesWidget data={data} />;
      case 'focus':
        return <FocusWidget data={data} cats={cats} />;
      case 'streaks':
        return <StreaksWidget data={data} />;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1, flexDirection: 'row', gap: GAP, paddingHorizontal: EDGE, paddingTop: insets.top + 8 }}>
        <View style={{ paddingBottom: 8 }}>
          <Sidebar width={sidebarW} />
        </View>
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: GAP, paddingBottom: 90 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await refresh();
                setRefreshing(false);
              }}
            />
          }
        >
          {rows.map((r) =>
            r.length === 1 ? (
              <React.Fragment key={r[0]}>{render(r[0])}</React.Fragment>
            ) : (
              <View key={r.join()} style={{ flexDirection: 'row', gap: GAP }}>
                {r.map((id) => (
                  <View key={id} style={{ flex: 1 }}>
                    {render(id)}
                  </View>
                ))}
              </View>
            ),
          )}
          {data && !rows.length ? (
            <EmptyState icon="grid-outline" title="Your dashboard is empty" body="All sections are hidden. Choose what to show here." action="Customize" onAction={() => router.push('/customize')} />
          ) : null}
        </ScrollView>
      </View>
      <Fab onPress={() => router.push('/quick-add')} label="Quick add" />
    </View>
  );
}
