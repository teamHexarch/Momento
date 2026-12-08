import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, I18nManager, Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { store } from '@/store';
import { AlbumGlyph } from '@/ui/Icon';

const OUT = Easing.bezier(0.2, 0.8, 0.2, 1);
const GLIDE = Easing.bezier(0.65, 0, 0.25, 1);

/** The wordmark's letters, in its own units (the font's, so y runs upwards) */
const LETTERS = [
  { x: 0, d: 'M135 0H438V703C438 815 430 1034 427 1215C480 1015 540 806 575 703L826 0H1083L1330 703C1365 809 1428 1026 1478 1227C1475 1039 1467 815 1467 703V0H1774V1490H1304L1066 806C1036 711 990 512 956 351C921 513 875 712 845 806L603 1490H135Z' },
  { x: 1815.8, d: 'M628 -22C964 -22 1175 210 1175 554C1175 900 964 1132 628 1132C291 1132 81 900 81 554C81 210 291 -22 628 -22ZM628 214C468 214 387 360 387 555C387 753 468 896 628 896C788 896 870 752 870 555C870 360 788 214 628 214Z' },
  { x: 2979.7, d: 'M128 0H428V676C428 810 509 884 615 884C717 884 789 814 789 705V0H1079V688C1079 805 1149 884 1263 884C1364 884 1440 823 1440 697V0H1741V754C1741 997 1589 1135 1384 1135C1230 1135 1088 1056 1025 884C973 1054 880 1135 737 1135C603 1135 478 1064 418 901L406 1118H128Z' },
  { x: 4756.5, d: 'M633 -22C893 -22 1071 99 1126 285L854 336C822 250 743 204 638 204C487 204 385 298 378 481H1143V565C1143 947 910 1132 618 1132C291 1132 81 898 81 553C81 200 291 -22 633 -22ZM380 669C392 807 478 906 621 906C760 906 839 815 854 669Z' },
  { x: 5884.4, d: 'M428 647C428 795 517 881 645 881C771 881 847 798 847 659V0H1147V711C1147 973 995 1132 763 1132C591 1132 478 1043 415 887L411 1118H128V0H428Z' },
  { x: 7067.2, d: 'M683 1118H474V1384H174V1118H20V889H174V301C174 96 296 -16 520 -16C580 -16 647 -9 714 11L671 236C649 230 599 223 576 223C503 223 474 256 474 327V889H683Z' },
];
const BOX = { x: -81.92, y: -1601.72, w: 9217, h: 1726 };
const VIEW = `${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`;
// the sunset "o" starts this far left, beside the mark; each letter appears as it passes the letter's middle
const START = 7900;
const MIDDLES = [950, 2400, 3850, 5300, 6450, 7400];
/** when (0-1 of its ride) an ease-in-out cubic reaches `e` */
const timeAt = (e: number) => (e < 0.5 ? Math.cbrt(e / 4) : 1 - Math.cbrt(2 * (1 - e)) / 2);

/**
 * The site's opening, on the very first launch only: the mark appears, the sunset "o" rises and rides along while the
 * letters of the name appear behind it, then the logo flies to the header and the page comes in. A touch skips it.
 * `onLand`: the page may start its entrance. `onDone`: everything should be in place. `onGone`: remove me.
 */
