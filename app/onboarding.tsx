import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '@/theme/AppProvider';
import { Button, Row, T, radius, space, IconName } from '@/components/ui';
import { countActiveHabits, createHabit } from '@/db/habits';
import { requestPermission, reconcileNotifications } from '@/lib/notifications';
import { todayISO } from '@/lib/dates';
import { FREE_LIMITS } from '@/lib/pro';

const FEATURES: { icon: IconName; title: string; body: string }[] = [
  { icon: 'sunny-outline', title: 'Today at a glance', body: 'Agenda, tasks, habits and reminders on one calm screen.' },
  { icon: 'calendar-outline', title: 'Plan with confidence', body: 'Events, recurring tasks and reminders that just work, offline.' },
  { icon: 'leaf-outline', title: 'Build habits & reach goals', body: 'Streaks, milestones and honest statistics.' },
  { icon: 'shield-checkmark-outline', title: 'Never miss a renewal', body: 'Passport, ID, warranty and important-date reminders.' },
];

const STARTERS = [
  { name: 'Drink water', icon: 'water', color: '#3F8FB0' },
  { name: 'Move for 20 minutes', icon: 'walk', color: '#5FA38A' },
  { name: 'Read 10 pages', icon: 'book', color: '#9583B8' },
  { name: 'Plan tomorrow', icon: 'pencil', color: '#C9A15A' },
  { name: 'Meditate', icon: 'leaf', color: '#7C9A8E' },
  { name: 'Sleep by 11', icon: 'moon', color: '#6B83A6' },
];

export default function Onboarding() {
  const { settings, update, colors: c } = useApp();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(settings.userName);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const replay = settings.onboarded;

  const finish = async (enableNotifications: boolean) => {
    setBusy(true);
    try {
      if (!replay) {
        const existing = await countActiveHabits();
        const room = Math.max(0, FREE_LIMITS.habits - existing);
        for (const s of STARTERS.filter((x) => picked.includes(x.name)).slice(0, room)) {
          await createHabit({ name: s.name, icon: s.icon, color: s.color, schedule: JSON.stringify({ type: 'daily' }), start_date: todayISO() });
        }
      }
      let granted = false;
      if (enableNotifications) granted = await requestPermission();
      await update({ userName: name.trim(), onboarded: true, notificationsEnabled: enableNotifications ? granted : settings.notificationsEnabled });
      reconcileNotifications();
      router.replace('/');
    } finally {
      setBusy(false);
    }
  };

  const steps = [
    <View key="welcome">
      <View style={{ width: 84, height: 84, borderRadius: 28, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', marginBottom: space.xl }}>
        <Ionicons name="grid" size={40} color={c.onPrimary} />
      </View>
      <T variant="display">Your personal command center</T>
      <T muted style={{ marginTop: space.sm, marginBottom: space.xl }}>
        Organize your day, your responsibilities and the things that matter, all in one place.
      </T>
      {FEATURES.map((f) => (
        <Row key={f.title} gap={space.md} style={{ marginBottom: space.lg, alignItems: 'flex-start' }}>
          <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={f.icon} size={20} color={c.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <T variant="label">{f.title}</T>
            <T variant="caption" muted>
              {f.body}
            </T>
          </View>
        </Row>
      ))}
    </View>,
    <View key="name">
      <T variant="display">What should we call you?</T>
      <T muted style={{ marginTop: space.sm, marginBottom: space.xl }}>
        Used only for your greeting. It never leaves your device.
      </T>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="First name (optional)"
        placeholderTextColor={c.textFaint}
        autoFocus
        style={{ fontSize: 22, color: c.text, borderBottomWidth: 2, borderBottomColor: c.primary, paddingVertical: 10 }}
      />
    </View>,
    <View key="habits">
      <T variant="display">Start with a habit or two</T>
      <T muted style={{ marginTop: space.sm, marginBottom: space.xl }}>
        Pick up to {FREE_LIMITS.habits}. You can change, add or remove habits any time.
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {STARTERS.map((s) => {
          const sel = picked.includes(s.name);
          return (
            <Pressable
              key={s.name}
              onPress={() => setPicked(sel ? picked.filter((p) => p !== s.name) : picked.length < FREE_LIMITS.habits ? [...picked, s.name] : picked)}
              style={{ width: '48%', padding: 14, borderRadius: radius.lg, backgroundColor: sel ? s.color : c.surface, borderWidth: 1, borderColor: sel ? s.color : c.border }}
              accessibilityState={{ selected: sel }}
            >
              <Ionicons name={s.icon as any} size={22} color={sel ? '#fff' : s.color} />
              <T variant="label" color={sel ? '#fff' : c.text} style={{ marginTop: 8 }}>
                {s.name}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>,
    <View key="notify">
      <View style={{ width: 84, height: 84, borderRadius: 28, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: space.xl }}>
        <Ionicons name="notifications-outline" size={40} color={c.primary} />
      </View>
      <T variant="display">Gentle reminders</T>
      <T muted style={{ marginTop: space.sm }}>
        Get notified before events, when tasks are due, at your habit times and ahead of expiry dates. Reminders work offline and you choose which items have them.
      </T>
    </View>,
  ];

  const last = step === steps.length - 1;
  const skipHabits = replay && step === 2;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.lg, paddingHorizontal: space.xl }}>
      <Row gap={6} style={{ marginBottom: space.xxl }}>
        {steps.map((_, i) => (
          <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? c.primary : c.surfaceAlt }} />
        ))}
      </Row>
      <View style={{ flex: 1 }}>{skipHabits ? <T muted>Your habits are already set up.</T> : steps[step]}</View>
      {last ? (
        <View style={{ gap: space.sm }}>
          <Button title="Turn on reminders" icon="notifications" onPress={() => finish(true)} loading={busy} />
          <Button title="Not now" variant="ghost" onPress={() => finish(false)} disabled={busy} />
        </View>
      ) : (
        <Row style={{ justifyContent: 'space-between' }}>
          {step > 0 ? <Button title="Back" variant="ghost" onPress={() => setStep(step - 1)} /> : <View />}
          <Button title={step === 2 && !picked.length && !replay ? 'Skip' : 'Continue'} onPress={() => setStep(step + 1)} icon="arrow-forward" />
        </Row>
      )}
    </View>
  );
}
