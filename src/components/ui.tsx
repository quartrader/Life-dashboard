/**
 * Core UI kit. Calm, rounded, generous spacing; every component reads colors
 * from the active theme so all palettes and dark mode work everywhere.
 */
import React, { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
  Switch as RNSwitch,
  RefreshControlProps,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useApp, useColors } from '@/theme/AppProvider';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 };

export function haptic(kind: 'light' | 'success' | 'warning' = 'light') {
  if (kind === 'light') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  else Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
}

// ---------- Typography ----------

type TVariant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'overline';
const tStyles: Record<TVariant, TextStyle> = {
  display: { fontSize: 30, fontWeight: '700', letterSpacing: -0.6 },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.4 },
  heading: { fontSize: 17, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 15, lineHeight: 21 },
  label: { fontSize: 14, fontWeight: '500' },
  caption: { fontSize: 12.5, lineHeight: 17 },
  overline: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
};

export function T({
  variant = 'body',
  muted,
  faint,
  color,
  style,
  children,
  numberOfLines,
  center,
}: {
  variant?: TVariant;
  muted?: boolean;
  faint?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  numberOfLines?: number;
  center?: boolean;
}) {
  const c = useColors();
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[tStyles[variant], { color: color ?? (faint ? c.textFaint : muted ? c.textMuted : c.text) }, center && { textAlign: 'center' }, style]}
    >
      {children}
    </Text>
  );
}

// ---------- Layout ----------

export function Screen({
  title,
  subtitle,
  back,
  right,
  children,
  scroll = true,
  padded = true,
  refreshControl,
  footer,
  large,
}: {
  title?: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  footer?: ReactNode;
  large?: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const header =
    title || back || right ? (
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 4 }}>
          {back && <IconButton icon="chevron-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} label="Back" />}
          <View style={{ flex: 1, paddingLeft: back ? 0 : 4 }}>
            {title ? (
              <T variant={large ? 'display' : 'title'} numberOfLines={1}>
                {title}
              </T>
            ) : null}
            {subtitle ? (
              <T variant="caption" muted numberOfLines={1}>
                {subtitle}
              </T>
            ) : null}
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{right}</View>
      </View>
    ) : (
      <View style={{ height: insets.top }} />
    );
  const content = <View style={[padded && { paddingHorizontal: space.lg }, { paddingBottom: 120 }]}>{children}</View>;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {header}
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" refreshControl={refreshControl} contentContainerStyle={{ paddingTop: space.sm }}>
          {content}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{children}</View>
      )}
      {footer}
    </View>
  );
}

export function Card({
  children,
  style,
  onPress,
  tint,
  padding = space.lg,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  tint?: string;
  padding?: number;
}) {
  const c = useColors();
  const { dark } = useApp();
  const base: ViewStyle = {
    backgroundColor: tint ?? c.surface,
    borderRadius: radius.lg,
    padding,
    borderWidth: dark ? 1 : 0,
    borderColor: c.border,
    ...(dark ? {} : { shadowColor: '#1d2a24', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 3 }, elevation: 1 }),
  };
  if (onPress)
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.85, transform: [{ scale: 0.995 }] }, style]}>
        {children}
      </Pressable>
    );
  return <View style={[base, style]}>{children}</View>;
}

