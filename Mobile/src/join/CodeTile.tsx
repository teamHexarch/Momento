import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, motion } from '@/theme/tokens';
import { railStyle } from '@/ui/glass/lens';
import { Text } from '@/ui/Text';

/**
 * One place of the code on Home: a tile of the clear glass every bar is made of. The next one to fill has a lit rim; a
 * letter comes in on the white glass of a chosen pill. While its album is looked for, a light runs along the tiles.
 */
export function CodeTile({ char, next, checking, at }: { char?: string; next: boolean; checking: boolean; at: number }) {
  const { c, still } = useTheme();
  const full = useSharedValue(char ? 1 : 0);
  const light = useSharedValue(0);
  const on = !!char;
  useEffect(() => {
    full.value = still ? (on ? 1 : 0) : withSpring(on ? 1 : 0, motion.spring.lensSlide);
  }, [on, still, full]);
  useEffect(() => {
    if (!checking || still) { cancelAnimation(light); light.value = withTiming(0, { duration: 160 }); return; }
    const ease = Easing.inOut(Easing.quad);
    light.value = withDelay(at * 70, withRepeat(withSequence(withTiming(1, { duration: 320, easing: ease }), withTiming(0, { duration: 480, easing: ease }), withTiming(0, { duration: 260 })), -1));
    return () => cancelAnimation(light);
  }, [checking, still, at, light]);
  const face = useAnimatedStyle(() => ({ opacity: full.value * (1 - 0.45 * light.value) }));
  const letter = useAnimatedStyle(() => ({ opacity: full.value, transform: [{ translateY: 8 * (1 - full.value) }] }));
  return (
    <View style={[styles.tile, railStyle(c)]}>
      {/* empty, it still has to be seen as a place to type in */}
      {!on && <View style={[styles.fill, { borderWidth: 1, borderColor: c.scheme === 'dark' ? 'rgba(255,255,255,0.22)' : 'rgba(20,51,46,0.2)' }]} />}
      <Animated.View style={[styles.fill, { backgroundColor: c.lg.selected.fill, backgroundImage: c.lg.selected.sheen, boxShadow: c.lg.selected.rim }, face]} />
      {next && <View style={[styles.fill, { borderWidth: 2, borderColor: c.tide, boxShadow: `0px 0px 14px ${c.tide}66` }]} />}
      <Animated.View style={letter}>
        <Text maxFontSizeMultiplier={1.2} style={[styles.char, { color: c.ink }]}>{char ?? ''}</Text>
      </Animated.View>
    </View>
  );
}

const CORNER = 16;
const styles = StyleSheet.create({
  tile: { flex: 1, maxWidth: 58, height: 66, borderRadius: CORNER, alignItems: 'center', justifyContent: 'center' },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: CORNER },
  char: { fontFamily: fonts.bodySemibold, fontSize: 28, lineHeight: 34 },
});
