import { Alert, Image, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { useQuery } from '@/hooks/useQuery';
import { AREA_SLUGS, listCategories } from '@/db/categories';
import { avatarUri, deleteAvatar, pickAvatar } from '@/lib/avatar';
import { Txt, outlineIcon, useAccents } from './kit';

export function Sidebar({ width }: { width: number }) {
  const { settings, update, colors: c } = useApp();
  const a = useAccents();
  const { data: cats } = useQuery(listCategories, [], ['categories']);
  const areas = AREA_SLUGS.flatMap((slug) => (cats ?? []).filter((x) => x.slug === slug));
  const name = settings.userName.trim();
  const photo = avatarUri(settings.avatarFile);
  const wide = width >= 140;
  const avatar = Math.min(wide ? 110 : 74, width - 20);

  const choose = async () => {
    try {
      const file = await pickAvatar();
      if (!file) return;
      const old = settings.avatarFile;
      await update({ avatarFile: file });
      deleteAvatar(old);
    } catch (e: any) {
      Alert.alert('Could not use that photo', e?.message ?? String(e));
    }
  };
  const onAvatar = () => {
    if (!settings.avatarFile) return choose();
    Alert.alert('Profile photo', undefined, [
      { text: 'Choose another', onPress: choose },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const old = settings.avatarFile;
          await update({ avatarFile: null });
          deleteAvatar(old);
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  return (
    <View style={{ width, flex: 1, borderWidth: 1, borderColor: c.border, borderRadius: 14, backgroundColor: c.surface, overflow: 'hidden' }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, padding: 6, paddingTop: 10 }}>
        <Pressable onPress={onAvatar} accessibilityRole="button" accessibilityLabel={photo ? 'Change profile photo' : 'Add a profile photo'} style={{ alignSelf: 'center' }}>
          <View style={{ width: avatar, height: avatar, borderRadius: avatar / 2, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            {photo ? (
              <Image source={{ uri: photo }} resizeMethod="resize" style={{ width: avatar, height: avatar }} />
            ) : name ? (
              <Txt size={avatar * 0.42} color={a.teal}>
                {name[0].toUpperCase()}
              </Txt>
            ) : (
              <Ionicons name="person-outline" size={avatar * 0.42} color={a.teal} />
            )}
          </View>
        </Pressable>
        <Pressable onPress={() => router.push('/settings')} accessibilityLabel="Open settings">
          <Txt size={wide ? 20 : 15} lines={2} style={{ textAlign: 'center', marginTop: 8, marginBottom: 12 }}>
            {name ? `Hi, ${name}!` : 'Hi there!'}
          </Txt>
        </Pressable>

        <NavItem icon="home-outline" label="Today" wide={wide} active />
        {areas.map((x) => (
          <NavItem key={x.id} icon={outlineIcon(x.icon)} label={x.name} wide={wide} onPress={() => router.push(`/area/${x.id}`)} />
        ))}

        <View style={{ flex: 1, minHeight: 16 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4, paddingBottom: 6 }}>
          <Ionicons name="grid" size={wide ? 20 : 15} color={c.text} />
          <Txt size={wide ? 15 : 10.5} weight="700" style={{ letterSpacing: -0.3, lineHeight: wide ? 18 : 12 }}>
            {'Life\nDashboard'}
          </Txt>
        </View>
      </ScrollView>
    </View>
  );
}

function NavItem({ icon, label, onPress, active, wide }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress?: () => void; active?: boolean; wide: boolean }) {
  const c = useApp().colors;
  const a = useAccents();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: wide ? 12 : 5,
        height: 44,
        paddingHorizontal: wide ? 14 : 6,
        marginBottom: 9,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: active ? a.teal : c.border,
        backgroundColor: active ? a.teal + '1A' : 'transparent',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icon} size={wide ? 21 : 16} color={active ? c.text : c.textMuted} />
      <Txt size={wide ? 15 : 11.5} fit color={active ? c.text : c.textMuted} style={{ flex: 1 }}>
        {label}
      </Txt>
    </Pressable>
  );
}
