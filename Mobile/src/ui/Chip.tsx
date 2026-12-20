import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, pillCorner, space } from '@/theme/tokens';
import { tick } from './haptics';
import { railStyle } from './glass/lens';
import { Text } from './Text';

/** One of a few choices that wrap over lines: the glass of the sliding bars, the chosen one in their pill */
export function Chip({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon?: string }) {
  const { c } = useTheme();
  const look = on ? { backgroundColor: c.lg.selected.fill, backgroundImage: c.lg.selected.sheen, boxShadow: c.lg.selected.rim } : railStyle(c);
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} hitSlop={4}
      onPress={() => { tick(); onPress(); }} style={({ pressed }) => [styles.chip, look, pressed && styles.pressed]}>
      {!!icon && <Text style={styles.icon}>{icon}</Text>}
      <Text style={[styles.label, { color: c.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** Words or a button on a photograph: dark frosted glass with white on it, readable over any picture */
export const ON_PHOTO = {
  backgroundImage: 'linear-gradient(180deg, rgba(40,66,72,0.72), rgba(8,24,30,0.76))',
  boxShadow: 'inset 0px 0px 0px 1px rgba(255,255,255,0.34), inset 0px 1px 0px rgba(255,255,255,0.26)',
} as const;

export function PhotoTag({ text, dot, children, style }: { text: string; dot?: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.tag, ON_PHOTO, style]}>
      {!!dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
      {children}
      <Text numberOfLines={1} style={styles.tagText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: space[4], borderRadius: pillCorner(38) },
  pressed: { opacity: 0.7 },
  icon: { fontSize: 15, lineHeight: 20 },
  label: { fontFamily: fonts.bodySemibold, fontSize: 14, lineHeight: 18 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 10, borderRadius: pillCorner(28), maxWidth: '100%' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  tagText: { color: '#FFFFFF', fontFamily: fonts.bodySemibold, fontSize: 12, lineHeight: 16, flexShrink: 1 },
});