export function Row({ children, style, gap = space.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Spacer({ h = space.lg }: { h?: number }) {
  return <View style={{ height: h }} />;
}

export function SectionHeader({ title, action, onAction, style }: { title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <Row style={[{ justifyContent: 'space-between', marginTop: space.xl, marginBottom: space.sm, paddingHorizontal: 2 }, style]}>
      <T variant="overline" muted>
        {title}
      </T>
      {action ? (
        <Pressable onPress={onAction} hitSlop={10}>
          <T variant="label" color={c.primary}>
            {action}
          </T>
        </Pressable>
      ) : null}
    </Row>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const c = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: inset }} />;
}

// ---------- Controls ----------

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  style,
  small,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const c = useColors();
  const bg = variant === 'primary' ? c.primary : variant === 'secondary' ? c.primarySoft : variant === 'danger' ? c.dangerSoft : 'transparent';
  const fg = variant === 'primary' ? c.onPrimary : variant === 'danger' ? c.danger : c.primary;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderRadius: radius.pill,
          paddingVertical: small ? 8 : 14,
          paddingHorizontal: small ? 14 : 20,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} size="small" /> : icon ? <Ionicons name={icon} size={small ? 16 : 18} color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: '600', fontSize: small ? 14 : 15.5 }}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  color,
  size = 22,
  bg,
  style,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  color?: string;
  size?: number;
  bg?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, opacity: pressed ? 0.6 : 1 },
        style,
      ]}
    >
      <Ionicons name={icon} size={size} color={color ?? c.text} />
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  style,
  inputStyle,
  ...props
}: TextInputProps & { label?: string; hint?: string; style?: StyleProp<ViewStyle>; inputStyle?: StyleProp<TextStyle> }) {
  const c = useColors();
  return (
    <View style={[{ marginBottom: space.md }, style]}>
      {label ? (
        <T variant="overline" muted style={{ marginBottom: 6, marginLeft: 2 }}>
          {label}
        </T>
      ) : null}
      <TextInput
        placeholderTextColor={c.textFaint}
        {...props}
        style={[
          {
            backgroundColor: c.surface,
            borderRadius: radius.md,
            paddingHorizontal: 14,
            paddingVertical: props.multiline ? 12 : 12,
            fontSize: 16,
            color: c.text,
            borderWidth: 1,
            borderColor: c.border,
            minHeight: props.multiline ? 96 : undefined,
            textAlignVertical: props.multiline ? 'top' : 'center',
          },
          inputStyle,
        ]}
      />
      {hint ? (
        <T variant="caption" faint style={{ marginTop: 4, marginLeft: 2 }}>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  color,
  icon,
  small,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
  icon?: IconName;
  small?: boolean;
}) {
  const c = useColors();
  const accent = color ?? c.primary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: small ? 10 : 14,
        paddingVertical: small ? 5 : 8,
        borderRadius: radius.pill,
        backgroundColor: selected ? accent : c.surface,
        borderWidth: 1,
        borderColor: selected ? accent : c.border,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      {color && !selected ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} /> : null}
      {icon ? <Ionicons name={icon} size={14} color={selected ? '#fff' : c.textMuted} /> : null}
      <Text style={{ color: selected ? '#fff' : c.text, fontSize: small ? 13 : 14, fontWeight: '500' }}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  if (!scroll) return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
      {children}
    </ScrollView>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  return (
    <View style={[{ flexDirection: 'row', backgroundColor: c.surfaceAlt, borderRadius: radius.pill, padding: 3 }, style]}>
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: sel }}
            style={{
              flex: 1,
              paddingVertical: 8,
              alignItems: 'center',
              borderRadius: radius.pill,
              backgroundColor: sel ? c.surface : 'transparent',
            }}
          >
            <Text style={{ color: sel ? c.text : c.textMuted, fontWeight: sel ? '600' : '500', fontSize: 13.5 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Check({ checked, onPress, color, size = 24, label }: { checked: boolean; onPress: () => void; color?: string; size?: number; label?: string }) {
  const c = useColors();
  const accent = color ?? c.primary;
  return (
    <Pressable
      onPress={() => {
        haptic(checked ? 'light' : 'success');
        onPress();
      }}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: checked ? accent : c.textFaint,
        backgroundColor: checked ? accent : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {checked ? <Ionicons name="checkmark" size={size * 0.62} color="#fff" /> : null}
    </Pressable>
  );
}

export function Toggle({ value, onChange, label, sub, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; sub?: string; disabled?: boolean }) {
  const c = useColors();
  return (
    <Row style={{ paddingVertical: 10, justifyContent: 'space-between' }}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <T variant="label">{label}</T>
        {sub ? (
          <T variant="caption" muted>
            {sub}
          </T>
        ) : null}
      </View>
      <RNSwitch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: c.primary, false: c.surfaceAlt }}
        thumbColor="#fff"
      />
    </Row>
  );
}

export function ListRow({
  icon,
  iconColor,
  title,
  subtitle,
  right,
  onPress,
  chevron = true,
  danger,
}: {
  icon?: IconName;
  iconColor?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  danger?: boolean;
}) {
  const c = useColors();
  const tint = danger ? c.danger : iconColor ?? c.primary;
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <Row style={{ paddingVertical: 12 }} gap={space.md}>
        {icon ? (
          <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: tint + '22', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={icon} size={19} color={tint} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <T variant="label" color={danger ? c.danger : undefined}>
            {title}
          </T>
          {subtitle ? (
            <T variant="caption" muted numberOfLines={2}>
              {subtitle}
            </T>
          ) : null}
        </View>
        {right}
        {onPress && chevron ? <Ionicons name="chevron-forward" size={18} color={c.textFaint} /> : null}
      </Row>
    </Pressable>
  );
}

export function EmptyState({ icon, title, body, action, onAction }: { icon: IconName; title: string; body: string; action?: string; onAction?: () => void }) {
  const c = useColors();
  return (
    <View style={{ alignItems: 'center', paddingVertical: space.xxl, paddingHorizontal: space.xl }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: space.lg }}>
        <Ionicons name={icon} size={32} color={c.primary} />
      </View>
      <T variant="heading" center>
        {title}
      </T>
      <T muted center style={{ marginTop: 6, maxWidth: 300 }}>
        {body}
      </T>
      {action && onAction ? <Button title={action} onPress={onAction} style={{ marginTop: space.lg }} icon="add" /> : null}
    </View>
  );
}

/** A one-time helpful tip; dismissal is remembered in settings. */
export function Tip({ id, title, body, style }: { id: string; title: string; body: string; style?: StyleProp<ViewStyle> }) {
  const { settings, update, colors: c } = useApp();
  if (settings.tipsDismissed.includes(id)) return null;
  return (
    <View style={[{ backgroundColor: c.primarySoft, borderRadius: radius.md, padding: space.md, flexDirection: 'row', gap: 10, marginBottom: space.md }, style]}>
      <Ionicons name="bulb-outline" size={20} color={c.primary} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <T variant="label">{title}</T>
        <T variant="caption" muted style={{ marginTop: 2 }}>
          {body}
        </T>
      </View>
      <IconButton icon="close" size={18} label="Dismiss tip" color={c.textMuted} onPress={() => update({ tipsDismissed: [...settings.tipsDismissed, id] })} style={{ width: 28, height: 28 }} />
    </View>
  );
}

export function Fab({ onPress, icon = 'add', label = 'Add' }: { onPress: () => void; icon?: IconName; label?: string }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        haptic();
        onPress();
      }}
      accessibilityLabel={label}
      accessibilityRole="button"
      style={({ pressed }) => ({
        position: 'absolute',
        right: 20,
        bottom: 20,
        width: 58,
        height: 58,
        borderRadius: 29,
        backgroundColor: c.primary,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 6,
        shadowColor: '#000',
        shadowOpacity: 0.18,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <Ionicons name={icon} size={28} color={c.onPrimary} />
    </Pressable>
  );
}

export function ProgressBar({ value, color, height = 6, track }: { value: number; color?: string; height?: number; track?: string }) {
  const c = useColors();
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track ?? c.surfaceAlt, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height, borderRadius: height, backgroundColor: color ?? c.primary }} />
    </View>
  );
}

export function Badge({ label, color, bg }: { label: string; color?: string; bg?: string }) {
  const c = useColors();
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: bg ?? c.surfaceAlt }}>
      <Text style={{ fontSize: 11.5, fontWeight: '600', color: color ?? c.textMuted }}>{label}</Text>
    </View>
  );
}

export function Dot({ color, size = 8 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}

export function ProLock({ feature, compact }: { feature: string; compact?: boolean }) {
  const c = useColors();
  return (
    <Card tint={c.primarySoft} onPress={() => router.push('/pro')} style={{ marginVertical: space.sm }}>
      <Row>
        <Ionicons name="sparkles" size={18} color={c.primary} />
        <View style={{ flex: 1 }}>
          <T variant="label">{feature}</T>
          {!compact ? (
            <T variant="caption" muted>
              Available with Life Dashboard Pro, a one-time upgrade.
            </T>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.primary} />
      </Row>
    </Card>
  );
}

export function Loading() {
  const c = useColors();
  return (
    <View style={{ padding: space.xxl, alignItems: 'center' }}>
      <ActivityIndicator color={c.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, paddingBottom: space.sm },
});
