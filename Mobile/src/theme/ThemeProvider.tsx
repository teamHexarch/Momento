import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, useColorScheme, View, type LayoutChangeEvent } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { Canvas, Image, makeImageFromView, type SkImage } from '@shopify/react-native-skia';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { moonlight, motion, shore, type Palette } from './tokens';
import { store } from '@/store';

export type ThemeChoice = 'light' | 'dark' | 'system';
type Theme = {
  c: Palette; choice: ThemeChoice; setChoice: (t: ThemeChoice) => void; toggle: () => void;
  /** Reduce motion: the app's own switch, or the phone's setting */
  still: boolean;
  /** true when the phone asks for it, so the app's switch can't turn it off */
  stillByPhone: boolean;
  setStill: (b: boolean) => void;
};

const Ctx = createContext<Theme | null>(null);

/** Light, dark or the phone's setting; kept between launches like the site's momento-theme */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoiceState] = useState<ThemeChoice>(() => (store.get('theme') as ThemeChoice) || 'system');
  const [stillChoice, setStillState] = useState<boolean>(() => store.get('still') === '1');
  const [stillByPhone, setStillByPhone] = useState(false);
  const still = stillChoice || stillByPhone;
  const target = choice === 'dark' || (choice === 'system' && system === 'dark');
  const { dark, view, onLayout, overlay } = useCrossFade(target, still);
  const c = dark ? moonlight : shore;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStillByPhone).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStillByPhone);
    return () => sub.remove();
  }, []);
  useEffect(() => { SystemUI.setBackgroundColorAsync(c.ground).catch(() => {}); }, [c.ground]);

  const setChoice = useCallback((t: ThemeChoice) => { setChoiceState(t); store.set('theme', t); }, []);
  const toggle = useCallback(() => setChoice(target ? 'light' : 'dark'), [target, setChoice]);
  const setStill = useCallback((b: boolean) => { setStillState(b); store.set('still', b ? '1' : '0'); }, []);

  const value = useMemo(() => ({ c, choice, setChoice, toggle, still, stillByPhone, setStill }), [c, choice, setChoice, toggle, still, stillByPhone, setStill]);
  return (
    <Ctx.Provider value={value}>
      <View style={styles.fill}>
        <View ref={view} onLayout={onLayout} collapsable={false} style={[styles.fill, { backgroundColor: c.ground }]}>{children}</View>
        {overlay}
      </View>
    </Ctx.Provider>
  );
}

/** The site's theme change: a picture of the old colours lies over the new ones and fades away */
function useCrossFade(target: boolean, still: boolean) {
  const [dark, setDark] = useState(target);
  const [shot, setShot] = useState<SkImage | null>(null);
  const size = useRef({ width: 0, height: 0 });
  const view = useRef<ComponentRef<typeof View>>(null);
  const opacity = useSharedValue(1);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEffect(() => {
    if (target === dark) return;
    if (still) { setDark(target); return; }
    let cancelled = false;
    let switched = false;
    const run = async () => {
      const image = await makeImageFromView(view as never);
      if (cancelled) return;
      if (!image) { setDark(target); return; }
      opacity.value = 1;
      setShot(image);
      // the picture needs a few frames to be on screen before the colours change under it
      for (let i = 0; i < 4; i++) await new Promise((done) => requestAnimationFrame(done));
      if (cancelled) return;
      switched = true;
      setDark(target);
      opacity.value = withTiming(0, { duration: motion.themeFade, easing: Easing.bezier(...motion.ease.out) }, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(setShot, null);
      });
    };
    run().catch(() => { if (!cancelled) { setShot(null); setDark(target); } });
    return () => { cancelled = true; if (!switched) setShot(null); };
  }, [target]);

  const onLayout = useCallback((e: LayoutChangeEvent) => { size.current = e.nativeEvent.layout; }, []);
  const overlay = shot && (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, fade]}>
      <Canvas style={styles.fill} colorSpace="srgb">
        <Image image={shot} x={0} y={0} width={size.current.width} height={size.current.height} fit="fill" />
      </Canvas>
    </Animated.View>
  );
  return { dark, view, onLayout, overlay };
}

export function useTheme(): Theme {
  const t = useContext(Ctx);
  if (!t) throw new Error('useTheme outside ThemeProvider');
  return t;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
