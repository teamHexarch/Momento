import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { space } from '@/theme/tokens';
import { GRID } from './photoGrid';
import { Text } from './Text';

/** A few small words at the foot of a grid photo, which darkens softly behind them so they read on a pale one. `seen` fades it in */
export function PhotoFoot({ text, seen }: { text: string; seen?: SharedValue<number> }) {
  const fade = useAnimatedStyle(() => ({ opacity: seen ? seen.value : 1 }));
  return (
    <Animated.View pointerEvents="none" style={[styles.foot, fade]}>
      <Text variant="caption" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.words}>{text}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  foot: {
    position: 'absolute', bottom: 0, start: 0, end: 0, paddingTop: 22, paddingBottom: 6, paddingHorizontal: space[2],
    borderBottomStartRadius: GRID.corner, borderBottomEndRadius: GRID.corner, overflow: 'hidden',
    backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,0.6))',
  },
  words: { color: '#fff', fontSize: 11.5, lineHeight: 15, textAlign: 'center' },
});
