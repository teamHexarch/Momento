import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, I18nManager, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, motion, radius, spring } from '@/theme/tokens';
import { success } from './haptics';
import { Icon } from './Icon';
import { Text } from './Text';

const PAD = 4;
/** as glass-slide-to-confirm.tsx: past this share on release, or half way and flicked (points a second) */
const THRESHOLD = 0.9;
const FLICK = { from: 0.5, speed: 600 };

/**
 * The website's slide to confirm: drag the white thumb to the end to run one deliberate action; let go early and it
 * springs back. The end confirms with the finger still down. Return a promise from onConfirm to show a spinner while
 * it runs (a rejection sends the thumb home). Screen readers confirm with a double tap.
 * Inside an RN Modal it needs a GestureHandlerRootView around the Modal's contents.
 */
export function SlideToConfirm({ label, onConfirm, color, ink = '#FFFFFF', disabled, resetAfter = 0, height = 56, style }: {
  label: string; onConfirm: () => unknown;
  /** the fill the thumb pulls behind it (default: the delete red) and the words on it */
  color?: string; ink?: string;
  disabled?: boolean; resetAfter?: number; height?: number; style?: StyleProp<ViewStyle>;
}) {
  const { c, still } = useTheme();
  const night = c.scheme === 'dark';
  const dir = I18nManager.isRTL ? -1 : 1;
  const fill = color ?? c.lg.danger;
  const thumb = height - PAD * 2;
  const [width, setWidth] = useState(0);
  const [state, setState] = useState<'idle' | 'pending' | 'done'>('idle');
  const travel = Math.max(width - thumb - PAD * 2, 1);

  const x = useSharedValue(0);
  const held = useSharedValue(0);
  const grabbed = useSharedValue(false);
  const locked = useSharedValue(false);
  const touched = useRef(false);

  const reset = () => {
    locked.value = false;
    x.value = still ? 0 : withSpring(0, spring(22, 0.75));
    setState('idle');
  };
  const confirm = async () => {
    success();
    setState('pending');
    try {
      await onConfirm();
      setState('done');
      if (resetAfter) setTimeout(reset, resetAfter);
    } catch { reset(); }
  };
  const touch = () => { touched.current = true; };

  // a small push now and then, to show that it moves, until it has been touched
  useEffect(() => {
    if (still || disabled) return;
    const nudge = setInterval(() => {
      if (!touched.current && !locked.value) x.value = withSequence(withTiming(10, { duration: 130 }), withSpring(0, spring(14, 0.45)));
    }, 4200);
    return () => clearInterval(nudge);
  }, [still, disabled]);

  const pan = usePanGesture({
    enabled: !disabled && state === 'idle', activeOffsetX: [-3, 3], failOffsetY: [-15, 15],
    onBegin: (e) => {
      'worklet';
      // only the thumb starts a slide
      grabbed.value = !locked.value && (dir > 0 ? e.x : width - e.x) <= x.value + thumb + 14;
      if (!grabbed.value) return;
      if (!still) held.value = withSpring(1, motion.spring.press);
      scheduleOnRN(touch);
    },
    onUpdate: (e) => {
      'worklet';
      if (!grabbed.value || locked.value) return;
      const goal = dir * e.translationX;
      // past the start it follows the finger ever less
      x.value = goal < 0 ? (PAD * goal) / (thumb / 2 - goal) : Math.min(goal, travel);
      if (goal >= travel) {
        locked.value = true;
        scheduleOnRN(confirm);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (!grabbed.value || locked.value || e.canceled) return;
      const way = x.value / travel;
      if (way >= THRESHOLD || (way >= FLICK.from && dir * e.velocityX >= FLICK.speed)) {
        locked.value = true;
        x.value = withSpring(travel, motion.spring.drag);
        scheduleOnRN(confirm);
      }
    },
    onFinalize: () => {
      'worklet';
      held.value = withSpring(0, motion.spring.press);
      if (!locked.value) x.value = still ? 0 : withSpring(0, motion.spring.slide);
    },
  });

  const trail = useAnimatedStyle(() => ({ width: Math.max(x.value, 0) + thumb, opacity: Math.min(Math.max(x.value / 6, held.value), 1) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: dir * x.value }, { scale: 1 + 0.12 * held.value }] }));
  const frost = useAnimatedStyle(() => ({ opacity: 1 - 0.85 * Math.min(Math.max(held.value, 0), 1) }));
  const clear = useAnimatedStyle(() => ({ opacity: Math.min(Math.max(held.value, 0), 1) }));

  const words = { width: Math.max(width - thumb - PAD * 3, 0), height };
  const text = (colour: string) => <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label, { color: colour }]}>{label}</Text>;
  const round = { width: thumb, height: thumb, borderRadius: thumb / 2 };

  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible accessibilityRole="button" accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled || state === 'done', busy: state === 'pending' }}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={() => {
          if (disabled || locked.value) return;
          locked.value = true;
          x.value = withTiming(travel);
          confirm();
        }}
        style={[styles.track, { height, backgroundColor: night ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)' }, disabled && styles.off, style]}
      >
        <View style={[styles.words, words, { start: thumb + PAD }]}>{text(c.ink2)}</View>
        <Animated.View style={[styles.trail, { height: thumb, borderRadius: thumb / 2, backgroundColor: fill }, trail]}>
          <View style={[styles.words, words, { start: thumb, top: -PAD }]}>{text(ink)}</View>
        </Animated.View>
        <Animated.View style={[styles.knob, round, knob]}>
          <Animated.View style={[StyleSheet.absoluteFill, round, styles.disc, frost]} />
          <Animated.View style={[StyleSheet.absoluteFill, round, styles.rim, clear]} />
          {state === 'done' && <View style={[StyleSheet.absoluteFill, round, { backgroundColor: fill }]} />}
          {state === 'idle' && (
            <>
              <View style={dir < 0 && styles.mirror}><Icon name="forward" size={20} color="#171717" strokeWidth={2.25} /></View>
              <Animated.View style={[styles.over, dir < 0 && styles.mirror, clear]}><Icon name="forward" size={20} color={ink} strokeWidth={2.25} /></Animated.View>
            </>
          )}
          {state === 'pending' && <ActivityIndicator color="#171717" />}
          {state === 'done' && <Icon name="check" size={22} color={ink} strokeWidth={2.25} />}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: radius.pill, alignSelf: 'stretch' },
  off: { opacity: 0.4 },
  words: { position: 'absolute', top: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  label: { fontFamily: fonts.bodySemibold, fontSize: 15, lineHeight: 20 },
  trail: { position: 'absolute', start: PAD, top: PAD, overflow: 'hidden' },
  knob: { position: 'absolute', start: PAD, top: PAD, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 3px 8px rgba(0,0,0,0.14)' },
  disc: { backgroundColor: '#FFFFFF' },
  rim: { boxShadow: 'inset 0px 0px 0px 1px rgba(255,255,255,0.85), inset 0px -4px 8px rgba(255,255,255,0.5)' },
  over: { position: 'absolute' },
  mirror: { transform: [{ scaleX: -1 }] },
});
