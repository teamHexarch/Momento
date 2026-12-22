import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { store } from '@/store';
import { opening } from '@/ui/bars';
import { AlbumGlyph } from '@/ui/Icon';
import { rgba } from '@/ui/glass/material';
import { TopLayer } from '@/ui/TopLayer';
import { BEACH, BEACH_PALETTE } from './beach';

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

const beach = Skia.RuntimeEffect.Make(BEACH);

/** ms: the beach is there, its name fades in, the water eases up the sand, and it all fades into Home */
const NAME_AT = 150, NAME_IN = 650, TIDE = 2700, LEAVE_AT = 2000, LEAVE = 700;

/**
 * The opening, each time the app is opened logged out: the edge of the sea from above, drawn over the page's own water, with Momento
 * written over it. The name stays where it is; the only thing that moves is the water, easing once up the sand. Then
 * the beach fades and Home is there, on the same water. A touch skips it, and with less motion there is none.
 * `onLand`: the page may start its entrance. `onDone`: everything should be in place. `onGone`: remove me.
 */
export function Intro({ onLand, onDone, onGone }: { onLand: () => void; onDone: () => void; onGone: () => void }) {
  const { c, still } = useTheme();
  const { width, height } = useWindowDimensions();
  const [gone, setGone] = useState(still);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const leaving = useRef(false);

  const all = useSharedValue(1);
  const name = useSharedValue(0);
  const tide = useSharedValue(0);
  const t = useSharedValue(0);

  const later = (ms: number, fn: () => void) => { timers.current.push(setTimeout(fn, ms)); };
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const end = () => { clear(); setGone(true); onDone(); onGone(); };
  /** the beach fades, and Home comes in on the water that stays */
  const leave = (ms: number) => {
    if (leaving.current) return;
    leaving.current = true;
    clear();
    onLand();
    // the name first, so it is never seen through Home's own title
    name.set(withTiming(0, { duration: ms * 0.45 }));
    all.set(withTiming(0, { duration: ms, easing: Easing.inOut(Easing.ease) }));
    opening.set(withDelay(ms * 0.5, withTiming(0, { duration: 500 })));
    later(ms + 40, () => setGone(true));
    // Home's own entrance has ended by then
    later(ms + 1200, end);
  };

  useEffect(() => {
    store.set('intro', '1');
    if (still) { end(); return; }
    // the theme learns the phone's reduce-motion setting a moment after start, so ask for it here
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => { if (reduced && !leaving.current) end(); }).catch(() => {});
    return clear;
    // once, as the app opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // it starts once it is on the screen: a phone still busy opening the app must not spend it unseen
  const begun = useRef(false);
  const begin = () => {
    if (begun.current) return;
    begun.current = true;
    requestAnimationFrame(() => requestAnimationFrame(play));
  };
  const play = () => {
    if (leaving.current) return;
    name.set(withDelay(NAME_AT, withTiming(1, { duration: NAME_IN, easing: Easing.out(Easing.ease) })));
    tide.set(withTiming(1, { duration: TIDE, easing: Easing.inOut(Easing.sin) }));
    t.set(withTiming(8, { duration: 8000, easing: Easing.linear }));
    later(LEAVE_AT, () => leave(LEAVE));
  };

  const colours = BEACH_PALETTE[c.scheme];
  const rgb = (hex: string) => rgba(hex).slice(0, 3);
  const fixed = { res: [width, height], cSand: rgb(colours.cSand), cWet: rgb(colours.cWet), cFoam: rgb(colours.cFoam) };
  const uniforms = useDerivedValue(() => ({ ...fixed, tide: tide.value, t: t.value }));
  const allStyle = useAnimatedStyle(() => ({ opacity: all.value }));
  const nameStyle = useAnimatedStyle(() => ({ opacity: name.value }));

  if (gone) return null;
  const mark = Math.min(58, width * 0.135);
  const wordH = mark * 0.78;
  return (
    <TopLayer onBack={() => leave(260)}>
      <Animated.View style={[styles.fill, allStyle]}>
        <View style={styles.fill} onLayout={begin}>
          {beach && (
            <Canvas pointerEvents="none" style={StyleSheet.absoluteFill} colorSpace="srgb">
              <Fill><Shader source={beach} uniforms={uniforms} /></Fill>
            </Canvas>
          )}
          {/* the name reads left to right in every language */}
          <Animated.View style={[styles.name, { paddingBottom: height * 0.16, gap: mark * 0.3 }, nameStyle]}>
            <AlbumGlyph size={mark} color={c.ink} />
            <Wordmark height={wordH} ink={c.ink} />
          </Animated.View>
        </View>
        <Pressable style={StyleSheet.absoluteFill} onPressIn={() => leave(260)} accessibilityLabel="Momento" />
      </Animated.View>
    </TopLayer>
  );
}

/** Momento, its last "o" the sun going down into the sea */
function Wordmark({ height, ink }: { height: number; ink: string }) {
  return (
    <Svg width={(height * BOX.w) / BOX.h} height={height} viewBox={VIEW}>
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#F2C6A0" /><Stop offset="1" stopColor="#D79A78" /></LinearGradient>
        <ClipPath id="above"><Rect x={7842} y={-1169} width={1166} height={582} /></ClipPath>
        <ClipPath id="below"><Rect x={7842} y={-523} width={1166} height={550} /></ClipPath>
      </Defs>
      {LETTERS.map((l) => <G key={l.x} transform={`translate(${l.x} 0) scale(1 -1)`}><Path d={l.d} fill={ink} /></G>)}
      <G clipPath="url(#above)"><Circle cx={8424.7} cy={-555} r={577} fill="url(#sky)" /></G>
      <G clipPath="url(#below)"><Circle cx={8424.7} cy={-555} r={577} fill="#6F9896" /></G>
    </Svg>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  name: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, direction: 'ltr', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
