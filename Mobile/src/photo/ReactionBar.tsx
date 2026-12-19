import { useEffect } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import { space, spring } from '@/theme/tokens';
import { tick } from '@/ui/haptics';
import { Text } from '@/ui/Text';

/** The quick reactions; any single emoji works on the server, these are the ones offered first */
export const QUICK = ['❤️', '😂', '😍', '🔥', '👏', '😮', '🥹', '🎉'];

const EDGE = 12;
const PAD = space[2];
/** each emoji pops in a moment after the one before, from the start of the row (the right, in Arabic and Urdu) */
const STAGGER = 28;
const POP = spring(16, 0.82);
const PRESS = spring(22, 0.85);

/** The emoji bar that grows out of the React button (in a Popover): your reaction is ringed; choosing one bounces it */
export function ReactionBar({ current, onPick }: { current: string | null | undefined; onPick: (emoji: string) => void }) {
  const { width } = useWindowDimensions();
  // as many as fit across the screen, the eight of them
  const cell = Math.min(46, Math.floor((width - EDGE * 2 - PAD * 2) / QUICK.length));
  return (
    <View style={styles.row} accessibilityRole="menu">
      {QUICK.map((e, i) => <Cell key={e} emoji={e} index={i} size={cell} on={current === e} onPick={onPick} />)}
    </View>
  );
}

function Cell({ emoji, index, size, on, onPick }: { emoji: string; index: number; size: number; on: boolean; onPick: (emoji: string) => void }) {
  const { c, still } = useTheme();
  const pop = useSharedValue(still ? 1 : 0);
  const press = useSharedValue(1);
  useEffect(() => {
    if (!still) pop.set(withDelay(50 + index * STAGGER, withSpring(1, POP)));
  }, [still, index, pop]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(Math.max(pop.value * 2, 0), 1),
    transform: [{ translateY: 10 * (1 - pop.value) }, { scale: (0.4 + 0.6 * pop.value) * press.value }],
  }));
  const pick = () => {
    tick();
    if (!still) press.set(withSequence(withSpring(1.2, PRESS), withSpring(1, POP)));
    onPick(emoji);
  };
  return (
    <Pressable
      accessibilityRole="menuitem" accessibilityLabel={emoji} accessibilityState={{ selected: on }}
      onPressIn={() => { if (!still) press.set(withSpring(1.12, PRESS)); }}
      onPressOut={() => { if (!still) press.set(withSpring(1, PRESS)); }}
      onPress={pick} hitSlop={4}
    >
      <Animated.View style={[styles.cell, { width: size, height: size, borderRadius: size / 2 }, on && { backgroundColor: c.scheme === 'dark' ? 'rgba(255,255,255,0.2)' : 'rgba(14,42,40,0.1)' }, style]}>
        <Text style={{ fontSize: Math.round(size * 0.62), lineHeight: Math.round(size * 0.76) }}>{emoji}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', padding: PAD },
  cell: { alignItems: 'center', justifyContent: 'center' },
});
