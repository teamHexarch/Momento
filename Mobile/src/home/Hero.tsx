import { useEffect, useState, type ReactNode } from 'react';
import { Image, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, margin, motion, shore, space } from '@/theme/tokens';
import { useI18n } from '@/i18n';
import { Button } from '@/ui/Button';
import { QrCode } from '@/ui/QrCode';
import { Text } from '@/ui/Text';
import { photos } from './photos';
import { useOnScreen } from './scroll';
import { go } from '@/ui/bubble';

/** null: just there. While the opening animation plays: 'hold' hides, 'land' brings everything in */
export type Phase = 'hold' | 'land' | null;

const scan = () => router.navigate('/scan');

export function Hero({ phase, focused }: { phase: Phase; focused: boolean }) {
  const { still } = useTheme();
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const { ref, seen, onLayout } = useOnScreen();
  const side = { paddingHorizontal: margin(width) };
  return (
    <Animated.View ref={ref} onLayout={onLayout} collapsable={false} style={{ minHeight: height * 0.75 }}>
      <View style={side}>
        <Entrance phase={phase} delay={440}>
          <Text variant="hero" accessibilityRole="header">{t('Moments,{0}kept.').replace('{0}', '\n')}</Text>
        </Entrance>
        <Entrance phase={phase} delay={570}>
          <Text variant="lede" style={styles.copy}>{t('Every photo from your event,{0}in one shared album.').replace('{0}', '\n')}</Text>
        </Entrance>
        <Entrance phase={phase} delay={700} style={styles.cta}>
          <Button big title={t('Create an album')} onPress={(e) => go('/create', e)} style={styles.ctaButton} />
          <Button big kind="glass" title={t('Join with a code')} onPress={scan} style={styles.ctaButton} />
        </Entrance>
      </View>
      <PrintCard phase={phase} live={seen && focused && !still} />
    </Animated.View>
  );
}

function Entrance({ phase, delay, rise = 34, from = 1, duration = 900, style, children }: {
  phase: Phase; delay: number; rise?: number; from?: number; duration?: number; style?: StyleProp<ViewStyle>; children: ReactNode;
}) {
  const p = useSharedValue(phase ? 0 : 1);
  useEffect(() => {
    if (phase === 'land') p.value = withDelay(delay, withTiming(1, { duration, easing: Easing.bezier(...motion.ease.out) }));
    else if (!phase) p.value = 1;
  }, [phase]);
  const enter = useAnimatedStyle(() => ({
    opacity: p.value, transform: [{ translateY: rise * (1 - p.value) }, { scale: from + (1 - from) * p.value }],
  }));
  return <Animated.View style={[style, enter]}>{children}</Animated.View>;
}

const BOB = { from: { transform: [{ translateY: -12 }, { rotate: '-1.5deg' }] }, to: { transform: [{ translateY: 12 }, { rotate: '-1.5deg' }] } };
// the four prints peeking out from behind the card, as the phone site lays them: upper pair, then lower pair
const PRINTS = [
  { photo: 0, right: true, lower: false, rot: -7, time: 3250, delay: 0 },
  { photo: 91, right: false, lower: false, rot: 5.6, time: 3590, delay: -1700 },
  { photo: 1027, right: true, lower: true, rot: 6, time: 3940, delay: -3400 },
  { photo: 64, right: false, lower: true, rot: -4.8, time: 4280, delay: -5100 },
] as const;

/** The QR code a guest would scan at an event, as a polaroid print: a picture of the idea, not a button; it stays daylight at night */
function PrintCard({ phase, live }: { phase: Phase; live: boolean }) {
  const { still } = useTheme();
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const cardW = Math.min(240, Math.max(170, (height - 450) / 1.4));
  const [cardH, setCardH] = useState(cardW * 1.6);
  const frame = (cardW - 26) * 0.74;

  // floaters: as much of each shows beside the card as the gutter allows
  const gutter = (width - cardW) / 2;
  const size = Math.min(84, Math.max(56, Math.round((gutter - 16) / 0.7 - 12)));
  const W = size + 12, H = size + 28;
  const shows = Math.min(0.7 * W, gutter - 16);
  const upper = Math.max(0.3 * H, H / 2 - 12);
  const lower = Math.max(upper + H + 16, cardH - 0.55 * H);

  return (
    <View style={styles.stage}>
      {gutter >= 40 && PRINTS.map((p) => (
        <Entrance key={p.photo} phase={phase} delay={900} rise={0} style={{
          position: 'absolute', width: W, height: H,
          start: p.right ? gutter + cardW + shows - W : gutter - shows,
          top: (p.lower ? lower : upper) + (p.right ? 0 : 14) - H / 2,
        }}>
          <Animated.View
            importantForAccessibility="no-hide-descendants"
            style={[styles.floater, { transform: [{ rotate: `${p.rot}deg` }] }, !still && {
              animationName: {
                from: { transform: [{ translateY: -10 }, { rotate: `${p.rot - 4}deg` }] },
                to: { transform: [{ translateY: 10 }, { rotate: `${p.rot + 4}deg` }] },
              },
              animationDuration: p.time, animationDelay: p.delay, animationIterationCount: 'infinite',
              animationDirection: 'alternate', animationTimingFunction: 'ease-in-out', animationPlayState: live ? 'running' : 'paused',
            }]}
          >
            <Image source={photos[p.photo]} style={{ width: size, height: size }} fadeDuration={0} />
          </Animated.View>
        </Entrance>
      ))}

      <Entrance phase={phase} delay={520} rise={26} from={0.94} duration={860}>
        <Animated.View
          importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
          onLayout={(e) => setCardH(e.nativeEvent.layout.height)}
          style={[styles.card, { width: cardW }, !still && {
            animationName: BOB, animationDuration: '3s', animationIterationCount: 'infinite', animationDirection: 'alternate',
            animationTimingFunction: 'ease-in-out', animationPlayState: live ? 'running' : 'paused',
          }]}
        >
          <View style={styles.photo}>
            <CodeFrame size={frame} phase={phase} live={live} />
          </View>
          <View style={styles.strip}>
            <Text style={styles.title}>{t('Scan to join')}</Text>
          </View>
        </Animated.View>
      </Entrance>
    </View>
  );
}

