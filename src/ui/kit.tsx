import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../store';
import { radius, space, useColors } from './theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];
export type Tone = 'good' | 'bad' | 'accent' | 'muted' | 'text';

export function Icon({ name, size = 24, color }: { name: IconName; size?: number; color?: string }) {
  const c = useColors();
  return <MaterialCommunityIcons aria-hidden importantForAccessibility="no" name={name} size={size} color={color ?? c.text} />;
}

type TProps = { children: ReactNode; size?: number; bold?: boolean; tone?: Tone; color?: string; style?: StyleProp<TextStyle>; lines?: number };
export function T({ children, size = 16, bold, tone = 'text', color, style, lines }: TProps) {
  const c = useColors();
  return (
    <Text numberOfLines={lines} style={[{ fontSize: size, lineHeight: Math.round(size * 1.4), color: color ?? c[tone], fontWeight: bold ? '700' : '400', textAlign: 'start' }, style]}>
      {children}
    </Text>
  );
}

/** One figure that must stay on one line: it shrinks before it wraps. */
export function Figure({ children, size = 28, color, tone }: { children: ReactNode; size?: number; color?: string; tone?: Tone }) {
  const c = useColors();
  return (
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ fontSize: size, lineHeight: Math.round(size * 1.3), fontWeight: '700', color: color ?? c[tone ?? 'text'], fontVariant: ['tabular-nums'], textAlign: 'start' }}>
      {children}
    </Text>
  );
}

export function Screen({ title, back, action, children, footer }: { title?: string; back?: boolean; action?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { lang } = useApp();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      {title != null && (
        <View style={styles.header}>
          {back && <IconButton name={lang === 'ar' ? 'arrow-right' : 'arrow-left'} label="back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
          <T size={back ? 20 : 28} bold lines={1} style={{ flex: 1 }}>{title}</T>
          {action}
        </View>
      )}
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: space.l, paddingTop: space.s, gap: space.l, paddingBottom: footer ? space.l : (back ? insets.bottom : 0) + 96 }}>
        {children}
      </ScrollView>
      {footer && <View style={{ padding: space.l, paddingBottom: space.l + insets.bottom, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card }}>{footer}</View>}
    </View>
  );
}

export function IconButton({ name, onPress, label, color }: { name: IconName; onPress: () => void; label: string; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
      <Icon name={name} color={color} />
    </Pressable>
  );
}

export function Button({ title, onPress, icon, kind = 'primary', disabled }: { title: string; onPress: () => void; icon?: IconName; kind?: 'primary' | 'soft' | 'danger'; disabled?: boolean }) {
  const c = useColors();
  const [bg, fg] = { primary: [c.primary, c.onPrimary], soft: [c.primarySoft, c.primary], danger: [c.badSoft, c.bad] }[kind];
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} style={({ pressed }) => [styles.button, { backgroundColor: bg, opacity: disabled ? 0.45 : 1 }, pressed && styles.pressed]}>
      {icon && <Icon name={icon} size={22} color={fg} />}
      <T bold size={17} color={fg} style={{ textAlign: 'center', flexShrink: 1 }}>{title}</T>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[{ backgroundColor: c.card, borderRadius: radius.m, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }, style]}>{children}</View>;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 32 }}>
        <T bold size={18} style={{ flex: 1 }}>{title}</T>
        {action}
      </View>
      {children}
    </View>
  );
}

export function LinkText({ title, onPress }: { title: string; onPress: () => void }) {
  const c = useColors();
  return <Pressable onPress={onPress} hitSlop={12} accessibilityRole="button"><T bold color={c.primary}>{title}</T></Pressable>;
}

/** A list line. Rows inside one Card are separated by hairlines. */
export function Line({ icon, title, sub, value, valueSub, tone, onPress, first, badge }: { icon?: IconName; title: string; sub?: string | null; value?: string; valueSub?: string | null; tone?: Tone; onPress?: () => void; first?: boolean; badge?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={({ pressed }) => [styles.line, { borderTopWidth: first ? 0 : 1, borderColor: c.line }, pressed && { backgroundColor: c.sunken }]}>
      {icon && <View style={[styles.lineIcon, { backgroundColor: c.primarySoft }]}><Icon name={icon} size={22} color={c.primary} /></View>}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T bold lines={2}>{title}</T>
        {!!sub && <T size={14} tone="muted" lines={2}>{sub}</T>}
        {!!badge && <T size={14} bold tone="bad">{badge}</T>}
      </View>
      {value != null && (
        <View style={{ alignItems: 'flex-end', maxWidth: '50%' }}>
          <T bold tone={tone} style={{ fontVariant: ['tabular-nums'] }}>{value}</T>
          {!!valueSub && <T size={13} tone="muted">{valueSub}</T>}
        </View>
      )}
    </Pressable>
  );
}

export function Empty({ icon, text, action }: { icon: IconName; text: string; action?: ReactNode }) {
  const c = useColors();
  return (
    <Card style={{ padding: space.xl, alignItems: 'center', gap: space.m }}>
      <Icon name={icon} size={40} color={c.muted} />
      <T tone="muted" style={{ textAlign: 'center' }}>{text}</T>
      {action}
    </Card>
  );
}

export function Chips<V extends string>({ options, value, onChange }: { options: { value: V; label: string }[]; value: V | null; onChange: (v: V) => void }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.chip, { backgroundColor: on ? c.primary : c.card, borderColor: on ? c.primary : c.line }]}>
            <T bold={on} color={on ? c.onPrimary : c.text}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Label/value pairs, such as a calculation shown step by step. */
export function Facts({ rows }: { rows: { label: string; value: string; tone?: Tone; strong?: boolean }[] }) {
  return (
    <View style={{ gap: space.s }}>
      {rows.map((r) => (
        <View key={r.label} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.m }}>
          <T tone={r.strong ? 'text' : 'muted'} bold={r.strong} style={{ flexShrink: 1 }}>{r.label}</T>
          <T bold size={r.strong ? 20 : 16} tone={r.tone} style={{ fontVariant: ['tabular-nums'] }}>{r.value}</T>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.l, paddingVertical: space.s, minHeight: 60 },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  pressed: { opacity: 0.7 },
  button: { minHeight: 54, borderRadius: radius.m, paddingHorizontal: space.l, paddingVertical: space.s, flexDirection: 'row', gap: space.s, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m, minHeight: 64 },
  lineIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.l, borderRadius: 22, borderWidth: 1 },
});
