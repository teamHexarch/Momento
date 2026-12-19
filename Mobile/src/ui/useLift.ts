import { useCallback } from 'react';
import { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { CLOSE, lift, OPEN, STILL, toward, type Box } from './motion';

/**
 * The soft lift (motion.ts) for one pop-up. `enter` brings it in from what was tapped; `leave` takes it away and only
 * then calls `done`, which removes it. `panel` goes on the pop-up, `shade` on the dark behind it.
 */
export function useLift() {
  const { still } = useTheme();
  const p = useSharedValue(0);
  const closing = useSharedValue(false);
  const from = useSharedValue({ x: 0, y: 1 });

  const enter = useCallback((origin?: Box | null, at?: Box | null, done?: () => void) => {
    from.set(toward(origin, at));
    closing.set(false);
    p.set(withTiming(1, { duration: still ? STILL : OPEN.ms, easing: Easing.bezier(...OPEN.curve) },
      done ? () => { 'worklet'; scheduleOnRN(done); } : undefined));
  }, [still, p, closing, from]);

  /** there at once: a page taking another's place */
  const show = useCallback(() => { closing.set(false); p.set(1); }, [p, closing]);

  const leave = useCallback((done: () => void) => {
    closing.set(true);
    p.set(withTiming(0, { duration: still ? STILL : CLOSE.ms, easing: Easing.bezier(...CLOSE.curve) },
      () => { 'worklet'; scheduleOnRN(done); }));
  }, [still, p, closing]);

  const panel = useAnimatedStyle(() => {
    const at = lift(p.get(), from.get(), closing.get(), still);
    return { opacity: at.opacity, transform: [{ translateX: at.x }, { translateY: at.y }, { scale: at.scale }] };
  }, [still]);
  const shade = useAnimatedStyle(() => ({ opacity: Math.min(Math.max(p.get(), 0), 1) }));

  return { enter, show, leave, panel, shade };
}
