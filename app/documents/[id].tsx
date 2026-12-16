import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '@/theme/AppProvider';
import { createDocument, deleteDocument, getDocument, parseRemindDays, updateDocument, DOCUMENT_KINDS, kindMeta, withStatus } from '@/db/documents';
import { Button, Card, Chip, ChipRow, Field, IconButton, Screen, T, Toggle, haptic, space } from '@/components/ui';
import { DateField } from '@/components/pickers';
import type { DocumentKind } from '@/db/types';
import { addDays, formatShortDate, todayISO } from '@/lib/dates';

const REMIND_OPTIONS = [180, 90, 60, 30, 14, 7, 3, 1];

/** Looks like an ID/passport/card number: long digit or alphanumeric runs. */
function looksSensitive(text: string) {
  return /\b(?=[A-Z0-9]*\d)[A-Z0-9]{6,}\b/i.test(text.replace(/[\s-]/g, ''));
}

export default function DocumentEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const { colors: c, settings } = useApp();
  const [loaded, setLoaded] = useState(isNew);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<DocumentKind>('passport');
  const [date, setDate] = useState<string>(addDays(todayISO(), 365));
  const [yearly, setYearly] = useState(false);
  const [remind, setRemind] = useState<number[]>(kindMeta('passport').remind);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (isNew) return;
    getDocument(Number(id)).then((d) => {
      if (!d) return router.back();
      setTitle(d.title);
      setKind(d.kind);
      setDate(d.date);
      setYearly(!!d.repeats_yearly);
      setRemind(parseRemindDays(d));
      setNotes(d.notes ?? '');
      setLoaded(true);
    });
  }, [id, isNew]);

  const pickKind = (k: DocumentKind) => {
    setKind(k);
    if (isNew) {
      const m = kindMeta(k);
      setYearly(m.yearly);
      setRemind(m.remind);
      if (!title.trim() || DOCUMENT_KINDS.some((x) => x.label === title)) setTitle(m.label);
    }
  };

  const doSave = async () => {
    const input = { title, kind, date, repeats_yearly: yearly, remind_days: [...remind].sort((a, b) => b - a), notes: notes.trim() || null };
    if (isNew) await createDocument(input);
    else await updateDocument(Number(id), input);
    haptic('success');
    router.back();
  };

  const save = () => {
    if (!title.trim()) return Alert.alert('Add a name', 'For example "Passport" or "Laptop warranty".');
    if (looksSensitive(title) || looksSensitive(notes)) {
      return Alert.alert(
        'Looks like a document number',
        'For your safety, avoid storing passport, ID or card numbers here. Life Dashboard only needs the name and date to remind you.',
        [
          { text: 'Edit', style: 'cancel' },
          { text: 'Save anyway', onPress: doSave },
        ],
      );
    }
    doSave();
  };

  const remove = () =>
    Alert.alert('Delete record?', 'Its reminders will be cancelled.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteDocument(Number(id)).then(() => router.back()) },
    ]);

  if (!loaded) return <Screen back title="Record">{null}</Screen>;
  const meta = kindMeta(kind);
  const preview = withStatus({ id: 0, title, kind, date, repeats_yearly: yearly ? 1 : 0, remind_days: JSON.stringify(remind), notes: null, created_at: 0, updated_at: 0 });

  return (
    <Screen
      back
      title={isNew ? 'New record' : 'Edit record'}
      right={!isNew ? <IconButton icon="trash-outline" label="Delete record" color={c.danger} onPress={remove} /> : null}
      footer={
        <View style={{ padding: space.lg, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}>
          <Button title={isNew ? 'Save record' : 'Save changes'} onPress={save} icon="checkmark" />
        </View>
      }
    >
      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        Type
      </T>
      <View style={{ marginBottom: space.md }}>
        <ChipRow scroll={false}>
          {DOCUMENT_KINDS.map((k) => (
            <Chip key={k.kind} label={k.label} icon={k.icon as any} selected={kind === k.kind} onPress={() => pickKind(k.kind)} />
          ))}
        </ChipRow>
      </View>
      <Field label="Name" value={title} onChangeText={setTitle} placeholder="e.g. My passport, Laptop warranty, Mum's birthday" hint="Don't include document numbers. A name and date are all that's needed." />
      <DateField label={meta.dateLabel} value={date} clearable={false} onChange={(d) => d && setDate(d)} />
      <Card padding={space.md} style={{ marginBottom: space.md }}>
        <Toggle label="Repeats every year" sub="For birthdays, anniversaries and annual renewals" value={yearly} onChange={setYearly} />
      </Card>
      <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
        Remind me before
      </T>
      <View style={{ marginBottom: space.sm }}>
        <ChipRow scroll={false}>
          {REMIND_OPTIONS.map((d) => (
            <Chip
              key={d}
              small
              label={d >= 30 && d % 30 === 0 ? `${d / 30} month${d > 30 ? 's' : ''}` : `${d} day${d > 1 ? 's' : ''}`}
              selected={remind.includes(d)}
              onPress={() => setRemind(remind.includes(d) ? remind.filter((x) => x !== d) : [...remind, d])}
            />
          ))}
        </ChipRow>
      </View>
      <T variant="caption" faint style={{ marginBottom: space.md, marginLeft: 2 }}>
        You'll also get a reminder on the day, at {settings.defaultReminderTime}.
      </T>
      <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="e.g. where it's kept, who to contact for renewal" multiline />
      <Card tint={c.primarySoft} padding={space.md}>
        <T variant="caption" muted>
          {preview.daysLeft < 0
            ? `This date passed ${-preview.daysLeft} days ago.`
            : `Next date: ${formatShortDate(preview.next, true)} (${preview.daysLeft === 0 ? 'today' : `in ${preview.daysLeft} days`}).`}
        </T>
      </Card>
    </Screen>
  );
}
