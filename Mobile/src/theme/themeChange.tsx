import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Canvas, Fill, Shader } from '@shopify/react-native-skia';
import { cancelAnimation, Easing, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { WATER_PALETTE } from '@/ui/glass/shaders';
import { moonlight, shore } from './tokens';
import { WAVE_HOLD, WAVE_IN, WAVE_OUT, WAVE_SWITCH_AT, waveEffect } from './wave';

/** A point on the screen */
export type From = { x: number; y: number };

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/**
 * The theme change (Issue 3): a wave in the new page colour runs up the screen the moment the choice is made; while it
 * covers the page the app is redrawn in the new colours underneath, and once those are on screen the wave runs back
 * down. Nothing waits for a picture of the screen, which took about a second. With reduce motion on, the colours just
 * change.
 */
export function useThemeChange(target: boolean, still: boolean) {
  // the wave starts from the foot of the screen, wherever the finger was
  const change = useCallback((apply: () => void, _dark: boolean, _from?: From) => apply(), []);
  const [dark, setDark] = useState(target);
  const [colours, setColours] = useState<{ tint: number[]; foam: number[] } | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const view = useRef<ComponentRef<typeof View>>(null);
  /** set when the colours have been switched under the wave and it should run back once they're on screen */
  const backWhenDrawn = useRef(false);
  const started = useRef(0);
  const level = useSharedValue(0);
  const back = useSharedValue(0);
  const time = useSharedValue(0);

  useEffect(() => {
    if (target === dark) return;
    if (still || !waveEffect) { setDark(target); return; }
    started.current = Date.now();
    const water = WATER_PALETTE[target ? 'dark' : 'light'];
    setColours({ tint: rgb((target ? moonlight : shore).ground), foam: rgb(target ? water.cLight : '#FFFFFF') });
    cancelAnimation(level);
    level.value = 0;
    level.value = withTiming(1.12, { duration: WAVE_IN, easing: Easing.out(Easing.cubic) });
    back.value = 0;
    time.value = 0;
    time.value = withTiming(30, { duration: 30000, easing: Easing.linear });
    const timer = setTimeout(() => { backWhenDrawn.current = true; setDark(target); }, WAVE_SWITCH_AT);
    return () => clearTimeout(timer);
  }, [target]);

  // Runs once the new colours are committed; two frames later they're on screen under the wave, which then runs back.
  useEffect(() => {
    if (!backWhenDrawn.current) return;
    backWhenDrawn.current = false;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const wait = Math.max(0, WAVE_HOLD - (Date.now() - started.current));
        const out = { duration: WAVE_OUT, easing: Easing.inOut(Easing.cubic) };
        back.value = withDelay(wait, withTiming(1, out));
        level.value = withDelay(wait, withTiming(-0.1, out, (finished) => {
          'worklet';
          if (!finished) return;
          cancelAnimation(time);
          scheduleOnRN(setColours, null);
        }));
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [dark]);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ width, height });
  }, []);
  const { width, height } = size;
  const tint = colours?.tint ?? [0, 0, 0];
  const foam = colours?.foam ?? [1, 1, 1];
  const uniforms = useDerivedValue(() => ({ size: [width, height], level: level.value, time: time.value, back: back.value, tint, foam }));
  const overlay = colours && waveEffect && (
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill} colorSpace="srgb">
      <Fill>
        <Shader source={waveEffect} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
  return { dark, change, view, onLayout, overlay };
}
