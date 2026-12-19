import { useEffect, useRef, useState } from 'react';
import { I18nManager, Pressable, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, motion, radius, space } from '@/theme/tokens';
import { useGround } from './glass';
import { GlassLens, hasLens, usePicture } from './glass/GlassLens';
import { tick } from './haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type Segment<T extends string> = { value: T; label: string; icon?: IconName; count?: number; accessibilityLabel?: string };
type Box = { x: number; width: number };

const PAD = space[1];
const ITEM = 40;
const OUT = 22;
/** the open lens, against the pill: as the dock's, in points, so a long option doesn't swell out of the row */
const SWELL = { w: 6, h: 5 };
/** a finger resting this long picks the lens up; a page scrolled from here never opens it */
const HOLD = 90;

/**
 * The website's tab bar (glass-tabs.tsx): the chosen one lies on a pill that slides to the next. Hold or drag and the
 * dock's glass lens swells out of it, glides under the finger and bends the words it passes; let go and it settles.
 * Equal widths by default; `hug` sizes each to its words.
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
  const over = useSharedValue(-1);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const ground = useGround();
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
  const home = box ?? { x: 0, width: 0 };
  const drop = (i: number) => { const o = options[i]; if (o) select(o.value); };

  // the option nearest a point, and the lens brought there: it takes that option's width as it comes to it
  const nearest = (at: number) => {
    'worklet';
    let best = 0;
    places.forEach((p, i) => { if (Math.abs(p.x + p.width / 2 - at) < Math.abs(places[best]!.x + places[best]!.width / 2 - at)) best = i; });
    return best;
  };
  const follow = (at: number, wait = 0) => {
    'worklet';
    const i = nearest(at);
    const w = places[i]!.width;
    const first = Math.min(...places.map((p) => p.x));
    const end = Math.max(...places.map((p) => p.x + p.width));
    over.value = i;
    x.value = withDelay(wait, withSpring(Math.min(Math.max(at - w / 2, first), end - w), motion.spring.drag));
    width.value = withDelay(wait, withSpring(w, motion.spring.slide));
  };

  const pan = usePanGesture({
    enabled: size.width > 0 && !!box, activeOffsetX: [-8, 8], failOffsetY: [-10, 10],
    onBegin: (e) => {
      'worklet';
      over.value = -1;
      if (still) return;
      lens.value = withDelay(HOLD, withSpring(1, motion.spring.press));
      follow(e.x, HOLD);
      over.value = -1;
    },
    onUpdate: (e) => {
      'worklet';
      const was = over.value;
      if (still) over.value = nearest(e.x);
      else follow(e.x);
      if (was >= 0 && was !== over.value) scheduleOnRN(tick);
    },
    onFinalize: (e) => {
      'worklet';
      const i = over.value;
      over.value = -1;
      if (i >= 0 && !e.canceled) {
        x.value = withSpring(places[i]!.x, motion.spring.slide);
        width.value = withSpring(places[i]!.width, motion.spring.slide);
        lens.value = withDelay(120, withSpring(0, motion.spring.press));
        scheduleOnRN(drop, i);
        return;
      }
      // a press is the option's own (it moves the lens there); a page scrolled from here sends the lens home
      x.value = withDelay(60, withSpring(home.x, motion.spring.slide));
      width.value = withDelay(60, withSpring(home.width, motion.spring.slide));
      lens.value = withDelay(60, withSpring(0, motion.spring.press));
    },
  });

  // a picture of the words, for the lens to magnify
  const words = options.map((o) => `${o.label}${o.count ?? ''}`).join();
  const inner = Math.max(size.width - PAD * 2, 0);
  const { ref: inkRef, picture } = usePicture(inner, [value, words, c]);
  const place = useDerivedValue(() => {
    const grow = Math.max(lens.value, 0);
    return { x: x.value - PAD + width.value / 2, y: (size.height - PAD * 2) / 2, w: width.value / 2 + SWELL.w * grow, h: (size.height - PAD * 2) / 2 + SWELL.h * grow };
  });

  const track = night ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
  const pill = useAnimatedStyle(() => ({
    width: width.value,
    // the lens takes the pill's place while it's out
    opacity: hasLens ? 1 - Math.min(Math.max(lens.value * 3, 0), 1) : 1,
    transform: [{ translateX: x.value }, { scaleX: 1 + 0.06 * lens.value }, { scaleY: 1 + 0.18 * lens.value }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false} accessibilityRole="radiogroup" accessibilityLabel={label}
        onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setSize((s) => (s.width === w && s.height === h ? s : { width: w, height: h })); }}
        style={[styles.track, { backgroundColor: track }, hug && styles.hug, style]}
      >
        {!!box && (
          <Animated.View pointerEvents="none" style={[styles.lens, I18nManager.isRTL ? { right: 0 } : { left: 0 }, pill]}>
            <View style={[StyleSheet.absoluteFill, styles.round, { backgroundColor: night ? c.lg.highlight : '#FFFFFF', boxShadow: '0px 1px 4px rgba(14,42,40,0.16)' }]} />
            <View style={[StyleSheet.absoluteFill, styles.round, { boxShadow: `inset 0px 1px 1px rgba(255,255,255,${night ? 0.35 : 1}), inset 0px 0px 0px 1px rgba(255,255,255,${night ? 0.14 : 0.6})` }]} />
          </Animated.View>
        )}
        <View ref={inkRef} collapsable={false} style={styles.ink}>
        {options.map((o) => {
          const on = o.value === value;
          const ink = on ? c.ink : c.ink3;
          return (
            <Pressable
              key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }}
              accessibilityLabel={o.accessibilityLabel ?? (o.count === undefined ? o.label : `${o.label}, ${o.count}`)}
              onPress={() => select(o.value)}
              onLayout={(e: LayoutChangeEvent) => {
                const { x: inside, width: w } = e.nativeEvent.layout;
                const left = inside + PAD;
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
        {inner > 0 && !!box && (
          <GlassLens width={inner} height={size.height - PAD * 2} out={OUT} place={place} open={lens} picture={picture} reach={28} ground={ground}
            track={{ box: [-PAD, -PAD, size.width, size.height], color: track }} style={styles.over} />
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: PAD, borderRadius: radius.pill },
  ink: { flexDirection: 'row', gap: space[1], flexGrow: 1, flexShrink: 1 },
  over: { start: PAD - OUT, top: PAD - OUT },
  hug: { alignSelf: 'center' },
  lens: { position: 'absolute', top: space[1], bottom: space[1] },
  round: { borderRadius: radius.pill },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: ITEM, paddingHorizontal: space[3], borderRadius: radius.pill },
  even: { flex: 1 },
  pressed: { opacity: 0.6 },
  label: { fontFamily: fonts.bodySemibold, fontSize: 14, lineHeight: 18, flexShrink: 1 },
  count: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, opacity: 0.65, fontVariant: ['tabular-nums'] },
});
