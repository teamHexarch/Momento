import { type ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, RefreshControl, StyleSheet, Switch, TextInput, useWindowDimensions, View,
  type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, margin, radius, space } from '@/theme/tokens';
import { useBackdropScroll } from './Backdrop';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/** A screen's contents on the page's ground (Page, in Backdrop.tsx): scrolling, pull to refresh */
export function Screen({ children, refreshing, onRefresh, scroll = true, padded = true, style }: {
  children: ReactNode; refreshing?: boolean; onRefresh?: () => void; scroll?: boolean; padded?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const backdrop = useBackdropScroll();
  const pad = padded ? { paddingHorizontal: margin(width), paddingTop: space[4], paddingBottom: space[12] } : null;
  if (!scroll) return <View style={[{ flex: 1 }, pad, style]}>{children}</View>;
  return (
    <Animated.ScrollView
      {...backdrop}
      style={{ flex: 1 }}
      contentContainerStyle={[pad, { gap: space[4] }, style]}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.ink3} colors={[c.tide]} progressBackgroundColor={c.print} /> : undefined}
    >
      {children}
    </Animated.ScrollView>
  );
}

/** A stack screen's own top bar (album, photo, forms): back, title, optional right side */
export function TopBar({ title, onBack, right }: { title?: string; onBack?: () => void; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.topBar, { paddingTop: insets.top + 6 }]}>
      {onBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={10} style={styles.back}>
          <Icon name="back" />
        </Pressable>
      ) : <View style={styles.back} />}
      <Text variant="heading" numberOfLines={1} style={{ flex: 1 }}>{title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>{right}</View>
    </View>
  );
}

/** A raised paper card (the site's "print" surface) */
export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const { c } = useTheme();
  const body = [styles.card, { backgroundColor: c.print, shadowColor: c.shade, borderColor: c.rule }, style];
  if (!onPress) return <View style={body}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [body, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}>
      {children}
    </Pressable>
  );
}

/** A labelled text field */
export function Field({ label, hint, error, style, ...input }: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text variant="small" tone="ink2">{label}</Text>
      <TextInput
        placeholderTextColor={c.ink3}
        accessibilityLabel={label}
        {...input}
        style={[styles.input, { color: c.ink, backgroundColor: c.print, borderColor: error ? c.danger : c.rule }, style]}
      />
      {!!error && <Text variant="caption" tone="danger">{error}</Text>}
      {!error && !!hint && <Text variant="caption" tone="ink3">{hint}</Text>}
    </View>
  );
}

/** A tappable row in a list (settings, menus) */
export function Row({ icon, title, detail, onPress, right, danger }: {
  icon?: IconName; title: string; detail?: string; onPress?: () => void; right?: ReactNode; danger?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} disabled={!onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.paper2 : 'transparent' }]}
    >
      {icon && <Icon name={icon} size={22} color={danger ? c.danger : c.ink2} />}
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" tone={danger ? 'danger' : 'ink'}>{title}</Text>
        {!!detail && <Text variant="small" tone="ink3">{detail}</Text>}
      </View>
      {right ?? (onPress ? <Icon name="forward" size={18} color={c.ink3} /> : null)}
    </Pressable>
  );
}

export function SwitchRow({ title, detail, value, onChange, disabled }: { title: string; detail?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Row title={title} detail={detail} right={
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={title}
        trackColor={{ true: c.tide, false: c.rule }} thumbColor={c.print} />
    } />
  );
}

/** A group of rows on one card, with a small heading */
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={{ gap: space[2] }}>
      {!!title && <Text variant="label" tone="ink3" style={{ marginLeft: space[2] }}>{title}</Text>}
      <Card style={{ paddingVertical: space[1], paddingHorizontal: 0 }}>{children}</Card>
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  const { c } = useTheme();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={c.tide} size="large" />
      {!!label && <Text tone="ink3">{label}</Text>}
    </View>
  );
}

export function Empty({ icon = 'image', title, detail, children }: { icon?: IconName; title: string; detail?: string; children?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={[styles.center, { paddingVertical: space[12] }]}>
      <Icon name={icon} size={40} color={c.ink3} strokeWidth={1.4} />
      <Text variant="heading" style={{ textAlign: 'center' }}>{title}</Text>
      {!!detail && <Text tone="ink3" style={{ textAlign: 'center', maxWidth: 320 }}>{detail}</Text>}
      {children}
    </View>
  );
}

export function Pill({ text, tone = 'ink2', bg }: { text: string; tone?: 'ink2' | 'tide' | 'danger' | 'link'; bg?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: bg ?? c.paper2, alignSelf: 'flex-start' }}>
      <Text variant="caption" tone={tone} style={{ fontFamily: fonts.bodyMedium }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[2], paddingBottom: space[2] },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  card: {
    borderRadius: radius.card, padding: space[5], borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 2,
  },
  input: { minHeight: 48, borderRadius: radius.chip + 4, borderWidth: 1, paddingHorizontal: space[4], fontFamily: fonts.body, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], minHeight: 56, paddingVertical: space[2] },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], padding: space[6] },
});
