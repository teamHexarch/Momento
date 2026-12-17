import { useEffect, useRef, useState } from 'react';
import { I18nManager, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, spring } from '@/theme/tokens';
import { useGround } from './glass';
import { GlassLens, hasLens, type LensFill } from './glass/GlassLens';
import { tick } from './haptics';

// the library's md RangeSlider (controls/RangeSlider.tsx): its design units at 3/8
const TRACK = 12;
const REST = { w: 50, h: 26 };
const LENS = { w: 92, h: 45 };
const AREA = 44;
const OUT = 30;
const LEAD = 8;
const FOLLOW = spring(30, 1);

/** The thumb's middle: it stays inside the track, and the held lens reaches a little past its ends */
function middle(at: number, press: number, length: number) {
  'worklet';
  const p = Math.min(Math.max(press, 0), 1);
  const inset = ((REST.w + (LENS.w - REST.w) * press) / 2) * (1 - 0.44 * p);
  return Math.min(length - inset, Math.max(inset, at * length - LEAD * p));
}

/**
 * The website's range slider: a white pill that swells into the dock's glass lens while held, bending the
 * track under it. A touch on the track jumps there.
 * `onChange` is called at each step while dragging; `onChangeEnd` once when the finger lifts (save there).
 */
export function Slider({ value, onChange, onChangeEnd, min = 0, max = 100, step = 1, label, valueText, disabled, style }: {
  value: number; onChange: (v: number) => void; onChangeEnd?: (v: number) => void; min?: number; max?: number; step?: number;
  label: string; valueText?: string; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { c, still } = useTheme();
  const rtl = I18nManager.isRTL;
  const ground = useGround();
  const [length, setLength] = useState(0);
  const share = (v: number) => (max > min ? Math.min(Math.max((v - min) / (max - min), 0), 1) : 0);
  const snap = (f: number) => Math.min(max, Math.max(min, +(min + Math.round((f * (max - min)) / step) * step).toFixed(6)));

  const pos = useSharedValue(share(value));
  const press = useSharedValue(0);
  const from = useSharedValue({ x: 0, at: 0 });
  const dragging = useRef(false);
  const latest = useRef(value);

  useEffect(() => {
    latest.current = value;
    if (!dragging.current) pos.value = still ? share(value) : withSpring(share(value), FOLLOW);
  }, [value, min, max, still]);

  const move = (f: number) => {
    dragging.current = true;
    const v = snap(f);
    if (v !== latest.current) { latest.current = v; onChange(v); }
  };
  const end = () => {
    dragging.current = false;
    tick();
    pos.value = still ? share(latest.current) : withSpring(share(latest.current), FOLLOW);
    onChangeEnd?.(latest.current);
  };
  const nudge = (by: number) => {
    const v = snap(share(latest.current + by));
    if (v === latest.current) return;
    latest.current = v;
    onChange(v);
    onChangeEnd?.(v);
  };

  const pan = usePanGesture({
    enabled: !disabled, activeOffsetX: [-4, 4], failOffsetY: [-10, 10],
    onBegin: () => { 'worklet'; if (!still) press.value = withSpring(1, motion.spring.press); },
    onActivate: (e) => {
      'worklet';
      const x = rtl ? length - e.x : e.x;
      // on the thumb it is carried along; elsewhere it comes to the finger first
      const near = Math.abs(x - middle(pos.value, press.value, length)) <= LENS.w / 2 + 8;
      from.value = { x, at: near ? pos.value : x / length };
    },
    onUpdate: (e) => {
      'worklet';
      const x = rtl ? length - e.x : e.x;
      pos.value = Math.min(Math.max(from.value.at + (x - from.value.x) / length, 0), 1);
      scheduleOnRN(move, pos.value);
    },
    onDeactivate: () => { 'worklet'; scheduleOnRN(end); },
    onFinalize: () => { 'worklet'; press.value = withSpring(0, motion.spring.press); },
  });
  const tap = useTapGesture({
    enabled: !disabled, maxDuration: 1500,
    onActivate: (e) => {
      'worklet';
      const f = Math.min(Math.max((rtl ? length - e.x : e.x) / length, 0), 1);
      scheduleOnRN(move, f);
      scheduleOnRN(end);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  const fill = useAnimatedStyle(() => ({ width: pos.value > 0 ? Math.max(TRACK, pos.value * length) : 0 }));
  const thumb = useAnimatedStyle(() => {
    const x = middle(pos.value, press.value, length) - REST.w / 2;
    return {
      // the lens takes the thumb's place while it's out
      opacity: hasLens ? 1 - Math.min(Math.max(press.value * 2.5, 0), 1) : 1,
      transform: [
        { translateX: rtl ? -x : x },
        { scaleX: 1 + (LENS.w / REST.w - 1) * press.value },
        { scaleY: 1 + (LENS.h / REST.h - 1) * press.value },
      ],
    };
  });
  const place = useDerivedValue(() => {
    const x = middle(pos.value, press.value, length);
    return { x: rtl ? length - x : x, y: AREA / 2, w: (REST.w + (LENS.w - REST.w) * press.value) / 2, h: (REST.h + (LENS.h - REST.h) * press.value) / 2 };
  });
  const top = (AREA - TRACK) / 2;
  const reached = useDerivedValue<LensFill>(() => {
    const w = pos.value > 0 ? Math.max(TRACK, pos.value * length) : 0;
    return { box: [rtl ? length - w : 0, top, w, TRACK], alpha: 1 };
  });
  const bare = c.scheme === 'dark' ? '#34353B' : '#C6C5C9';

  return (
    <GestureDetector gesture={gesture}>
      <View
        collapsable={false} onLayout={(e) => setLength(e.nativeEvent.layout.width)}
        accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}
        accessibilityValue={{ min, max, now: value, text: valueText }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => { if (!disabled) nudge(e.nativeEvent.actionName === 'increment' ? step : -step); }}
        style={[styles.area, disabled && styles.off, style]}
      >
        <View style={[styles.track, { backgroundColor: bare }]}>
          <Animated.View style={[styles.fill, { backgroundColor: c.lg.control }, fill]} />
        </View>
        {length > 0 && (
          <>
            <Animated.View style={[styles.thumb, thumb]} />
            <GlassLens width={length} height={AREA} out={OUT} place={place} open={press} reach={LENS.h / 2} ground={ground}
              track={{ box: [0, top, length, TRACK], color: bare }} fill={reached} fillColor={c.lg.control} />
          </>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  area: { height: AREA, justifyContent: 'center' },
  off: { opacity: 0.4 },
  track: { height: TRACK, borderRadius: TRACK / 2, overflow: 'hidden' },
  fill: { height: TRACK, borderRadius: TRACK / 2 },
  thumb: { position: 'absolute', start: 0, top: (AREA - REST.h) / 2, width: REST.w, height: REST.h, borderRadius: REST.h / 2, backgroundColor: '#FBFBFD', boxShadow: '0px 3px 9px rgba(0,0,0,0.18)' },
});
