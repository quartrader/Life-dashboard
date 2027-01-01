/** Building blocks of the home screen: compact type, outlined cards and line icons. */
import React from 'react';
import { Pressable, StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { ACCENTS } from '@/theme/palettes';
import type { MetricId } from '@/db/metrics';

export const GAP = 10;

export function useAccents() {
  return ACCENTS[useApp().dark ? 'dark' : 'light'];
}

/** Text for the dense home cards. Font scaling is capped so columns keep their alignment. */
export function Txt({ size = 13, color, weight = '400', style, children, lines, fit }: { size?: number; color?: string; weight?: TextStyle['fontWeight']; style?: StyleProp<TextStyle>; children: React.ReactNode; lines?: number; /** Shrink slightly instead of cutting the text off. */ fit?: boolean }) {
  const c = useApp().colors;
  return (
    <Text numberOfLines={fit ? 1 : lines} adjustsFontSizeToFit={fit} minimumFontScale={fit ? 0.75 : undefined} maxFontSizeMultiplier={1.25} style={[{ fontSize: size, color: color ?? c.text, fontWeight: weight }, style]}>
      {children}
    </Text>
  );
}

export function HomeCard({ title, right, onTitlePress, children, style }: { title?: string; right?: React.ReactNode; onTitlePress?: () => void; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useApp().colors;
  return (
    <View style={[{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 14, padding: 12, flexGrow: 1 }, style]}>
      {title ? (
        <Pressable
          onPress={onTitlePress}
          disabled={!onTitlePress}
          accessibilityRole={onTitlePress ? 'button' : 'header'}
          style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 }}
        >
          <Txt size={18} weight="500">
            {title}
          </Txt>
          {right}
        </Pressable>
      ) : null}
      {children}
    </View>
  );
}

export function EmptyLine({ text, onPress }: { text: string; onPress: () => void }) {
  const c = useApp().colors;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
      <Ionicons name="add-circle-outline" size={18} color={c.textFaint} />
      <Txt color={c.textMuted} style={{ flex: 1 }}>
        {text}
      </Txt>
    </Pressable>
  );
}

/** The outline version of a stored icon name, when there is one. */
export function outlineIcon(name: string): keyof typeof Ionicons.glyphMap {
  const o = `${name}-outline`;
  return (o in Ionicons.glyphMap ? o : name in Ionicons.glyphMap ? name : 'pricetag-outline') as keyof typeof Ionicons.glyphMap;
}

export function MetricIcon({ id, color, size = 30 }: { id: MetricId; color: string; size?: number }) {
  const p = { stroke: color, strokeWidth: 1.5, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      {id === 'steps' ? (
        <>
          <Path {...p} d="M3 9.5c1.6 1.5 4 1.300 5.200-1.200L9.500 6.500l7.800 8c1.500 1.500 3.300 2.300 5.400 2.800l3.300.8c2 .5 3.300 2 3.300 3.900v1.500H13.500c-2.200 0-3.800-.7-5.300-2.200L3.800 17C2.400 15.500 2 13.500 2.300 11.800z" />
          <Path {...p} d="M3 18.500l4.600 4.900c1.600 1.700 3.400 2.400 5.700 2.400h15.300M12.500 13.200l2.600-1.800M15 15.800l2.600-1.800" />
        </>
      ) : id === 'screen' ? (
        <>
          <Rect {...p} x={8.500} y={2.500} width={15} height={27} rx={3} />
          <Path {...p} d="M14 5.500h4M14 26.500h4" />
        </>
      ) : id === 'weight' ? (
        <>
          <Rect {...p} x={3.500} y={4} width={25} height={25} rx={5} />
          <Path {...p} d="M8.500 15a7.500 7.500 0 0 1 15 0zM16 15l2.200-3.800M11.500 12.300l.7.600M16 9.800v.8" />
        </>
      ) : (
        <>
          <Path {...p} d="M16 10c-2-1.700-4.200-2-6.200-1C6.600 10.500 5 13.700 5.300 17.500 5.700 23 9 29 12.300 29c1.500 0 2.300-.8 3.700-.8s2.200.8 3.700.8C23 29 26.300 23 26.700 17.500 27 13.700 25.400 10.500 22.200 9c-2-1-4.200-.7-6.200 1z" />
          <Path {...p} d="M16 10c0-2 .3-3.500 1.200-4.800M17 6.500c.3-2.500 2.200-4 4.800-4-.2 2.600-2 4.200-4.800 4z" />
          <Circle cx={10.500} cy={14.500} r={0.600} fill={color} />
        </>
      )}
    </Svg>
  );
}
