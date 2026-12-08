import { useEffect, useRef, useState } from 'react';
import { I18nManager, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, spring } from '@/theme/tokens';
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
const TRAVEL = W - KNOB.w - PAD * 2;
// made here: the gesture's callbacks run on the UI thread, which can't call spring()
const CROSS = spring(15, 0.7);
/** a flick faster than this (points a second) goes the way it was flicked */
const FLICK = 110;

/**
 * The website's liquid switch: the knob swells into clear glass while it is held or crossing. Tap, drag or flick.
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

  useEffect(() => {
    const to = on ? 1 : 0;
    if (!mounted.current || still) { mounted.current = true; pos.value = to; return; }
    if (Math.abs(pos.value - to) < 0.01) return;
    pos.value = withSpring(to, CROSS);
    lens.value = withSequence(withTiming(1, { duration: 110 }), withDelay(90, withSpring(0, motion.spring.press)));
  }, [on, round, still]);

  const choose = (v: boolean) => { if (v !== on) { tick(); set(v); } };
  const toggle = () => { if (!disabled) choose(!on); };

  const pan = usePanGesture({
    enabled: !disabled, activeOffsetX: [-6, 6], failOffsetY: [-10, 10], hitSlop: 10,
    onBegin: () => { 'worklet'; if (!still) lens.value = withSpring(1, motion.spring.press); },
    onActivate: () => { 'worklet'; start.value = pos.value; },
    onUpdate: (e) => { 'worklet'; pos.value = Math.min(Math.max(start.value + (dir * e.translationX) / TRAVEL, 0), 1); },
    onDeactivate: (e) => {
      'worklet';
      const v = dir * e.velocityX;
      const next = e.canceled ? start.value > 0.5 : Math.abs(v) >= FLICK ? v > 0 : pos.value > 0.5;
      pos.value = still ? (next ? 1 : 0) : withSpring(next ? 1 : 0, CROSS);
      scheduleOnRN(choose, next);
    },
    onFinalize: () => { 'worklet'; lens.value = withSpring(0, motion.spring.press); },
  });
  const tap = useTapGesture({ enabled: !disabled, maxDuration: 1500, maxDistance: 10, hitSlop: 10, onActivate: () => { 'worklet'; scheduleOnRN(toggle); } });
  const gesture = useCompetingGestures(pan, tap);

  const fill = useAnimatedStyle(() => ({ opacity: Math.min(Math.max(pos.value, 0), 1) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: dir * pos.value * TRAVEL }, { scale: 1 + 0.55 * lens.value }] }));
  const frost = useAnimatedStyle(() => ({ opacity: 1 - 0.85 * Math.min(Math.max(lens.value, 0), 1) }));
  const rim = useAnimatedStyle(() => ({ opacity: Math.min(Math.max(lens.value, 0), 1) }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        collapsable={false} accessible accessibilityRole="switch" accessibilityLabel={label} accessibilityHint={hint}
        accessibilityState={{ checked: on, disabled: !!disabled }} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={toggle}
        style={[{ width: W, height: H }, disabled && styles.off, style]}
      >
        <View style={[styles.track, { backgroundColor: c.scheme === 'dark' ? '#34353B' : '#C6C5C9' }]}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.lg.control }, fill]} />
        </View>
        <Animated.View style={[styles.knob, knob]}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.frost, frost]} />
          <Animated.View style={[StyleSheet.absoluteFill, styles.rim, rim]} />
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  off: { opacity: 0.4 },
  track: { width: W, height: H, borderRadius: H / 2, overflow: 'hidden' },
  knob: { position: 'absolute', start: PAD, top: PAD, width: KNOB.w, height: KNOB.h, borderRadius: KNOB.h / 2, boxShadow: '0px 3px 8px rgba(0,0,0,0.18)' },
  frost: { borderRadius: KNOB.h / 2, backgroundColor: '#FBFBFD' },
  rim: { borderRadius: KNOB.h / 2, boxShadow: 'inset 0px 0px 0px 1px rgba(255,255,255,0.85), inset 0px -3px 6px rgba(255,255,255,0.55), inset 0px 3px 5px rgba(0,0,0,0.12)' },
});
