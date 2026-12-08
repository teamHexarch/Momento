import { useEffect, useRef, useState } from 'react';
import { I18nManager, Pressable, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, motion, radius, space } from '@/theme/tokens';
import { tick } from './haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type Segment<T extends string> = { value: T; label: string; icon?: IconName; count?: number; accessibilityLabel?: string };
type Box = { x: number; width: number };

/**
 * The website's tab bar (glass-tabs.tsx): the chosen one lies on a pill that slides to the next as a swelling lens,
 * and can be dragged along. Equal widths by default; `hug` sizes each to its words.
 */
export function Segmented<T extends string>({ options, value, onChange, label, hug, style }: {
  options: readonly Segment<T>[]; value: T | null; onChange: (v: T) => void;
  /** what the group chooses, for screen readers */
  label: string; hug?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { c, still } = useTheme();
  const night = c.scheme === 'dark';
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const at = options.findIndex((o) => o.value === value);
  const box = at >= 0 ? boxes[options[at].value] : undefined;
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const lens = useSharedValue(0);
  const grab = useSharedValue(0);
  const shown = useRef<number | null>(null);

  // `x` is measured from the left, also right to left, so the lens is pinned to the left in both
  const places = options.map((o) => boxes[o.value] ?? { x: 0, width: 0 });

  const settle = () => {
    if (!box) return;
    // slide only when the choice changed; a new layout (rotation, language) just places it
    if (still || shown.current === null || shown.current === at) { x.value = box.x; width.value = box.width; }
    else {
      x.value = withSpring(box.x, motion.spring.slide);
      width.value = withSpring(box.width, motion.spring.slide);
      lens.value = withSequence(withTiming(1, { duration: 120 }), withDelay(100, withSpring(0, motion.spring.press)));
    }
    shown.current = at;
  };
  useEffect(settle, [at, box?.x, box?.width, still]);

  const select = (v: T) => { if (v !== value) { tick(); onChange(v); } };
  const drop = (i: number) => {
    const o = options[i];
    if (o && o.value !== value) select(o.value);
    else if (box) x.value = withSpring(box.x, motion.spring.slide);
  };

  const pan = usePanGesture({
    activeOffsetX: [-8, 8], failOffsetY: [-10, 10],
    onActivate: () => { 'worklet'; grab.value = width.value; if (!still) lens.value = withSpring(1, motion.spring.press); },
    onUpdate: (e) => {
      'worklet';
      const first = Math.min(...places.map((p) => p.x));
      const end = Math.max(...places.map((p) => p.x + p.width));
      x.value = withSpring(Math.min(Math.max(e.x - grab.value / 2, first), end - grab.value), motion.spring.drag);
    },
    onDeactivate: (e) => {
      'worklet';
      lens.value = withSpring(0, motion.spring.press);
      let best = 0;
      places.forEach((p, i) => { if (Math.abs(p.x + p.width / 2 - e.x) < Math.abs(places[best].x + places[best].width / 2 - e.x)) best = i; });
      scheduleOnRN(drop, best);
    },
  });

  const pill = useAnimatedStyle(() => ({
    width: width.value,
    transform: [{ translateX: x.value }, { scaleX: 1 + 0.06 * lens.value }, { scaleY: 1 + 0.18 * lens.value }],
  }));
  const rest = useAnimatedStyle(() => ({ opacity: 1 - 0.65 * Math.min(Math.max(lens.value, 0), 1) }));

  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false} accessibilityRole="radiogroup" accessibilityLabel={label}
        style={[styles.track, { backgroundColor: night ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)' }, hug && styles.hug, style]}
      >
        {!!box && (
          <Animated.View pointerEvents="none" style={[styles.lens, I18nManager.isRTL ? { right: 0 } : { left: 0 }, pill]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.round, { backgroundColor: night ? c.lg.highlight : '#FFFFFF', boxShadow: '0px 1px 4px rgba(14,42,40,0.16)' }, rest]} />
            <View style={[StyleSheet.absoluteFill, styles.round, { boxShadow: `inset 0px 1px 1px rgba(255,255,255,${night ? 0.35 : 1}), inset 0px 0px 0px 1px rgba(255,255,255,${night ? 0.14 : 0.6})` }]} />
          </Animated.View>
        )}
        {options.map((o) => {
          const on = o.value === value;
          const ink = on ? c.ink : c.ink3;
          return (
            <Pressable
              key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }}
              accessibilityLabel={o.accessibilityLabel ?? (o.count === undefined ? o.label : `${o.label}, ${o.count}`)}
              onPress={() => select(o.value)}
              onLayout={(e: LayoutChangeEvent) => {
                const { x: left, width: w } = e.nativeEvent.layout;
                setBoxes((b) => (b[o.value]?.x === left && b[o.value]?.width === w ? b : { ...b, [o.value]: { x: left, width: w } }));
              }}
              style={({ pressed }) => [styles.item, !hug && styles.even, pressed && !on && styles.pressed]}
            >
              {o.icon && <Icon name={o.icon} size={16} color={ink} strokeWidth={2} />}
              <Text numberOfLines={1} style={[styles.label, { color: ink }]}>{o.label}</Text>
              {o.count !== undefined && <Text style={[styles.count, { color: ink }]}>{o.count}</Text>}
            </Pressable>
          );
        })}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: space[1], gap: space[1], borderRadius: radius.pill },
  hug: { alignSelf: 'center' },
  lens: { position: 'absolute', top: space[1], bottom: space[1] },
  round: { borderRadius: radius.pill },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, paddingHorizontal: space[3], borderRadius: radius.pill },
  even: { flex: 1 },
  pressed: { opacity: 0.6 },
  label: { fontFamily: fonts.bodySemibold, fontSize: 14, lineHeight: 18, flexShrink: 1 },
  count: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, opacity: 0.65, fontVariant: ['tabular-nums'] },
});
