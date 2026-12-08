import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import { Canvas, Fill, ImageShader, Shader, Skia, useImage } from '@shopify/react-native-skia';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useDerivedValue, useFrameCallback, withDecay, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { sunNow } from '../geo';
import { limit, project } from './math';
import { GLOBE } from './shader';

const effect = Skia.RuntimeEffect.Make(GLOBE);
const SPIN = 2.5;   // degrees a second, at rest
const MARK = { width: 160, height: 100 };

/** Where the globe is looking and how big it is: shared with the UI thread, so turning it is smooth */
export type GlobeCamera = { lat: SharedValue<number>; lng: SharedValue<number>; radius: SharedValue<number> };

export type GlobeProps = {
  camera: GlobeCamera;
  width: number;
  height: number;
  sizes: { rest: number; min: number; handoff: number };
  /** turns slowly on its own */
  spinning: boolean;
  /** a hand took hold of it, or let go */
  onTouch: (down: boolean) => void;
  /** pinched in far enough for the flat map to take over */
  onZoomedIn: () => void;
  /** things standing on the surface (GlobeMark) */
  children?: ReactNode;
};

export function Globe({ camera, width, height, sizes, spinning, onTouch, onZoomedIn, children }: GlobeProps) {
  const { lat, lng, radius } = camera;
  const day = useImage(require('../../../assets/globe/day.jpg'));
  const night = useImage(require('../../../assets/globe/night.jpg'));

  // The sun moves a quarter of a degree a minute
  const [sun, setSun] = useState(() => sunNow());
  useEffect(() => { const id = setInterval(() => setSun(sunNow()), 60000); return () => clearInterval(id); }, []);

  const dayW = day?.width() ?? 1, dayH = day?.height() ?? 1, nightW = night?.width() ?? 1, nightH = night?.height() ?? 1;
  const uniforms = useDerivedValue(() => {
    const s = project(sun.lat, sun.lng, lat.value, lng.value);
    return {
      size: [width, height], radius: radius.value,
      look: [(lat.value * Math.PI) / 180, (lng.value * Math.PI) / 180],
      sun: [s.x, s.y, s.z], daySize: [dayW, dayH], nightSize: [nightW, nightH],
    };
  }, [width, height, sun, dayW, dayH, nightW, nightH]);

  const frame = useFrameCallback((info) => {
    lng.value += ((info.timeSincePreviousFrame ?? 16) / 1000) * SPIN;
  }, false);
  useEffect(() => { frame.setActive(spinning); return () => frame.setActive(false); }, [spinning, frame]);

  // One finger sideways spins it (then any direction, with momentum); a swipe up or down still scrolls the page.
  // Two fingers zoom.
  const pan = usePanGesture({
    activeOffsetX: [-8, 8], failOffsetY: [-14, 14],
    onActivate: () => { 'worklet'; cancelAnimation(lat); cancelAnimation(lng); cancelAnimation(radius); scheduleOnRN(onTouch, true); },
    onUpdate: (e) => {
      'worklet';
      const perPoint = 180 / Math.PI / radius.value;
      lng.value -= e.changeX * perPoint;
      lat.value = limit(lat.value + e.changeY * perPoint, -80, 80);
    },
    onDeactivate: (e) => {
      'worklet';
      lng.value = withDecay({ velocity: -e.velocityX * (180 / Math.PI / radius.value) });
      scheduleOnRN(onTouch, false);
    },
  });
  const pinch = usePinchGesture({
    onActivate: () => { 'worklet'; cancelAnimation(radius); cancelAnimation(lng); scheduleOnRN(onTouch, true); },
    onUpdate: (e) => { 'worklet'; radius.value = limit(radius.value * e.scaleChange, sizes.min, sizes.handoff); },
    onDeactivate: () => {
      'worklet';
      if (radius.value >= sizes.handoff * 0.9) scheduleOnRN(onZoomedIn);
      scheduleOnRN(onTouch, false);
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch);

  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false} style={StyleSheet.absoluteFill}>
        <Canvas style={StyleSheet.absoluteFill}>
          {effect && day && night ? (
            <Fill>
              <Shader source={effect} uniforms={uniforms}>
                <ImageShader image={day} tx="repeat" ty="clamp" fit="none" />
                <ImageShader image={night} tx="repeat" ty="clamp" fit="none" />
              </Shader>
            </Fill>
          ) : null}
        </Canvas>
        {children}
      </View>
    </GestureDetector>
  );
}

/** Something standing at a place on the globe (centred on it), gone while that place is round the back */
export function GlobeMark({ at, camera, width, height, children }: {
  at: { lat: number; lng: number }; camera: GlobeCamera; width: number; height: number; children: ReactNode;
}) {
  const { lat, lng, radius } = camera;
  const style = useAnimatedStyle(() => {
    const p = project(at.lat, at.lng, lat.value, lng.value);
    const x = width / 2 + p.x * radius.value - MARK.width / 2;
    const y = height / 2 - p.y * radius.value - MARK.height / 2;
    const shown = p.z > 0.08;
    // moved away altogether when hidden, so it can't be pressed through the planet
    return { opacity: shown ? Math.min(1, (p.z - 0.08) * 6) : 0, transform: [{ translateX: shown ? (I18nManager.isRTL ? -x : x) : 0 }, { translateY: shown ? y : -9999 }] };
  }, [at.lat, at.lng, width, height]);
  const start = useMemo(() => (I18nManager.isRTL ? { right: 0 } : { left: 0 }), []);
  return <Animated.View pointerEvents="box-none" style={[styles.mark, start, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  mark: { position: 'absolute', top: 0, width: MARK.width, height: MARK.height, alignItems: 'center', justifyContent: 'center' },
});
