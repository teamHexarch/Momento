import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { Canvas, Fill, Shader, Skia, type SkImage, type SkSurface } from '@shopify/react-native-skia';
import Animated, { makeMutable, measure, runOnUI, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import { rgba } from './glass/material';
import { WATER, WATER_PALETTE } from './glass/shaders';

type Scroll = { y: SharedValue<number> };
const Ctx = createContext<Scroll | null>(null);

const effect = Skia.RuntimeEffect.Make(WATER);
/**
 * About 90,000 points, scaled up, at 0.6 of real time, as the website on phones. Redrawn 60 times a second, not the
 * site's 24: on a 120 Hz phone screen a full-screen picture moving in 24 steps a second reads as dropped frames
 * (Audit #1, Issue 2), and 90,000 points 60 times a second is little work for a phone's graphics chip.
 */
const POINTS = 90000;
const FPS = 60;
/** in a window over the app: its round corners make each redraw dearer, and scrolling in it has to stay smooth */
const WINDOW_FPS = 30;
const SPEED = 0.6;
/** the glass sees the water move every this many of its frames (10 a second: it frosts slow water, and a long list of glass cards stays smooth) */
const GLASS_EVERY = 6;
/** under a window only its dimmed edge shows, so the water there is drawn this often */
const COVERED_FPS = 10;
/**
 * One clock for every page and window (WaterClock keeps it), so the water is one water: its waves run on across a
 * window's edge, and nothing jumps as a window closes. `moved` is when a page was last scrolled.
 */
const clock = makeMutable(20);
const moved = makeMutable(0);
/** how many sliding lenses are out: the water waits for them, as for scrolling, so the frames go to the glass that moves */
export const lensesOut = makeMutable(0);
/** 1 while a window is on its way out: the water it uncovers is drawn in full again before it shows */
export const uncovering = makeMutable(0);

/** Keeps the water's time, once, at the root of the app. It stands still with less motion */
export function WaterClock() {
  const { still } = useTheme();
  const frame = useFrameCallback((info) => {
    // the frames go to the scrolling while a page moves, and to the glass while it slides
    if (lensesOut.value > 0 || performance.now() - moved.value < 150) return;
    clock.value += (Math.min(info.timeSincePreviousFrame ?? 0, 100) / 1000) * SPEED;
  }, false);
  useEffect(() => { frame.setActive(!still); }, [frame, still]);
  return null;
}

const KEPT = 3;
const pastWater = makeMutable<SkImage[]>([]);
/**
 * The water the glass looks through: the page in front draws it again, small, each time it moves, and says where on
 * the screen it lies. Glass bends this, where it stands (see GlassSurface). Half the size of the water on screen in
 * each direction: glass frosts what it shows, and a smaller picture is already soft.
 */
export type WaterTexture = { image: SkImage | null; x: number; y: number; scale: number; w: number; h: number };
export const waterTex = makeMutable<WaterTexture>({ image: null, x: 0, y: 0, scale: 1, w: 1, h: 1 });
/** counted up by a pane that moves by itself (Sheet), so glass finds its place again over water that stands still */
export const glassMoved = makeMutable(0);
const texSurface = makeMutable<SkSurface | null>(null);

/**
 * A page on the website's water, opaque, so one screen never shows through another as they slide. The root layout wraps
 * every screen in one; a Page inside a Page is a plain view.
 */
export function Page({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return useContext(Ctx) ? <View style={[styles.fill, style]}>{children}</View> : <Ground style={style}>{children}</Ground>;
}

/**
 * The water inside a window over the app (Bubble). It is the screen's own water, in its place: `box` is where the
 * window stands on a screen of `width` by `height`, so the waves run on from the page around it, and glass on that
 * page still looks at the right water.
 */
export function WindowPage({ box, children }: { box: { x: number; y: number; width: number; height: number }; children: ReactNode }) {
  const { c } = useTheme();
  const y = useSharedValue(0);
  const [scroll] = useState(() => ({ y }));
  return (
    <View style={[styles.fill, { backgroundColor: c.ground }]}>
      {effect && box.height > 0 && (
        <View pointerEvents="none" style={styles.ltr}>
          <View style={{ width: box.width, height: box.height, transform: [{ translateX: -box.x }, { translateY: -box.y }] }}>
            <Water width={box.width} height={box.height} fps={WINDOW_FPS} />
          </View>
        </View>
      )}
      <Ctx.Provider value={scroll}>{children}</Ctx.Provider>
    </View>
  );
}

function Ground({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const window = useWindowDimensions();
  const [size, setSize] = useState({ width: window.width, height: window.height, measured: false });
  const y = useSharedValue(0);
  const [scroll] = useState(() => ({ y }));

  // the height only grows: the keyboard shrinking the page must not squash the water
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (!s.measured || width !== s.width || height > s.height ? { width, height, measured: true } : s));
  };

  return (
    <View style={[styles.fill, { backgroundColor: c.ground }, style]} onLayout={onLayout}>
      {effect && <Water width={size.width} height={size.height} />}
      <Ctx.Provider value={scroll}>{children}</Ctx.Provider>
    </View>
  );
}

/** Fixed to the screen, as on the site: it does not travel with the page */
function Water({ width, height, fps = FPS }: { width: number; height: number; fps?: number }) {
  const { c } = useTheme();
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

  // the same water, small, for the glass
  const at = useAnimatedRef<Animated.View>();
  const tw = Math.max(1, Math.round(width * shrink * 0.5));
  const th = Math.max(1, Math.round(height * shrink * 0.5));
  const colours = [palette.cPaper, palette.cTray, palette.cLight, palette.cLeakA, palette.cLeakB].flatMap(rgb);
  const tail = [palette.leakA, palette.leakB, palette.causticAmt, palette.moon];
  const paint = (tt: number) => {
    'worklet';
    let surface = texSurface.value;
    if (!surface || surface.width() !== tw || surface.height() !== th) {
      surface?.dispose();
      surface = Skia.Surface.MakeOffscreen(tw, th);
      texSurface.value = surface;
    }
    if (!surface || !effect) return;
    const brush = Skia.Paint();
    brush.setShader(effect.makeShader([tw, th, tt, 1, ...colours, ...tail]));
    surface.getCanvas().drawPaint(brush);
    surface.flush();
    const image = surface.makeImageSnapshot();
    const where = measure(at);
    // a pane may still draw the last picture once more, and one that's gone draws black: the last few are kept
    const kept = waterTex.value.image ? [...pastWater.value, waterTex.value.image] : pastWater.value;
    waterTex.value = { image, x: where?.pageX ?? 0, y: where?.pageY ?? 0, scale: tw / width, w: tw, h: th };
    if (kept.length > KEPT) kept.shift()!.dispose();
    pastWater.value = kept;
  };

  const t = useSharedValue(clock.value);
  const ticks = useSharedValue(0);
  const front = useSharedValue(focused);
  useEffect(() => { front.value = focused; }, [front, focused]);
  useAnimatedReaction(() => clock.value, (now) => {
    // as often as this water is worth drawing; a hair less, so a frame that comes early isn't skipped
    const often = front.value || uncovering.value ? fps : COVERED_FPS;
    if (now > t.value && now - t.value < SPEED / often - 0.004) return;
    t.value = now;
    if (!front.value) return;
    // the glass frosts the water, so it needn't follow every frame of it
    ticks.value = (ticks.value + 1) % Math.round((GLASS_EVERY * fps) / FPS);
    if (ticks.value === 0) paint(now);
  });
  // still water (or a page just come to the front) is drawn for the glass once, as it stands
  useEffect(() => {
    if (!focused) return;
    const id = setTimeout(() => runOnUI(paint)(clock.value), 50);
    return () => clearTimeout(id);
  }, [focused, c.scheme, tw, th]); // eslint-disable-line react-hooks/exhaustive-deps

  const uniforms = useDerivedValue(() => ({ ...fixed, t: t.value }));


  // The small canvas is pinned to the top left and scaled up from there. Right to left (Arabic, Urdu) React Native
  // turns `left` into `right`, which put it at the right edge, growing off the screen: the water vanished (Audit #1,
  // Issue 5). The wrapper keeps this one view left to right in every language.
  return (
    <Animated.View ref={at} collapsable={false} pointerEvents="none" style={[styles.ltr, { backgroundImage: c.still }]}>
      <Canvas
        // not `opaque`: an opaque surface is black until its first frame, and goes dark while a window fades
        pointerEvents="none" colorSpace="srgb" android={{ surfaceType: 'TextureView' }}
        style={[styles.canvas, { width: w, height: h, transform: [{ scale }] }]}
      >
        <Fill>
          <Shader source={effect!} uniforms={uniforms} />
        </Fill>
      </Canvas>
    </Animated.View>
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
      moved.value = performance.now();
    }
  });

  return { onScroll, scrollEventThrottle: 16 };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  ltr: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, direction: 'ltr', overflow: 'hidden' },
  canvas: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
});