export function Intro({ onLand, onDone, onGone }: { onLand: () => void; onDone: () => void; onGone: () => void }) {
  const { c, still } = useTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const started = useRef(false);
  const over = useRef(false);

  const appear = useSharedValue(0);
  const halves = useSharedValue(0);
  const ride = useSharedValue(0);
  const fly = useSharedValue(0);
  const fade = useSharedValue(1);
  const wordFade = useSharedValue(1);
  const veil = useSharedValue(1);
  const all = useSharedValue(1);

  const later = (ms: number, fn: () => void) => { timers.current.push(setTimeout(fn, ms)); };
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  useEffect(() => {
    let alive = true;
    // the theme learns the phone's reduce-motion setting a moment after start, so ask for it here
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduced) => {
      if (!alive) return;
      store.set('intro', '1');
      if (reduced || still) { onDone(); onGone(); }
      else setVisible(true);
    });
    return () => { alive = false; clear(); };
  }, []);

  const finish = () => { over.current = true; clear(); onDone(); onGone(); };
  const skip = () => {
    if (over.current) return;
    over.current = true;
    clear();
    onDone();
    all.value = withTiming(0, { duration: 260 });
    later(280, () => { setVisible(false); onGone(); });
  };

  const em = Math.min(57.6, size.width * 0.094);
  const mark = 1.9 * em, gap = 0.6 * em, wordH = 1.3 * em, wordW = (wordH * BOX.w) / BOX.h;
  const u = wordW / BOX.w;

  useEffect(() => {
    if (!visible || !size.width || started.current) return;
    started.current = true;
    appear.value = withTiming(1, { duration: 480, easing: OUT });
    halves.value = withDelay(120, withTiming(1, { duration: 680, easing: Easing.bezier(0.2, 0.9, 0.3, 1) }));
    ride.value = withDelay(520, withTiming(1, { duration: 920, easing: Easing.inOut(Easing.cubic) }));
    later(1600, () => {
      onLand();
      fly.value = withTiming(1, { duration: 780, easing: GLIDE });
      wordFade.value = withTiming(0, { duration: 300 });
      veil.value = withDelay(160, withTiming(0, { duration: 700 }));
    });
    later(1600 + 780, () => { fade.value = 0; });
    later(2500, () => setVisible(false));
    later(3900, finish);
  }, [visible, size.width]);

  // the name reads left to right in every language; only the header it flies to mirrors in Arabic and Urdu
  const rtl = I18nManager.isRTL;
  const edge = rtl ? 'end' : 'left'; // "left" on the screen, which React Native would otherwise swap
  // from the middle of the screen to the glyph in the header's logo button (AppHeader: 12 in, 8 down, 48 across)
  const home = { x: rtl ? size.width - 36 : 36, y: insets.top + 32 };
  const from = { x: (size.width - mark - gap - wordW) / 2 + mark / 2, y: size.height / 2 };
  const shift = (wordW - 1164 * u) / 2;

  const markStyle = useAnimatedStyle(() => ({
    opacity: appear.value * fade.value,
    transform: [
      { translateX: shift * (1 - ride.value) + (home.x - from.x) * fly.value },
      { translateY: 14 * (1 - appear.value) + (home.y - from.y) * fly.value },
      { scale: 1 + (24 / mark - 1) * fly.value },
    ],
  }));
  const wordStyle = useAnimatedStyle(() => ({ opacity: wordFade.value, transform: [{ translateX: shift * (1 - ride.value) }] }));
  const sunStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -START * u * (1 - ride.value) }] }));
  const skyStyle = useAnimatedStyle(() => ({ transform: [{ translateY: 640 * u * (1 - halves.value) }] }));
  const waterStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -640 * u * (1 - halves.value) }] }));
  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.value }));
  const allStyle = useAnimatedStyle(() => ({ opacity: all.value }));

  // the sun's two halves, each seen only on its own side of the horizon (the wordmark's clip paths, as boxes)
  const sun = { [edge]: (7842.7 - BOX.x) * u, width: 1164 * u };
  const row = (top: number, bottom: number) => ({ ...sun, top: (top - BOX.y) * u, height: (bottom - top) * u });
  const circle = (top: number) => ({ position: 'absolute' as const, [edge]: 5 * u, top: (-1132 - top) * u, width: 1154 * u, height: 1154 * u });

  if (!visible) return null;
  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={skip}>
      <Animated.View style={[styles.fill, allStyle]} onLayout={(e) => setSize(e.nativeEvent.layout)}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.ground }, veilStyle]} />
        {size.width > 0 && (
          <View style={[styles.lock, { gap, flexDirection: rtl ? 'row-reverse' : 'row' }]} importantForAccessibility="no-hide-descendants">
            <Animated.View style={markStyle}><AlbumGlyph size={mark} color={c.ink} /></Animated.View>
            <Animated.View style={[{ width: wordW, height: wordH }, wordStyle]}>
              {LETTERS.map((letter, i) => (
                <Letter key={i} delay={520 + 920 * timeAt((MIDDLES[i] - (8424.7 - START)) / START)} drop={260 * u}>
                  <Svg width={wordW} height={wordH} viewBox={VIEW}>
                    <G transform={`translate(${letter.x} 0) scale(1 -1)`}><Path d={letter.d} fill={c.ink} /></G>
                  </Svg>
                </Letter>
              ))}
              <Animated.View style={[StyleSheet.absoluteFill, sunStyle]}>
                <View style={[styles.half, row(-1168.7, -586.7)]}>
                  <Animated.View style={[circle(-1168.7), skyStyle]}>
                    <Svg width="100%" height="100%" viewBox="0 0 2 2">
                      <Defs><LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#EED8D2" /><Stop offset="1" stopColor="#B0A293" /></LinearGradient></Defs>
                      <Circle cx={1} cy={1} r={1} fill="url(#sky)" />
                    </Svg>
                  </Animated.View>
                </View>
                <View style={[styles.half, row(-523.3, 27)]}>
                  <Animated.View style={[circle(-523.3), waterStyle]}>
                    <Svg width="100%" height="100%" viewBox="0 0 2 2"><Circle cx={1} cy={1} r={1} fill="#6F9896" /></Svg>
                  </Animated.View>
                </View>
              </Animated.View>
            </Animated.View>
          </View>
        )}
        <Pressable style={StyleSheet.absoluteFill} onPressIn={skip} accessibilityLabel="Momento" />
      </Animated.View>
    </Modal>
  );
}

function Letter({ delay, drop, children }: { delay: number; drop: number; children: ReactNode }) {
  const p = useSharedValue(0);
  useEffect(() => { p.value = withDelay(delay, withTiming(1, { duration: 520, easing: OUT })); }, []);
  const style = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: drop * (1 - p.value) }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  lock: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  half: { position: 'absolute', overflow: 'hidden' },
});
