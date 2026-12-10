import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { makeMutable, useAnimatedScrollHandler, useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import { rgba } from './glass/material';
import { WATER, WATER_PALETTE } from './glass/shaders';

type Scroll = { y: SharedValue<number>; moved: SharedValue<number> };
const Ctx = createContext<Scroll | null>(null);

const effect = Skia.RuntimeEffect.Make(WATER);
/**
 * About 90,000 points, scaled up, at 0.6 of real time, as the website on phones. Redrawn 60 times a second, not the
 * site's 24: on a 120 Hz phone screen a full-screen picture moving in 24 steps a second reads as dropped frames
 * (Audit #1, Issue 2), and 90,000 points 60 times a second is little work for a phone's graphics chip.
 */
const POINTS = 90000;
const FPS = 60;
const SPEED = 0.6;
/** one clock for every page, so the water carries on where it was when screens change */
const clock = makeMutable(20);

/**
 * A page on the website's water, opaque, so one screen never shows through another as they slide. The root layout wraps
 * every screen in one; a Page inside a Page is a plain view.
 */
export function Page({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return useContext(Ctx) ? <View style={[styles.fill, style]}>{children}</View> : <Ground style={style}>{children}</Ground>;
}

function Ground({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const window = useWindowDimensions();
  const [size, setSize] = useState({ width: window.width, height: window.height, measured: false });
  const y = useSharedValue(0);
  const moved = useSharedValue(0);
  const [scroll] = useState(() => ({ y, moved }));

  // the height only grows: the keyboard shrinking the page must not squash the water
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (!s.measured || width !== s.width || height > s.height ? { width, height, measured: true } : s));
  };

  return (
    <View style={[styles.fill, { backgroundColor: c.ground }, style]} onLayout={onLayout}>
      {effect && <Water width={size.width} height={size.height} scroll={scroll} />}
      <Ctx.Provider value={scroll}>{children}</Ctx.Provider>
    </View>
  );
}

/** Fixed to the screen, as on the site: it does not travel with the page */
function Water({ width, height, scroll }: { width: number; height: number; scroll: Scroll }) {
  const { c, still } = useTheme();
  const focused = useIsFocused();
  const density = PixelRatio.get();
  const shrink = Math.min(0.5, Math.sqrt(POINTS / Math.max(1, width * height)));
  const w = Math.max(1, Math.round(width * shrink)) / density;
  const h = Math.max(1, Math.round(height * shrink)) / density;
  const scale = width / w;

  const palette = WATER_PALETTE[c.scheme];
  const rgb = (hex: string) => rgba(hex).slice(0, 3);
  const fixed = {
    res: [w, h], px: density,
    cPaper: rgb(palette.cPaper), cTray: rgb(palette.cTray), cLight: rgb(palette.cLight), cLeakA: rgb(palette.cLeakA), cLeakB: rgb(palette.cLeakB),
    leakA: palette.leakA, leakB: palette.leakB, causticAmt: palette.causticAmt, moon: palette.moon,
  };

  const t = useSharedValue(clock.value);
  const waited = useSharedValue(0);
  const { moved } = scroll;
  const frame = useFrameCallback((info) => {
    // the frames go to the scrolling while a page moves
    if (performance.now() - moved.value < 150) return;
    waited.value += info.timeSincePreviousFrame ?? 0;
    if (waited.value < 1000 / FPS - 4) return;
    clock.value += (Math.min(waited.value, 100) / 1000) * SPEED;
    waited.value = 0;
    t.value = clock.value;
  }, false);
  useEffect(() => { frame.setActive(focused && !still); }, [frame, focused, still]);

  const uniforms = useDerivedValue(() => ({ ...fixed, t: t.value }));
  // The small canvas is pinned to the top left and scaled up from there. Right to left (Arabic, Urdu) React Native
  // turns `left` into `right`, which put it at the right edge, growing off the screen: the water vanished (Audit #1,
  // Issue 5). The wrapper keeps this one view left to right in every language.
  return (
    <View pointerEvents="none" style={styles.ltr}>
      <Canvas
        pointerEvents="none" opaque colorSpace="srgb" android={{ surfaceType: 'TextureView' }}
        style={[styles.canvas, { width: w, height: h, transform: [{ scale }] }]}
      >
        <Fill>
          <Shader source={effect!} uniforms={uniforms} />
        </Fill>
      </Canvas>
    </View>
  );
}

/** How far the page in front is scrolled (the floating header watches it) */
export const usePageScrollY = () => useContext(Ctx)?.y;

/**
 * Tells the page how a list on it is scrolled (the header's veil and the water listen). Spread the result on an
 * Animated.ScrollView or Animated.FlatList (from react-native-reanimated). Screen does this by itself.
 */
export function useBackdropScroll() {
  const page = useContext(Ctx);
  const offset = useSharedValue(0);
  const focused = useRef(false);

  const send = useCallback(() => {
    if (page && focused.current) page.y.value = offset.value;
  }, [page, offset]);

  // tabs share one page: the tab in front says how far it is scrolled
  useFocusEffect(useCallback(() => {
    focused.current = true;
    send();
    return () => { focused.current = false; };
  }, [send]));

  const onScroll = useAnimatedScrollHandler((e) => {
    offset.value = e.contentOffset.y;
    if (page) {
      page.y.value = offset.value;
      page.moved.value = performance.now();
    }
  });

  return { onScroll, scrollEventThrottle: 16 };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  ltr: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, direction: 'ltr', overflow: 'hidden' },
  canvas: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
});
