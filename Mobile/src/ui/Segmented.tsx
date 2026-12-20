import { useEffect, useRef, useState } from 'react';
import { I18nManager, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, GestureStateManager, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, motion, pillCorner, radius, space } from '@/theme/tokens';
import { useGround } from './glass';
import { GlassLens, hasLens, usePicture } from './glass/GlassLens';
import { dragIntent, LAND, widthAt } from './glass/drag';
import { railStyle, TRAVEL } from './glass/lens';
import { tick } from './haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useLanding } from './useLanding';

export type Segment<T extends string> = { value: T; label: string; icon?: IconName; count?: number; accessibilityLabel?: string };
type Box = { x: number; width: number };

const PAD = space[1];
const ITEM = 40;
/** room round the row for the lens and its shadow */
const OUT = 26;

/**
 * The website's tab bar (glass-tabs.tsx): the chosen one lies on a pill that slides to the next. Touched, it is the
 * bottom bar (TabBar): the glass lens swells out of the pill, glides under the finger and bends the words it passes;
 * let go and it settles there. Equal widths by default; `hug` sizes each to its words, sharing any room left over.
 */
export function Segmented<T extends string>({ options, value, onChange, label, hug, style }: {
  options: readonly Segment<T>[]; value: T | null; onChange: (v: T) => void;
  /** what the group chooses, for screen readers */
  label: string; hug?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { c, still } = useTheme();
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

  // the choice the finger has just made: the lens is on its way there already
  const taken = useRef(-1);
  const settle = () => {
    if (!box) return;
    // slide only when the choice changed; a new layout (rotation, language) just places it
    if (still || shown.current === null || shown.current === at) { x.value = box.x; width.value = box.width; }
    else if (taken.current !== at) {
      x.value = withSpring(box.x, motion.spring.lensSlide);
      width.value = withSpring(box.width, motion.spring.lensSlide);
      lens.value = withSequence(withTiming(1, { duration: 120 }), withDelay(LAND - 120, withSpring(0, motion.spring.lensOpen)));
    }
    taken.current = -1;
    shown.current = at;
  };
  useEffect(settle, [at, box?.x, box?.width, still]);

  const select = (v: T) => { if (v !== value) { tick(); onChange(v); } };
  const home = box ?? { x: 0, width: 0 };
  const { land, cancel } = useLanding();
  const drop = (i: number) => {
    const o = options[i];
    if (!o) return;
    if (o.value === value) { cancel(); return; }
    tick();
    land(() => { taken.current = i; onChange(o.value); }, still ? 0 : LAND);
  };

  // the option nearest a point, and the lens brought there: it takes that option's width as it comes to it
  const nearest = (at: number) => {
    'worklet';
    let best = 0;
    places.forEach((p, i) => { if (Math.abs(p.x + p.width / 2 - at) < Math.abs(places[best]!.x + places[best]!.width / 2 - at)) best = i; });
    return best;
  };
  const follow = (at: number) => {
    'worklet';
    const mids = places.map((p) => p.x + p.width / 2);
    const mid = Math.min(Math.max(at, Math.min(...mids)), Math.max(...mids));
    const w = widthAt(mid, places);
    x.value = withSpring(mid - w / 2, motion.spring.lensFollow);
    width.value = withSpring(w, motion.spring.lensFollow);
  };

  // The bottom bar's gesture, on a page that scrolls: the glass swells out of the chosen one and comes to the finger as
  // it lands, and is the finger's from the first step sideways (dragIntent). Lifted, it rests on the option under it
  const from = useSharedValue({ x: 0, y: 0, at: 0 });
  const doing = useSharedValue<'touch' | 'slide' | 'lifted'>('touch');
  const pan = usePanGesture({
    enabled: size.width > 0 && !!box, manualActivation: true, maxPointers: 1,
    onTouchesDown: (e) => {
      'worklet';
      const p = e.allTouches[0];
      if (p && e.numberOfTouches === 1) from.value = { x: p.absoluteX, y: p.absoluteY, at: performance.now() };
    },
    onBegin: (e) => {
      'worklet';
      doing.value = 'touch';
      over.value = nearest(e.x);
      if (still) return;
      lens.value = withSpring(1, motion.spring.lensOpen);
      follow(e.x);
    },
    onTouchesMove: (e) => {
      'worklet';
      const p = e.allTouches[0];
      if (!p || doing.value !== 'touch') return;
      const what = dragIntent(p.absoluteX - from.value.x, p.absoluteY - from.value.y, performance.now() - from.value.at);
      if (what === 'slide') { doing.value = 'slide'; GestureStateManager.activate(e.handlerTag); }
      else if (what === 'scroll') GestureStateManager.fail(e.handlerTag);
    },
    onTouchesUp: (e) => {
      'worklet';
      // where it lifts counts: a flick's last stretch comes with no move of its own
      const p = e.changedTouches[0];
      if (p && over.value >= 0) over.value = nearest(p.x);
      if (doing.value === 'touch') doing.value = 'lifted';
    },
    onUpdate: (e) => {
      'worklet';
      const i = nearest(e.x);
      if (i !== over.value) scheduleOnRN(tick);
      over.value = i;
      if (!still) follow(e.x);
    },
    onFinalize: () => {
      'worklet';
      const i = over.value;
      over.value = -1;
      // a page scrolled from here sends the glass home
      const to = doing.value === 'touch' || i < 0 ? home : places[i]!;
      if (!still) {
        x.value = withSpring(to.x, motion.spring.lensSlide);
        width.value = withSpring(to.width, motion.spring.lensSlide);
      }
      lens.value = withDelay(doing.value === 'touch' ? 0 : LAND, withSpring(0, motion.spring.lensOpen));
      if (doing.value !== 'touch' && i >= 0) scheduleOnRN(drop, i);
    },
  });

  // a picture of the words, for the lens to magnify
  const words = options.map((o) => `${o.label}${o.count ?? ''}`).join();
  const inner = Math.max(size.width - PAD * 2, 0);
  // words too wide for the bar (large text, a long language) all get smaller together, rather than spill out of it
  const { fontScale } = useWindowDimensions();
  const [fit, setFit] = useState(1);
  useEffect(() => setFit(1), [words, inner, fontScale]);
  useEffect(() => {
    if (!hug || fit < 1 || inner <= 0 || options.some((o) => !boxes[o.value])) return;
    const gaps = space[1] * (options.length - 1);
    const total = options.reduce((sum, o) => sum + boxes[o.value]!.width, gaps);
    if (total > inner + 1) setFit(Math.max(0.6, ((inner - gaps) / (total - gaps)) * 0.99));
  }, [boxes, hug, fit, inner, words, fontScale]);
  const { ref: inkRef, picture } = usePicture(inner, [words, c, fit]);
  const place = useDerivedValue(() => {
    const grow = Math.max(lens.value, 0);
    return { x: x.value - PAD + width.value / 2, y: (size.height - PAD * 2) / 2, w: (width.value / 2) * (1 + TRAVEL.w * grow), h: ((size.height - PAD * 2) / 2) * (1 + TRAVEL.h * grow) };
  });

  const pill = useAnimatedStyle(() => ({
    width: width.value,
    // the lens takes the pill's place while it's out
    opacity: hasLens ? 1 - Math.min(Math.max((lens.value - 0.2) * 4, 0), 1) : 1,
    // and does the swelling: the pill only slides
    transform: hasLens ? [{ translateX: x.value }] : [{ translateX: x.value }, { scaleX: 1 + TRAVEL.w * lens.value }, { scaleY: 1 + TRAVEL.h * lens.value }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false} accessibilityRole="radiogroup" accessibilityLabel={label}
        onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setSize((s) => (s.width === w && s.height === h ? s : { width: w, height: h })); }}
        style={[styles.track, railStyle(c), hug && styles.hug, style]}
      >
        {!!box && (
          <Animated.View pointerEvents="none" style={[styles.lens, I18nManager.isRTL ? { right: 0 } : { left: 0 }, pill]}>
            <View style={[StyleSheet.absoluteFill, styles.round, { backgroundColor: c.lg.selected.fill, backgroundImage: c.lg.selected.sheen, boxShadow: c.lg.selected.rim }]} />
          </Animated.View>
        )}
        <View ref={inkRef} collapsable={false} style={styles.ink}>
        {options.map((o) => {
          const on = o.value === value;
          // full-strength words, as the site's: the pill says which is chosen
          const ink = c.ink;
          return (
            // touches go to the row's gesture; a screen reader still chooses each on its own
            <View
              key={o.value} accessible accessibilityRole="radio" accessibilityState={{ checked: on }}
              accessibilityLabel={o.accessibilityLabel ?? (o.count === undefined ? o.label : `${o.label}, ${o.count}`)}
              accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => select(o.value)}
              onLayout={(e: LayoutChangeEvent) => {
                const { x: inside, width: w } = e.nativeEvent.layout;
                const left = inside + PAD;
                setBoxes((b) => (b[o.value]?.x === left && b[o.value]?.width === w ? b : { ...b, [o.value]: { x: left, width: w } }));
              }}
              style={[styles.item, hug ? styles.share : styles.even, fit < 1 && { paddingHorizontal: space[3] * fit }]}
            >
              {o.icon && <Icon name={o.icon} size={16} color={ink} strokeWidth={2} />}
              <Text numberOfLines={1} adjustsFontSizeToFit={!hug && fontScale > 1} minimumFontScale={0.75} style={[styles.label, { color: ink }, fit < 1 && { fontSize: 14 * fit }]}>{o.label}</Text>
              {o.count !== undefined && <Text style={[styles.count, { color: ink }]}>{o.count}</Text>}
            </View>
          );
        })}
        </View>
        {inner > 0 && !!box && (
          <GlassLens width={inner} height={size.height - PAD * 2} out={OUT} place={place} open={lens} picture={picture} ground={ground}
            track={{ box: [-PAD, -PAD, size.width, size.height] }} style={styles.over} />
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: PAD, borderRadius: pillCorner(ITEM + PAD * 2) },
  ink: { flexDirection: 'row', gap: space[1], flexGrow: 1, flexShrink: 1 },
  over: { start: PAD - OUT, top: PAD - OUT },
  hug: { alignSelf: 'center' },
  lens: { position: 'absolute', top: space[1], bottom: space[1] },
  round: { borderRadius: pillCorner(ITEM) },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: ITEM, paddingHorizontal: space[3], borderRadius: radius.pill },
  // the words are centred, so the room at their sides is better given to longer ones
  share: { flexGrow: 1 },
  even: { flex: 1, paddingHorizontal: space[1] },
  label: { fontFamily: fonts.bodySemibold, fontSize: 14, lineHeight: 18, flexShrink: 1 },
  count: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, opacity: 0.65, fontVariant: ['tabular-nums'] },
});
