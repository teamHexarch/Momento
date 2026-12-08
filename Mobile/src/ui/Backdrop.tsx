import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { useAnimatedScrollHandler, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import { glows } from '@/theme/tokens';
import { rgba } from './glass/material';
import { BACKDROP } from './glass/shaders';

type Scroll = { y: SharedValue<number>; range: SharedValue<number> };
const Ctx = createContext<Scroll | null>(null);

const effect = Skia.RuntimeEffect.Make(BACKDROP);
/** The glows are so soft that half as many points each way look the same and cost a quarter */
const SCALE = 2;

/**
 * A page on the website's ground: the flat colour with its five glows, opaque, so one screen never shows through
 * another as they slide. The root layout wraps every screen in one; a Page inside a Page is a plain view.
 */
export function Page({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return useContext(Ctx) ? <View style={[styles.fill, style]}>{children}</View> : <Ground style={style}>{children}</Ground>;
}

function Ground({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const window = useWindowDimensions();
  const [size, setSize] = useState({ width: window.width, height: window.height, measured: false });
  const y = useSharedValue(0);
  const range = useSharedValue(0);
  const [scroll] = useState(() => ({ y, range }));

  // the height only grows: the keyboard shrinking the page must not squash the glows
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (!s.measured || width !== s.width || height > s.height ? { width, height, measured: true } : s));
  };

  return (
    <View style={[styles.fill, { backgroundColor: c.ground }, style]} onLayout={onLayout}>
      {effect && <Glows width={size.width} height={size.height} scroll={scroll} />}
      <Ctx.Provider value={scroll}>{children}</Ctx.Provider>
    </View>
  );
}

function Glows({ width, height, scroll }: { width: number; height: number; scroll: Scroll }) {
  const { c } = useTheme();
  const fixed = {
    uScale: SCALE,
    uBase: rgba(c.ground),
    uColor: glows[c.scheme].flatMap(rgba),
    uPlace: glows.places.flatMap((g) => [g.x, g.y, g.rx, g.ry]),
    uUntil: glows.places.map((g) => g.until),
  };
  const { y, range } = scroll;
  // as on the site, the glows are placed over the whole page and travel with it
  const uniforms = useDerivedValue(() => ({
    ...fixed,
    uPage: [width, height + range.value],
    uScroll: Math.min(Math.max(y.value, 0), range.value),
  }));
  return (
    <Canvas
      pointerEvents="none" opaque colorSpace="srgb" android={{ surfaceType: 'TextureView' }}
      style={[styles.canvas, { width: width / SCALE, height: height / SCALE }]}
    >
      <Fill>
        <Shader source={effect!} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}

/** How far the page in front is scrolled (the floating header watches it) */
export const usePageScrollY = () => useContext(Ctx)?.y;

/**
 * Makes the page's glows travel with a scrolling list. Spread the result on an Animated.ScrollView or Animated.FlatList
 * (from react-native-reanimated). Screen does this by itself.
 */
export function useBackdropScroll() {
  const page = useContext(Ctx);
  const offset = useSharedValue(0);
  const travel = useSharedValue(0);
  const focused = useRef(false);
  const heights = useRef({ view: 0, content: 0 });

  const send = useCallback(() => {
    if (!page || !focused.current) return;
    page.y.value = offset.value;
    page.range.value = travel.value;
  }, [page, offset, travel]);

  // tabs share one page: the tab in front says where the glows are
  useFocusEffect(useCallback(() => {
    focused.current = true;
    send();
    return () => { focused.current = false; };
  }, [send]));

  const measure = () => {
    const { view, content } = heights.current;
    if (!view) return;
    travel.value = Math.max(0, content - view);
    send();
  };

  const onScroll = useAnimatedScrollHandler((e) => {
    offset.value = e.contentOffset.y;
    travel.value = Math.max(0, e.contentSize.height - e.layoutMeasurement.height);
    if (page) {
      page.y.value = offset.value;
      page.range.value = travel.value;
    }
  });

  return {
    onScroll,
    scrollEventThrottle: 16,
    onLayout: (e: LayoutChangeEvent) => { heights.current.view = e.nativeEvent.layout.height; measure(); },
    onContentSizeChange: (_: number, h: number) => { heights.current.content = h; measure(); },
  };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  canvas: { position: 'absolute', left: 0, top: 0, transform: [{ scale: SCALE }], transformOrigin: 'top left' },
});