/** The code in its viewfinder, with the scan line. After the opening it draws in from the middle and the corners lock on */
function CodeFrame({ size, phase, live }: { size: number; phase: Phase; live: boolean }) {
  const { still } = useTheme();
  const bloom = useSharedValue(phase ? 0.01 : 1);
  const lock = useSharedValue(1);
  useEffect(() => {
    if (phase === 'land') {
      bloom.value = withDelay(960, withTiming(1, { duration: 900, easing: Easing.bezier(0.3, 0.7, 0.2, 1) }));
      const spring = { duration: 420, easing: Easing.bezier(...motion.ease.spring) };
      lock.value = withDelay(1780, withSequence(withTiming(0.912, spring), withTiming(1, spring)));
    } else if (!phase) {
      bloom.value = 1;
      lock.value = 1;
    }
  }, [phase]);
  const code = size * 0.951; // the white box less its 9% padding, plus QrCode's own two-module margin
  const dot = size * 1.45;
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: bloom.value }] }));
  const keep = useAnimatedStyle(() => ({ transform: [{ scale: 1 / bloom.value }] }));
  const corners = useAnimatedStyle(() => ({ transform: [{ scale: lock.value }] }));
  const arm = size * 1.14 * 0.18;
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[styles.finder, { top: -size * 0.07, left: -size * 0.07, right: -size * 0.07, bottom: -size * 0.07 }, corners]}>
        {CORNERS.map((corner, i) => <View key={i} style={[styles.corner, { width: arm, height: arm }, corner]} />)}
      </Animated.View>
      <View style={styles.code}>
        <Animated.View style={[styles.bloom, { width: dot, height: dot, borderRadius: dot / 2 }, grow]}>
          <Animated.View style={keep}>
            <QrCode value="https://hexarch.org/?book" size={code} color={shore.ink} background="#FFFFFF" />
          </Animated.View>
        </Animated.View>
        <Animated.View
          style={[styles.beam, { left: size * 0.07, right: size * 0.07, top: size * 0.08 }, still ? { transform: [{ translateY: size * 0.42 }] } : {
            animationName: { from: { transform: [{ translateY: 0 }] }, to: { transform: [{ translateY: size * 0.84 }] } },
            animationDuration: '2.6s', animationIterationCount: 'infinite', animationDirection: 'alternate',
            animationTimingFunction: 'ease-in-out', animationPlayState: live ? 'running' : 'paused',
          }]}
        />
      </View>
    </View>
  );
}

const CORNERS = [
  { top: 0, start: 0, borderTopWidth: 3, borderStartWidth: 3 },
  { top: 0, end: 0, borderTopWidth: 3, borderEndWidth: 3 },
  { bottom: 0, start: 0, borderBottomWidth: 3, borderStartWidth: 3 },
  { bottom: 0, end: 0, borderBottomWidth: 3, borderEndWidth: 3 },
];

const styles = StyleSheet.create({
  copy: { marginTop: space[3] },
  cta: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3], marginTop: space[6] },
  ctaButton: { flexGrow: 1, paddingHorizontal: space[3] },  stage: { marginTop: 36, alignItems: 'center' },
  floater: { padding: 6, paddingBottom: 22, borderRadius: 3, backgroundColor: '#FCFBF8', boxShadow: '0px 2px 4px rgba(20,51,46,0.1), 0px 14px 28px rgba(20,51,46,0.2)' },
  card: { transform: [{ rotate: '-1.5deg' }], paddingTop: 13, paddingHorizontal: 13, borderRadius: 4, backgroundColor: shore.print, boxShadow: '0px 2px 5px rgba(20,51,46,0.12), 0px 28px 52px -18px rgba(20,51,46,0.42)' },
  photo: {
    aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 2,
    backgroundImage: 'linear-gradient(160deg, #E7F0EE 0%, #F0ECE9 55%, #E2EEEC 100%)',
    boxShadow: 'inset 0px 0px 0px 1px rgba(20,51,46,0.06), inset 0px 2px 6px rgba(20,51,46,0.12)',
  },
  finder: { position: 'absolute' },
  corner: { position: 'absolute', borderColor: shore.ink },
  code: { flex: 1, borderRadius: 18, backgroundColor: '#FFFFFF', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 10px 24px -12px rgba(20,51,46,0.35)' },
  bloom: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  beam: { position: 'absolute', height: 2, borderRadius: 2, backgroundColor: '#6F9896', boxShadow: '0px 0px 14px 4px rgba(111,152,150,0.5)' },
  strip: { alignItems: 'center', paddingTop: 12, paddingBottom: 16 },
  title: { fontFamily: fonts.hand, fontVariationSettings: "'wght' 600", fontSize: 21.5, lineHeight: 27, textAlign: 'center', color: '#4F5C59' },
});
