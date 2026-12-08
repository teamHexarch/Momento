import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing, measure, useAnimatedReaction, useAnimatedRef, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

/** How far the home page is scrolled; the entrances below watch it */
export const PageScroll = createContext<SharedValue<number> | null>(null);

/** Is the view on screen (at least `share` of it, or of the screen)? Put ref, onLayout and collapsable={false} on it.
    `once` stops watching after the first time */
export function useOnScreen(share = 0.01, once = false) {
  const scroll = useContext(PageScroll)!;
  const { height } = useWindowDimensions();
  const ref = useAnimatedRef<Animated.View>();
  const laid = useSharedValue(0);
  const was = useSharedValue(false);
  const [seen, setSeen] = useState(false);
  useAnimatedReaction(
    () => [scroll.value, laid.value],
    () => {
      if (!laid.value || (once && was.value)) return;
      const m = measure(ref);
      if (!m) return;
      const showing = Math.min(m.pageY + m.height, height) - Math.max(m.pageY, 0);
      const now = showing > share * Math.min(m.height, height);
      if (now !== was.value) {
        was.value = now;
        scheduleOnRN(setSeen, now);
      }
    },
  );
  return { ref, seen, onLayout: () => { laid.value += 1; } };
}

/** The site's .rise-in: fades up the first time it scrolls into view */
export function RiseIn({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const { still } = useTheme();
  const { ref, seen, onLayout } = useOnScreen(0.12, true);
  const shown = useSharedValue(0);
  const up = useSharedValue(0);
  useEffect(() => {
    if (!seen) return;
    shown.value = withDelay(delay, withTiming(1, { duration: 600 }));
    up.value = withDelay(delay, withTiming(1, { duration: 800, easing: Easing.bezier(...motion.ease.out) }));
  }, [seen]);
  const rise = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: still ? 0 : 14 * (1 - up.value) }] }));
  return <Animated.View ref={ref} onLayout={onLayout} collapsable={false} style={[style, rise]}>{children}</Animated.View>;
}

/** The rules under titles draw themselves as they scroll up the screen */
export function GrowLine({ style, gradient }: { style?: StyleProp<ViewStyle>; gradient?: string }) {
  const { c, still } = useTheme();
  const scroll = useContext(PageScroll)!;
  const { height } = useWindowDimensions();
  const ref = useAnimatedRef<Animated.View>();
  const laid = useSharedValue(0);
  const grown = useSharedValue(0);
  useAnimatedReaction(
    () => [scroll.value, laid.value],
    () => {
      if (!laid.value) return;
      const m = measure(ref);
      if (!m) return;
      const p = Math.min(Math.max((height * 0.95 - m.pageY) / (height * 0.5), 0), 1);
      grown.value = 1 - (1 - p) ** 3;
    },
  );
  const draw = useAnimatedStyle(() => ({ transform: [{ scaleX: still ? 1 : grown.value }] }));
  return (
    <Animated.View ref={ref} onLayout={() => { laid.value += 1; }} collapsable={false} style={style}>
      <Animated.View style={[styles.line, gradient ? { backgroundImage: gradient } : { backgroundColor: c.rule }, draw]} />
    </Animated.View>
  );
}

/** A hairline in the page's ink, between rows */
export function Hairline() {
  const { c } = useTheme();
  return <View style={{ height: 1, backgroundColor: c.scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(20,51,46,0.08)' }} />;
}

const styles = StyleSheet.create({ line: { height: 1.5, borderRadius: 2, transformOrigin: 'left' } });
