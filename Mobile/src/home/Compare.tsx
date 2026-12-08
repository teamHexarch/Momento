import { useEffect } from 'react';
import { I18nManager, Image, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, shore } from '@/theme/tokens';
import { useI18n } from '@/i18n';
import { tick } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { photos } from './photos';
import { useOnScreen } from './scroll';

/** Full quality: drag to compare a chat-app copy (left) with the original (right) */
export function Compare({ size }: { size: number }) {
  const { still } = useTheme();
  const { t } = useI18n();
  const { ref, seen, onLayout } = useOnScreen(0.5);
  const at = useSharedValue(0.5);
  const touched = useSharedValue(false);

  // on first view a gentle sweep shows it can be dragged
  useEffect(() => {
    if (!seen || still || touched.value) return;
    const step = (to: number) => withTiming(to, { duration: 800, easing: Easing.inOut(Easing.cubic) });
    at.value = withDelay(400, withSequence(step(0.3), step(0.7), step(0.5)));
  }, [seen, still]);

  // in right-to-left layouts everything mirrors, the chat copy included (as Slider does)
  const rtl = I18nManager.isRTL;
  const follow = (x: number) => {
    'worklet';
    touched.value = true;
    cancelAnimation(at);
    at.value = Math.min(Math.max((rtl ? size - x : x) / size, 0), 1);
  };
  const pan = usePanGesture({
    activeOffsetX: [-6, 6], failOffsetY: [-10, 10],
    onActivate: (e) => { 'worklet'; follow(e.x); },
    onUpdate: (e) => { 'worklet'; follow(e.x); },
  });
  const tap = useTapGesture({ onActivate: (e) => { 'worklet'; follow(e.x); } });
  const gesture = useCompetingGestures(pan, tap);

  const clip = useAnimatedStyle(() => ({ width: at.value * size }));
  const line = useAnimatedStyle(() => ({ transform: [{ translateX: (rtl ? -1 : 1) * (at.value * size - 1) }] }));
  const nudge = (by: number) => {
    tick();
    touched.value = true;
    at.value = withTiming(Math.min(Math.max(at.value + by, 0), 1), { duration: 150 });
  };

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        ref={ref} onLayout={onLayout} collapsable={false}
        accessible accessibilityRole="adjustable" accessibilityLabel={t('Compare the chat-app copy with the original')}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1)}
        style={[styles.box, { width: size, height: size }]}
      >
        <Image source={photos.lake} style={{ width: size, height: size }} />
        <Animated.View style={[styles.clip, clip]}>
          <Image source={photos.lakeChat} style={[{ width: size, height: size }, styles.chat]} />
        </Animated.View>
        <Tag text={t('Chat app · %1 MB', '0.3')} side="left" />
        <Tag text={t('Momento · %1 MB', '24.6')} side="right" />
        <Animated.View style={[styles.line, line]} pointerEvents="none">
          <View style={styles.knob}><Icon name="compare" size={18} color={shore.ink} strokeWidth={2.2} /></View>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

function Tag({ text, side }: { text: string; side: 'left' | 'right' }) {
  return <View style={[styles.tag, { [side]: 11 }]}><Text allowFontScaling={false} style={styles.tagText}>{text}</Text></View>;
}

const styles = StyleSheet.create({
  box: { alignSelf: 'center', borderRadius: 32, overflow: 'hidden', backgroundColor: shore.paper },
  clip: { position: 'absolute', start: 0, top: 0, bottom: 0, overflow: 'hidden' },
  chat: { filter: [{ saturate: 0.8 }, { contrast: 0.92 }] },
  tag: { position: 'absolute', top: 11, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.92)' },
  tagText: { fontFamily: fonts.bodySemibold, fontSize: 11, lineHeight: 15, color: shore.ink },
  line: { position: 'absolute', start: 0, top: 0, bottom: 0, width: 2, backgroundColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center' },
  knob: { position: 'absolute', width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 1px 2px rgba(20,51,46,0.2), 0px 8px 20px -4px rgba(20,51,46,0.4)' },
});
