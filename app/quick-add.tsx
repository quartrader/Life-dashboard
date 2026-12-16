import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { createTask } from '@/db/tasks';
import { Chip, ChipRow, IconName, Row, T, haptic, radius, space } from '@/components/ui';
import { addDays, todayISO } from '@/lib/dates';
import type { Priority } from '@/db/types';

const ACTIONS: { icon: IconName; label: string; href: string }[] = [
  { icon: 'checkmark-circle-outline', label: 'Task', href: '/task/new' },
  { icon: 'calendar-outline', label: 'Event', href: '/event/new' },
  { icon: 'leaf-outline', label: 'Habit', href: '/habit/edit/new' },
  { icon: 'document-text-outline', label: 'Note', href: '/notes/new' },
  { icon: 'flag-outline', label: 'Goal', href: '/goals/edit/new' },
  { icon: 'alarm-outline', label: 'Reminder', href: '/documents/new' },
];

export default function QuickAdd() {
  const { colors: c } = useApp();
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState<'today' | 'tomorrow' | 'none'>('today');
  const [priority, setPriority] = useState<Priority>(0);

  const save = async () => {
    if (!title.trim()) return;
    const today = todayISO();
    await createTask({ title, priority, due_date: when === 'today' ? today : when === 'tomorrow' ? addDays(today, 1) : null });
    haptic('success');
    setTitle('');
    router.back();
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable style={{ ...StyleFill, backgroundColor: c.overlay }} onPress={() => router.back()} accessibilityLabel="Close" />
      <View style={{ backgroundColor: c.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, paddingBottom: space.xxl }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: space.md }} />
        <T variant="overline" muted>
          Quick task
        </T>
        <Row style={{ marginTop: space.sm, backgroundColor: c.surface, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, paddingLeft: 14 }}>
          <TextInput
            autoFocus
            value={title}
            onChangeText={setTitle}
            placeholder="What needs doing?"
            placeholderTextColor={c.textFaint}
            onSubmitEditing={save}
            returnKeyType="done"
            style={{ flex: 1, fontSize: 16, color: c.text, paddingVertical: 12 }}
          />
          <Pressable onPress={save} disabled={!title.trim()} accessibilityLabel="Add task" style={{ padding: 10, opacity: title.trim() ? 1 : 0.35 }}>
            <Ionicons name="arrow-up-circle" size={32} color={c.primary} />
          </Pressable>
        </Row>
        <View style={{ marginTop: space.md }}>
          <ChipRow>
            <Chip small label="Today" selected={when === 'today'} onPress={() => setWhen('today')} />
            <Chip small label="Tomorrow" selected={when === 'tomorrow'} onPress={() => setWhen('tomorrow')} />
            <Chip small label="No date" selected={when === 'none'} onPress={() => setWhen('none')} />
            <Chip small label="High priority" icon="flag" color={c.danger} selected={priority === 3} onPress={() => setPriority(priority === 3 ? 0 : 3)} />
          </ChipRow>
        </View>

        <T variant="overline" muted style={{ marginTop: space.xl, marginBottom: space.sm }}>
          Create
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {ACTIONS.map((a) => (
            <Pressable
              key={a.label}
              onPress={() => router.replace(a.href as any)}
              style={({ pressed }) => ({
                width: '31.5%',
                paddingVertical: 14,
                alignItems: 'center',
                gap: 6,
                borderRadius: radius.md,
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.border,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Ionicons name={a.icon} size={22} color={c.primary} />
              <T variant="caption">{a.label}</T>
            </Pressable>
          ))}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const StyleFill = { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 };
