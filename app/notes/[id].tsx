import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Pressable, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { createNote, deleteNote, getNote, updateNote } from '@/db/notes';
import { Check, IconButton, Row, Screen, T, space } from '@/components/ui';
import { CategoryPicker, Sheet } from '@/components/pickers';
import { dateOf, formatRelativeDate } from '@/lib/dates';

interface Item {
  id?: number;
  text: string;
  done: boolean;
  key: string;
}

/** Note editor with autosave when leaving the screen. */
export default function NoteEditor() {
  const { id, category } = useLocalSearchParams<{ id: string; category?: string }>();
  const { colors: c } = useApp();
  const [noteId, setNoteId] = useState<number | null>(id === 'new' ? null : Number(id));
  const [loaded, setLoaded] = useState(id === 'new');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [isChecklist, setIsChecklist] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [favorite, setFavorite] = useState(false);
  const [categoryId, setCategoryId] = useState<number | null>(category ? Number(category) : null);
  const [items, setItems] = useState<Item[]>([]);
  const [newItem, setNewItem] = useState('');
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [options, setOptions] = useState(false);
  const dirty = useRef(false);
  const deleted = useRef(false);

  useEffect(() => {
    if (id === 'new') return;
    getNote(Number(id)).then((r) => {
      if (!r) return router.back();
      setTitle(r.note.title);
      setBody(r.note.body);
      setIsChecklist(!!r.note.is_checklist);
      setPinned(!!r.note.pinned);
      setFavorite(!!r.note.favorite);
      setCategoryId(r.note.category_id);
      setUpdatedAt(r.note.updated_at);
      setItems(r.items.map((i) => ({ id: i.id, text: i.text, done: !!i.done, key: `i${i.id}` })));
      setLoaded(true);
    });
  }, [id]);

  const mark = <T,>(setter: (v: T) => void) => (v: T) => {
    dirty.current = true;
    setter(v);
  };

  // Keep the latest state in a ref so the unmount save sees it.
  const state = useRef({ title, body, isChecklist, pinned, favorite, categoryId, items, newItem, noteId });
  state.current = { title, body, isChecklist, pinned, favorite, categoryId, items, newItem, noteId };

  const persist = async () => {
    const s = state.current;
    if (deleted.current || !dirty.current) return;
    const allItems = [...s.items, ...(s.newItem.trim() ? [{ text: s.newItem.trim(), done: false, key: 'pending' }] : [])];
    const empty = !s.title.trim() && !s.body.trim() && !allItems.length;
    if (empty && !s.noteId) return;
    const input = {
      title: s.title,
      body: s.body,
      category_id: s.categoryId,
      is_checklist: s.isChecklist,
      pinned: s.pinned,
      favorite: s.favorite,
      items: allItems.map((i) => ({ id: i.id, text: i.text, done: i.done })),
    };
    if (s.noteId) await updateNote(s.noteId, input);
    else {
      const nid = await createNote(input);
      setNoteId(nid);
      state.current.noteId = nid;
    }
    dirty.current = false;
  };

  useEffect(() => {
    // Save when leaving the screen or when the app goes to the background.
    const sub = AppState.addEventListener('change', (st) => st !== 'active' && persist());
    return () => {
      sub.remove();
      persist();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = () =>
    Alert.alert('Delete note?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          deleted.current = true;
          if (noteId) await deleteNote(noteId);
          router.back();
        },
      },
    ]);

  const addItem = () => {
    if (!newItem.trim()) return;
    dirty.current = true;
    setItems([...items, { text: newItem.trim(), done: false, key: `n${Date.now()}` }]);
    setNewItem('');
  };

  if (!loaded) return <Screen back title="Note">{null}</Screen>;

  const open = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);
  const renderItem = (it: Item) => {
    const idx = items.indexOf(it);
    return (
      <Row key={it.key} style={{ paddingVertical: 2 }}>
        <Check size={22} checked={it.done} onPress={() => mark(setItems)(items.map((x, j) => (j === idx ? { ...x, done: !x.done } : x)))} />
        <TextInput
          value={it.text}
          onChangeText={(t) => mark(setItems)(items.map((x, j) => (j === idx ? { ...x, text: t } : x)))}
          style={{ flex: 1, fontSize: 16, color: it.done ? c.textFaint : c.text, paddingVertical: 8, textDecorationLine: it.done ? 'line-through' : 'none' }}
        />
        <IconButton icon="close" size={18} label="Remove item" color={c.textFaint} onPress={() => mark(setItems)(items.filter((_, j) => j !== idx))} style={{ width: 30, height: 30 }} />
      </Row>
    );
  };

  return (
    <Screen
      back
      right={
        <>
          <IconButton icon={pinned ? 'pin' : 'pin-outline'} label={pinned ? 'Unpin' : 'Pin'} color={pinned ? c.primary : c.text} onPress={() => mark(setPinned)(!pinned)} />
          <IconButton icon={favorite ? 'star' : 'star-outline'} label={favorite ? 'Remove favorite' : 'Favorite'} color={favorite ? '#D9A42B' : c.text} onPress={() => mark(setFavorite)(!favorite)} />
          <IconButton icon="ellipsis-vertical" label="More options" onPress={() => setOptions(true)} />
        </>
      }
    >
      <TextInput
        value={title}
        onChangeText={mark(setTitle)}
        placeholder="Title"
        placeholderTextColor={c.textFaint}
        style={{ fontSize: 24, fontWeight: '700', color: c.text, paddingVertical: 6 }}
        autoFocus={id === 'new'}
      />
      {updatedAt ? (
        <T variant="caption" faint style={{ marginBottom: space.sm }}>
          Edited {formatRelativeDate(dateOf(updatedAt)).toLowerCase()}
        </T>
      ) : null}
      {isChecklist ? (
        <View style={{ marginTop: space.sm }}>
          {open.map(renderItem)}
          <Row>
            <Ionicons name="add" size={22} color={c.primary} />
            <TextInput value={newItem} onChangeText={mark(setNewItem)} onSubmitEditing={addItem} blurOnSubmit={false} placeholder="List item" placeholderTextColor={c.textFaint} style={{ flex: 1, fontSize: 16, color: c.text, paddingVertical: 8 }} />
          </Row>
          {done.length ? (
            <>
              <T variant="overline" muted style={{ marginTop: space.lg, marginBottom: 4 }}>
                Checked · {done.length}
              </T>
              {done.map(renderItem)}
            </>
          ) : null}
        </View>
      ) : null}
      <TextInput
        value={body}
        onChangeText={mark(setBody)}
        placeholder={isChecklist ? 'Notes (optional)' : 'Start writing…'}
        placeholderTextColor={c.textFaint}
        multiline
        style={{ fontSize: 16, lineHeight: 24, color: c.text, minHeight: isChecklist ? 60 : 300, textAlignVertical: 'top', marginTop: space.md }}
      />

      <Sheet visible={options} onClose={() => setOptions(false)} title="Note options">
        <Pressable onPress={() => mark(setIsChecklist)(!isChecklist)}>
          <Row style={{ paddingVertical: 12 }}>
            <Ionicons name={isChecklist ? 'document-text-outline' : 'checkbox-outline'} size={20} color={c.primary} />
            <T>{isChecklist ? 'Turn into a plain note' : 'Turn into a checklist'}</T>
          </Row>
        </Pressable>
        <CategoryPicker value={categoryId} onChange={mark(setCategoryId)} label="Category" />
        <Pressable onPress={remove}>
          <Row style={{ paddingVertical: 12 }}>
            <Ionicons name="trash-outline" size={20} color={c.danger} />
            <T color={c.danger}>Delete note</T>
          </Row>
        </Pressable>
      </Sheet>
    </Screen>
  );
}
