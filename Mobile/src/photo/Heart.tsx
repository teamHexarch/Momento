import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SCREEN_LEFT } from '@/ui/rtl';
import { LIKE } from './optimistic';

const SIZE = 92;
/** room round the emoji: its glyph is a little bigger than its letters' box, and must not be cut */
const BOX = SIZE * 1.5;
const GROW = { duration: 260, easing: Easing.bezier(0.2, 0.9, 0.25, 1) };
const LEAVE = { duration: 260, easing: Easing.in(Easing.ease) };
const HOLD = 620;

/** A double tap's like: the phone's own ❤️ grows softly where the finger was, stays a moment and fades. It never tilts or travels */
export function Heart({ id, x, y, still, onDone }: { id: number; x: number; y: number; still: boolean; onDone: (id: number) => void }) {
  const grow = useSharedValue(still ? 1 : 0);
  const seen = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) { grow.set(withTiming(1, GROW)); seen.set(withTiming(1, { duration: 120 })); }
    const timer = setTimeout(() => seen.set(withTiming(0, LEAVE, (done) => { 'worklet'; if (done) scheduleOnRN(onDone, id); })), HOLD);
    return () => clearTimeout(timer);
  }, [still, grow, seen, id, onDone]);
  // drawn at its full size and only ever made smaller, so it is always sharp
  const style = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ scale: 0.6 + 0.4 * grow.value }] }));
  return (
    <Animated.Text pointerEvents="none" allowFontScaling={false} style={[styles.heart, { [SCREEN_LEFT]: x - BOX / 2, top: y - BOX / 2 }, style]}>{LIKE}</Animated.Text>
  );
}

const styles = StyleSheet.create({
  heart: { position: 'absolute', width: BOX, height: BOX, fontSize: SIZE, lineHeight: BOX, textAlign: 'center' },
});
