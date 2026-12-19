import { useEffect, useRef, useState } from 'react';
import { I18nManager, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, spring } from '@/theme/tokens';
import { useGround } from './glass';
import { GlassLens, hasLens, useAwake, type LensFill } from './glass/GlassLens';
import { tick } from './haptics';

/**
 * A value that moves as soon as it is changed and settles on the parent's once onChange has finished (so a switch that
 * saves to the server doesn't jump back while it waits). `round` counts the settlings.
 */
export function useHeld<T>(value: T, onChange: (v: T) => unknown) {
  const [pending, setPending] = useState<{ v: T } | null>(null);
  const [round, setRound] = useState(0);
  const last = useRef(0);
  const set = (v: T) => {
    const mine = ++last.current;
    setPending({ v });
    const done = () => { if (mine === last.current) { setPending(null); setRound((n) => n + 1); } };
    Promise.resolve(onChange(v)).then(done, done);
  };
  return [pending ? pending.v : value, set, round] as const;
}

// the library's md switch (controls/Switch.tsx): a 28-tall track with a frosted pill knob
const W = 64;
const H = 28;
const KNOB = { w: 38, h: 24 };
const PAD = 2;
/** the held lens: how far past the knob it swells on each side, and the room it needs */
const SWELL = { w: 6, h: 5 };
const OUT = 24;
const TRACK = [0, 0, W, H] as const;
const TRAVEL = W - KNOB.w - PAD * 2;
// made here: the gesture's callbacks run on the UI thread, which can't call spring()
const CROSS = spring(16, 0.92);
/** a flick faster than this (points a second) goes the way it was flicked */
const FLICK = 110;

/**
 * The website's liquid switch: the knob swells into the dock's glass lens while it is held or crossing, bending the
 * track and its colour under it. Tap, drag or flick.
 * Inside an RN Modal it needs a GestureHandlerRootView around the Modal's contents.
 */
export function Switch({ value, onChange, label, hint, disabled, style }: {
  value: boolean; onChange: (v: boolean) => unknown; label: string; hint?: string; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { c, still } = useTheme();
  const [on, set, round] = useHeld(value, onChange);
  const dir = I18nManager.isRTL ? -1 : 1;
  const pos = useSharedValue(on ? 1 : 0);
  const lens = useSharedValue(0);
  const start = useSharedValue(0);
  const mounted = useRef(false);
  const ground = useGround();
  const { awake, wake, rest } = useAwake();
  const shown = useSharedValue(0);

  useEffect(() => {
    const to = on ? 1 : 0;
    if (!mounted.current || still) { mounted.current = true; pos.value = to; return; }
    if (Math.abs(pos.value - to) < 0.01) return;
    wake();
    rest();
    pos.value = withSpring(to, CROSS);
    lens.value = withSequence(withTiming(1, { duration: 110 }), withDelay(150, withSpring(0, motion.spring.press)));
  }, [on, round, still]);

  const choose = (v: boolean) => { if (v !== on) { tick(); set(v); } };
  const toggle = () => { if (!disabled) choose(!on); };

  const pan = usePanGesture({
    enabled: !disabled, activeOffsetX: [-6, 6], failOffsetY: [-10, 10], hitSlop: 10,
    onBegin: () => { 'worklet'; if (still) return; scheduleOnRN(wake); lens.value = withSpring(1, motion.spring.press); },
    onActivate: () => { 'worklet'; start.value = pos.value; },
    onUpdate: (e) => { 'worklet'; pos.value = Math.min(Math.max(start.value + (dir * e.translationX) / TRAVEL, 0), 1); },
    onDeactivate: (e) => {
      'worklet';
      const v = dir * e.velocityX;
      const next = e.canceled ? start.value > 0.5 : Math.abs(v) >= FLICK ? v > 0 : pos.value > 0.5;
      pos.value = still ? (next ? 1 : 0) : withSpring(next ? 1 : 0, CROSS);
      scheduleOnRN(choose, next);
    },
    onFinalize: () => { 'worklet'; lens.value = withSpring(0, motion.spring.press); scheduleOnRN(rest); },
  });
  const tap = useTapGesture({ enabled: !disabled, maxDuration: 1500, maxDistance: 10, hitSlop: 10, onActivate: () => { 'worklet'; scheduleOnRN(toggle); } });
  const gesture = useCompetingGestures(pan, tap);

  const fill = useAnimatedStyle(() => ({ opacity: Math.min(Math.max(pos.value, 0), 1) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: dir * pos.value * TRAVEL }, { scale: 1 + 0.3 * lens.value * shown.value }],
    // the lens takes the knob's place while it's out
    opacity: hasLens ? 1 - Math.min(Math.max(lens.value * shown.value * 2.5, 0), 1) : 1,
  }));
  const place = useDerivedValue(() => {
    const grow = Math.max(lens.value, 0);
    const mid = PAD + KNOB.w / 2 + pos.value * TRAVEL;
    return { x: dir > 0 ? mid : W - mid, y: H / 2, w: KNOB.w / 2 + SWELL.w * grow, h: KNOB.h / 2 + SWELL.h * grow };
  });
  const colour = useDerivedValue<LensFill>(() => ({ box: TRACK, alpha: pos.value }));
  const off = c.scheme === 'dark' ? '#2F4148' : '#C6C5C9';

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        collapsable={false} accessible accessibilityRole="switch" accessibilityLabel={label} accessibilityHint={hint}
        accessibilityState={{ checked: on, disabled: !!disabled }} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={toggle}
        style={[{ width: W, height: H }, disabled && styles.off, style]}
      >
        <View style={[styles.track, { backgroundColor: off }]}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.lg.control }, fill]} />
        </View>
        <Animated.View style={[styles.knob, knob]} />
        {awake && (
          <GlassLens width={W} height={H} out={OUT} place={place} open={lens} shown={shown} reach={22} ground={ground}
            track={{ box: TRACK, color: off }} fill={colour} fillColor={c.lg.control} />
        )}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  off: { opacity: 0.4 },
  track: { width: W, height: H, borderRadius: H / 2, overflow: 'hidden' },
  knob: { position: 'absolute', start: PAD, top: PAD, width: KNOB.w, height: KNOB.h, borderRadius: KNOB.h / 2, backgroundColor: '#FBFBFD', boxShadow: '0px 3px 8px rgba(0,0,0,0.18)' },
});
