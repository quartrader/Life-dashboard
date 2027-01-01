import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { PALETTES, resolvePaletteId } from '@/theme/palettes';
import { Badge, Button, Card, Divider, Field, ListRow, Row, Screen, SectionHeader, Segmented, T, Toggle, space } from '@/components/ui';
import { TimeField } from '@/components/pickers';
import { getPermissionStatus, reconcileNotifications, requestPermission, sendTestNotification, cancelAllReminders } from '@/lib/notifications';
import { exportBackup, exportTasksCsv, pickBackup, restoreBackup, summarize } from '@/lib/backup';
import { restorePro } from '@/lib/pro';
import { formatShortDate, dateOf } from '@/lib/dates';
import type { ThemeMode } from '@/db/settings';
import { getDb } from '@/db/client';
import { emitChange } from '@/db/bus';

export default function SettingsScreen() {
  const { settings, update, isPro, colors: c } = useApp();
  const [perm, setPerm] = useState<string>('undetermined');
  const [name, setName] = useState(settings.userName);
  const activePaletteId = resolvePaletteId(settings.palette, isPro);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    getPermissionStatus().then(setPerm);
  }, []);

  const toggleNotifications = async (v: boolean) => {
    if (v) {
      const ok = await requestPermission();
      setPerm(ok ? 'granted' : 'denied');
      if (!ok) {
        Alert.alert('Notifications are off', 'Allow notifications for Life Dashboard in system settings to get reminders.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open settings', onPress: () => Linking.openSettings() },
        ]);
        return;
      }
    } else {
      await cancelAllReminders();
    }
    await update({ notificationsEnabled: v });
    reconcileNotifications();
  };

  const doBackup = async () => {
    if (!isPro) return router.push('/pro');
    setBusy('backup');
    try {
      const r = await exportBackup();
      const s = r.summary;
      Alert.alert('Backup created', `${s.tasks} tasks, ${s.events} events, ${s.habits} habits, ${s.goals} goals, ${s.notes} notes and ${s.documents} records. Keep the file somewhere safe, like your cloud drive.`);
    } catch (e: any) {
      Alert.alert('Backup failed', e?.message ?? String(e));
    } finally {
      setBusy(null);
    }
  };

  const doRestore = async () => {
    setBusy('restore');
    try {
      const b = await pickBackup();
      if (!b) return;
      const s = summarize(b);
      Alert.alert(
        'Restore this backup?',
        `From ${formatShortDate(dateOf(b.createdAt), true)}: ${s.tasks} tasks, ${s.events} events, ${s.habits} habits, ${s.goals} goals, ${s.notes} notes, ${s.documents} records.\n\nThis replaces all data currently on this device.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace my data',
            style: 'destructive',
            onPress: async () => {
              try {
                await restoreBackup(b);
                Alert.alert('Restored', 'Your data has been restored.');
              } catch (e: any) {
                Alert.alert('Restore failed', `Nothing was changed. ${e?.message ?? ''}`);
              }
            },
          },
        ],
      );
    } catch (e: any) {
      Alert.alert('Could not open backup', e?.message ?? String(e));
    } finally {
      setBusy(null);
    }
  };

  const eraseAll = () =>
    Alert.alert('Delete all data?', 'Every task, event, habit, goal, note and record on this device will be permanently deleted. Consider making a backup first.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete everything',
        style: 'destructive',
        onPress: async () => {
          const db = await getDb();
          await db.withTransactionAsync(async () => {
            for (const t of ['checklist_items', 'notes', 'habit_logs', 'habits', 'subtasks', 'tasks', 'events', 'milestones', 'goals', 'documents', 'metric_logs']) await db.runAsync(`DELETE FROM ${t}`);
          });
          try {
            await db.execAsync('DELETE FROM notes_fts');
          } catch {}
          await cancelAllReminders();
          emitChange('all');
          Alert.alert('Done', 'All data was deleted.');
        },
      },
    ]);

  return (
    <Screen back title="Settings">
      <SectionHeader title="Profile" style={{ marginTop: space.sm }} />
      <Field value={name} onChangeText={setName} onBlur={() => update({ userName: name.trim() })} placeholder="Your first name (for the greeting)" />

      <SectionHeader title="Appearance" />
      <Card>
        <Segmented<ThemeMode>
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          value={settings.themeMode}
          onChange={(themeMode) => update({ themeMode })}
        />
        <T variant="overline" muted style={{ marginTop: space.lg, marginBottom: space.sm }}>
          Theme
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {PALETTES.map((p) => {
            const locked = p.pro && !isPro;
            const sel = activePaletteId === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => (locked ? router.push('/pro') : update({ palette: p.id }))}
                style={{ width: '31%', padding: 10, borderRadius: 14, borderWidth: 2, borderColor: sel ? c.primary : c.border, alignItems: 'center', gap: 6 }}
                accessibilityLabel={`${p.name} theme${locked ? ', Pro' : ''}`}
              >
                <Row gap={4}>
                  <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: p.light.primary }} />
                  <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: p.light.primarySoft, borderWidth: 1, borderColor: c.border }} />
                </Row>
                <T variant="caption">{p.name}</T>
                {locked ? <Ionicons name="lock-closed" size={12} color={c.textFaint} /> : null}
              </Pressable>
            );
          })}
        </View>
      </Card>

      <SectionHeader title="Calendar & time" />
      <Card padding={space.md}>
        <T variant="label" style={{ marginBottom: space.sm }}>
          Week starts on
        </T>
        <Segmented
          options={[
            { value: '1', label: 'Monday' },
            { value: '0', label: 'Sunday' },
          ]}
          value={String(settings.weekStartsOn)}
          onChange={(v) => update({ weekStartsOn: Number(v) as 0 | 1 })}
        />
        <Toggle label="24-hour time" value={settings.use24h} onChange={(use24h) => update({ use24h })} />
      </Card>

      <SectionHeader title="Notifications" />
      <Card padding={space.md}>
        <Toggle
          label="Reminders"
          sub={perm === 'denied' ? 'Blocked in system settings' : 'Tasks, events, habits and important dates'}
          value={settings.notificationsEnabled && perm === 'granted'}
          onChange={toggleNotifications}
        />
        <Divider />
        <View style={{ paddingTop: space.md }}>
          <TimeField label="Default reminder time" value={settings.defaultReminderTime} clearable={false} onChange={(t) => t && update({ defaultReminderTime: t })} />
          <T variant="caption" faint style={{ marginTop: -6 }}>
            Used for tasks without a time, all-day events and document reminders.
          </T>
        </View>
        {perm === 'granted' ? <Button small variant="secondary" title="Send a test notification" onPress={sendTestNotification} style={{ marginTop: space.md, alignSelf: 'flex-start' }} /> : null}
        {perm === 'denied' ? <Button small variant="secondary" title="Open system settings" onPress={() => Linking.openSettings()} style={{ marginTop: space.md, alignSelf: 'flex-start' }} /> : null}
      </Card>

      <SectionHeader title="Backup & export" />
      <Card padding={space.md}>
        <ListRow
          icon="cloud-upload-outline"
          title="Create backup"
          subtitle={settings.lastBackupAt ? `Last backup ${formatShortDate(dateOf(settings.lastBackupAt), true)}` : 'Save a backup file to Drive, email or your device'}
          right={!isPro ? <Badge label="PRO" color={c.primary} bg={c.primarySoft} /> : busy === 'backup' ? <T variant="caption">Working…</T> : null}
          onPress={doBackup}
        />
        <Divider inset={48} />
        <ListRow icon="cloud-download-outline" title="Restore from backup" subtitle="Replace this device's data with a backup file" onPress={doRestore} />
        <Divider inset={48} />
        <ListRow
          icon="document-outline"
          title="Export tasks as CSV"
          subtitle="Open in any spreadsheet app"
          right={!isPro ? <Badge label="PRO" color={c.primary} bg={c.primarySoft} /> : null}
          onPress={() => (isPro ? exportTasksCsv().catch((e) => Alert.alert('Export failed', String(e?.message ?? e))) : router.push('/pro'))}
        />
      </Card>

      <SectionHeader title="Life Dashboard Pro" />
      <Card padding={space.md}>
        <ListRow icon="sparkles" title={isPro ? 'Pro is active' : 'Upgrade to Pro'} subtitle={isPro ? 'Thank you for your support' : 'One-time purchase'} onPress={() => router.push('/pro')} />
        <Divider inset={48} />
        <ListRow
          icon="refresh"
          title="Restore purchase"
          onPress={async () => {
            try {
              const ok = await restorePro();
              Alert.alert(ok ? 'Pro restored' : 'No purchase found');
            } catch (e: any) {
              Alert.alert('Could not restore', e?.message ?? String(e));
            }
          }}
        />
        {__DEV__ ? (
          <>
            <Divider inset={48} />
            <Toggle label="Developer: Pro unlocked" sub="Development builds only, for testing Pro features" value={isPro} onChange={(v) => update({ isPro: v })} />
          </>
        ) : null}
      </Card>

      <SectionHeader title="Data" />
      <Card padding={space.md}>
        <ListRow icon="school-outline" title="Show tips again" onPress={() => update({ tipsDismissed: [] })} chevron={false} />
        <Divider inset={48} />
        <ListRow icon="play-circle-outline" title="Replay introduction" onPress={() => router.push('/onboarding')} />
        <Divider inset={48} />
        <ListRow icon="trash-outline" title="Delete all data" danger onPress={eraseAll} chevron={false} />
      </Card>
      <T variant="caption" faint center style={{ marginTop: space.xl }}>
        Life Dashboard {Constants.expoConfig?.version ?? ''} · All data stays on this device
      </T>
    </Screen>
  );
}
