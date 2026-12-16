import { useState } from 'react';
import { Pressable, TextInput, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { listNotes, NoteFilter, setNoteFlag } from '@/db/notes';
import { listCategories } from '@/db/categories';
import { Card, Chip, ChipRow, EmptyState, Fab, IconButton, Row, Screen, T, Tip, radius, space, Dot } from '@/components/ui';
import { useCategoryMap } from '@/components/items';
import { dateOf, formatRelativeDate } from '@/lib/dates';
import type { Note } from '@/db/types';

const FILTERS: { value: NoteFilter; label: string; icon?: any }[] = [
  { value: 'all', label: 'All' },
  { value: 'pinned', label: 'Pinned', icon: 'pin' },
  { value: 'favorites', label: 'Favorites', icon: 'star' },
  { value: 'checklists', label: 'Checklists', icon: 'checkbox' },
];

export default function NotesScreen() {
  const { colors: c } = useApp();
  const cats = useCategoryMap();
  const { width } = useWindowDimensions();
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [category, setCategory] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const { data: categories } = useQuery(listCategories, [], ['categories']);
  const { data } = useQuery(() => listNotes(filter, { categoryId: category, search }), [filter, category, search], ['notes']);
  const colW = (width - space.lg * 2 - space.sm) / 2;
  const left: Note[] = [];
  const right: Note[] = [];
  (data ?? []).forEach((n, i) => (i % 2 === 0 ? left : right).push(n));

  return (
    <View style={{ flex: 1 }}>
      <Screen back title="Notes">
        <Row style={{ backgroundColor: c.surface, borderRadius: radius.pill, paddingHorizontal: 14, borderWidth: 1, borderColor: c.border }}>
          <Ionicons name="search" size={17} color={c.textFaint} />
          <TextInput value={search} onChangeText={setSearch} placeholder="Search notes and checklists" placeholderTextColor={c.textFaint} style={{ flex: 1, paddingVertical: 10, fontSize: 15, color: c.text }} />
          {search ? <IconButton icon="close-circle" size={18} label="Clear search" color={c.textFaint} onPress={() => setSearch('')} /> : null}
        </Row>
        <View style={{ marginTop: space.md }}>
          <ChipRow>
            {FILTERS.map((f) => (
              <Chip small key={f.value} label={f.label} icon={f.icon} selected={filter === f.value} onPress={() => setFilter(f.value)} />
            ))}
            {(categories ?? []).map((cat) => (
              <Chip small key={cat.id} label={cat.name} color={cat.color} selected={category === cat.id} onPress={() => setCategory(category === cat.id ? null : cat.id)} />
            ))}
          </ChipRow>
        </View>
        <Tip id="notes-intro" title="Notes & checklists" body="Long-press a note to pin it. Pinned notes stay at the top and can appear on your Today screen." style={{ marginTop: space.md }} />
        {data && data.length === 0 ? (
          <EmptyState
            icon={search ? 'search' : 'document-text-outline'}
            title={search ? 'No matching notes' : 'No notes yet'}
            body={search ? 'Search looks through titles, text and checklist items.' : 'Capture ideas, lists and anything you want to remember.'}
            action={search ? undefined : 'New note'}
            onAction={() => router.push('/notes/new')}
          />
        ) : (
          <Row style={{ alignItems: 'flex-start', marginTop: space.md }} gap={space.sm}>
            {[left, right].map((col, ci) => (
              <View key={ci} style={{ width: colW, gap: space.sm }}>
                {col.map((n) => (
                  <NoteCard key={n.id} note={n} color={n.category_id ? cats.get(n.category_id)?.color : undefined} />
                ))}
              </View>
            ))}
          </Row>
        )}
      </Screen>
      <Fab onPress={() => router.push('/notes/new')} label="New note" />
    </View>
  );
}

function NoteCard({ note, color }: { note: Note; color?: string }) {
  const c = useApp().colors;
  return (
    <Pressable onPress={() => router.push(`/notes/${note.id}`)} onLongPress={() => setNoteFlag(note.id, 'pinned', !note.pinned)}>
      <Card padding={space.md} style={color ? { borderTopWidth: 3, borderTopColor: color } : undefined}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <T variant="label" numberOfLines={2} style={{ flex: 1 }}>
            {note.title || 'Untitled'}
          </T>
          <Row gap={2}>
            {note.pinned ? <Ionicons name="pin" size={14} color={c.primary} /> : null}
            {note.favorite ? <Ionicons name="star" size={14} color="#D9A42B" /> : null}
          </Row>
        </Row>
        {note.is_checklist ? (
          <Row gap={6} style={{ marginTop: 6 }}>
            <Ionicons name="checkbox-outline" size={14} color={c.textMuted} />
            <T variant="caption" muted>
              {note.item_done}/{note.item_total} done
            </T>
          </Row>
        ) : null}
        {note.body ? (
          <T variant="caption" muted numberOfLines={note.is_checklist ? 2 : 6} style={{ marginTop: 6 }}>
            {note.body}
          </T>
        ) : null}
        <Row style={{ marginTop: 8 }} gap={6}>
          {color ? <Dot color={color} size={6} /> : null}
          <T variant="caption" faint>
            {formatRelativeDate(dateOf(note.updated_at))}
          </T>
        </Row>
      </Card>
    </Pressable>
  );
}
