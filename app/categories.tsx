import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { categoryUsage, createCategory, deleteCategory, listCategories, updateCategory } from '@/db/categories';
import { Button, Card, Fab, Field, Row, Screen, T, Tip, space } from '@/components/ui';
import { ColorPicker, IconPicker, Sheet } from '@/components/pickers';
import { SWATCHES } from '@/theme/palettes';
import type { Category } from '@/db/types';

const CATEGORY_ICONS: any[] = ['person', 'briefcase', 'heart', 'wallet', 'home', 'school', 'people', 'airplane', 'car', 'restaurant', 'fitness', 'happy', 'game-controller', 'paw', 'leaf', 'pricetag'];

export default function CategoriesScreen() {
  const { colors: c } = useApp();
  const { data } = useQuery(listCategories, [], ['categories']);
  const [editing, setEditing] = useState<Partial<Category> | null>(null);

  const save = async () => {
    if (!editing?.name?.trim()) return;
    if (editing.id) await updateCategory(editing.id, editing.name, editing.color!, editing.icon!);
    else await createCategory(editing.name, editing.color!, editing.icon!);
    setEditing(null);
  };

  const remove = async () => {
    if (!editing?.id) return;
    const n = await categoryUsage(editing.id);
    Alert.alert('Delete life area?', n ? `${n} item${n > 1 ? 's' : ''} use this area. They'll be kept without an area.` : 'Nothing uses this area yet.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteCategory(editing.id!);
          setEditing(null);
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen back title="Life areas">
        <Tip id="categories" title="Colors that mean something" body="Life areas color-code tasks, events, habits, goals and notes everywhere in the app." />
        <Card padding={space.md}>
          {(data ?? []).map((cat, i) => (
            <Pressable key={cat.id} onPress={() => setEditing(cat)}>
              <Row gap={space.md} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: cat.color + '26', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={cat.icon as any} size={18} color={cat.color} />
                </View>
                <T variant="label" style={{ flex: 1 }}>
                  {cat.name}
                </T>
                <Ionicons name="chevron-forward" size={18} color={c.textFaint} />
              </Row>
            </Pressable>
          ))}
        </Card>
      </Screen>
      <Fab onPress={() => setEditing({ name: '', color: SWATCHES[0], icon: 'pricetag' })} label="New life area" />
      <Sheet visible={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit life area' : 'New life area'}>
        {editing ? (
          <>
            <Field label="Name" value={editing.name} onChangeText={(name) => setEditing({ ...editing, name })} placeholder="e.g. Travel" />
            <ColorPicker value={editing.color!} onChange={(color) => setEditing({ ...editing, color })} />
            <IconPicker value={editing.icon!} onChange={(icon) => setEditing({ ...editing, icon })} color={editing.color!} icons={CATEGORY_ICONS} />
            <Button title="Save" onPress={save} disabled={!editing.name?.trim()} />
            {editing.id ? <Button title="Delete" variant="danger" onPress={remove} style={{ marginTop: space.sm }} /> : null}
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
