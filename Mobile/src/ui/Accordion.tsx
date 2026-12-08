import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, motion, radius, space } from '@/theme/tokens';
import { GlassSurface } from './glass';
import { tick } from './haptics';
import { Text } from './Text';

export type AccordionItem = { key: string; title: string; body?: string; content?: ReactNode };

/**
 * Questions and answers, one open at a time; the plus turns into a minus. `pills` (default): the website's glass pills
 * that each open into a card. `rows`: a plain divided list, to put inside a Card with no side padding.
 * Uncontrolled unless `value` is given (the open item's key, or null).
 */
export function Accordion({ items, variant = 'pills', value, onChange, style }: {
  items: AccordionItem[]; variant?: 'pills' | 'rows'; value?: string | null; onChange?: (key: string | null) => void; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const [own, setOwn] = useState<string | null>(null);
  const open = value === undefined ? own : value;
  const press = (key: string) => {
    const next = key === open ? null : key;
    tick();
    setOwn(next);
    onChange?.(next);
  };
  return (
    <View style={[variant === 'pills' && { gap: space[3] }, style]}>
      {items.map((item, i) => {
        const one = <Item item={item} open={item.key === open} onPress={() => press(item.key)} />;
        return variant === 'pills' ? (
          <GlassSurface key={item.key} variant="card" radius={radius.card}>{one}</GlassSurface>
        ) : (
          <View key={item.key}>
            {i > 0 && <View style={[styles.line, { backgroundColor: c.scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(20,51,46,0.09)' }]} />}
            {one}
          </View>
        );
      })}
    </View>
  );
}

function Item({ item, open, onPress }: { item: AccordionItem; open: boolean; onPress: () => void }) {
  const { c, still } = useTheme();
  const [height, setHeight] = useState(0);
  const p = useSharedValue(open ? 1 : 0);
  const mounted = useRef(false);

  useEffect(() => {
    const to = open ? 1 : 0;
    if (!mounted.current || still) { mounted.current = true; p.value = to; return; }
    p.value = withTiming(to, { duration: 500, easing: Easing.bezier(0.2, 0.8, 0.2, 1) });
  }, [open, still]);
  const turn = useSharedValue(open ? 0 : 90);
  useEffect(() => {
    turn.value = still ? (open ? 0 : 90) : withTiming(open ? 0 : 90, { duration: 400, easing: Easing.bezier(...motion.ease.spring) });
  }, [open, still]);

  const answer = useAnimatedStyle(() => ({ height: height * p.value, opacity: p.value }));
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onPress} style={({ pressed }) => [styles.head, pressed && styles.pressed]}>
        <Text style={styles.question}>{item.title}</Text>
        <View style={[styles.disc, { backgroundColor: c.track, boxShadow: `inset 0px 1px 1px rgba(255,255,255,${c.scheme === 'dark' ? 0.2 : 0.9})` }]}>
          <View style={[styles.bar, { backgroundColor: c.ink }]} />
          <Animated.View style={[styles.bar, { backgroundColor: c.ink }, upright]} />
        </View>
      </Pressable>
      <Animated.View style={[styles.clip, answer]} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
        <View style={styles.answer} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
          {!!item.body && <Text tone="ink2" style={styles.text}>{item.body}</Text>}
          {item.content}
        </View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  line: { height: 1, marginHorizontal: space[5] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[4], minHeight: 56, paddingVertical: space[3], paddingStart: space[5], paddingEnd: space[3] },
  pressed: { opacity: 0.6 },
  question: { flex: 1, fontFamily: fonts.bodySemibold, fontSize: 17, lineHeight: 23, letterSpacing: -0.17 },
  disc: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', width: 12, height: 2, borderRadius: 1 },
  clip: { overflow: 'hidden' },
  answer: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: space[5], paddingBottom: space[5], gap: space[2] },
  text: { fontSize: 16, lineHeight: 26 },
});
