import { useEffect, useMemo, useRef, useState, type ComponentRef, type DependencyList } from 'react';
import { PixelRatio, StyleSheet, type StyleProp, type View, type ViewStyle } from 'react-native';
import Animated, { measure, runOnUI, useAnimatedReaction, useAnimatedRef, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Canvas, FilterMode, Fill, ImageShader, makeImageFromView, MipmapMode, Shader, Skia, type SkImage } from '@shopify/react-native-skia';
import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';
import { lensesOut, waterTex } from '../Backdrop';
import { dockLook, flatLook, lensLook, NO_DOCK, NO_TRACK, railLook } from './lens';
import { rgba, type Rgba } from './material';
import { LENS } from './shaders';

const effect = Skia.RuntimeEffect.Make(LENS);
const blank: SkImage | null = (() => { const s = Skia.Surface.Make(1, 1); return s ? s.makeImageSnapshot() : null; })();
const sampling = { filter: FilterMode.Linear, mipmap: MipmapMode.None };
const NONE = [0, 0, 0, 0];

/** The lens on its control, in points from the control's top left: its middle, and half its width and height */
export type LensPlace = { x: number; y: number; w: number; h: number };
/** The coloured part of a control's track: where it is, and how strongly it shows */
export type LensFill = { box: readonly [number, number, number, number]; alpha: number };
export type Picture = { image: SkImage | null; scale: SharedValue<number> };

/**
 * A picture of a control's words and icons for the lens to magnify, taken again when `deps` change: how they look, never
 * which is chosen (they look the same), or it would be taken just as the glass settles
 */
export function usePicture(width: number, deps: DependencyList) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [image, setImage] = useState<SkImage | null>(null);
  const scale = useSharedValue(1);
  useEffect(() => {
    if (!width) return;
    let live = true;
    const timer = setTimeout(() => {
      makeImageFromView(ref as never).then((next) => {
        if (!live || !next) return;
        scale.value = next.width() / width;
        setImage(next);
      }).catch(() => {});
    }, motion.navFade + 60);
    return () => { live = false; clearTimeout(timer); };
  }, [width, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  // the old picture goes only once the new one has long been on the canvas: drawn after it's gone, the lens is black
  useEffect(() => {
    if (!image) return;
    return () => { setTimeout(() => image.dispose(), 3000); };
  }, [image]);
  return { ref, picture: useMemo<Picture>(() => ({ image, scale }), [image, scale]) };
}

/**
 * The app's one sliding lens: a drop of clear glass that magnifies and bends what it passes (the dock, tab rows,
 * switches, sliders). Put it over the control, as its sibling or last child; the control moves `place`, opens it with
 * `open` (0 hidden, 1 out) and fades its own resting pill or knob by `shown`.
 */
export function GlassLens({ width, height, out, place, open, shown, ground, picture, track, fill, fillColor, inkOn, dock, style }: {
  /** the control's size, and how far round it the lens may reach (its shadow too) */
  width: number; height: number; out: number;
  place: SharedValue<LensPlace>; open: SharedValue<number>;
  /** set to 1 once the lens can be seen, for a lens put up only while it's used */
  shown?: SharedValue<number>;
  /** what the control lies on (see useGround); the dock by default */
  ground?: Rgba;
  picture?: Picture;
  /** the control's track: one flat colour, or (none given) the bar's own glass, as railStyle paints it */
  track?: { box: readonly [number, number, number, number]; color?: string };
  fill?: SharedValue<LensFill>; fillColor?: string;
  /** the words' colour where the fill has reached them */
  inkOn?: string;
  /** the bar of glass the control lies in, and the round button raised on it (`bead`: middle and radius) with its icon */
  dock?: { pane: readonly [number, number, number, number]; bead: readonly [number, number, number]; mark: Picture; markSize: number };
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const at = useAnimatedRef<Animated.View>();
  useEffect(() => {
    if (!shown) return;
    // the canvas needs a frame or two before it draws: the knob stays until then
    const timer = setTimeout(() => { shown.value = withTiming(1, { duration: 70 }); }, 34);
    return () => { clearTimeout(timer); shown.value = 0; };
  }, [shown]);

  const [tx, ty, tw, th] = track?.box ?? NONE;
  const [px, py, pw, ph] = dock?.pane ?? NONE;
  const [bx, by, br] = dock?.bead ?? NONE;
  const fixed = useMemo(() => ({
    ...lensLook(c, 1 / PixelRatio.get(), ground), ...NO_TRACK, ...NO_DOCK,
    ...(track && (track.color ? flatLook(track.color) : railLook(c))),
    ...(dock && dockLook(c, [px + out, py + out, pw, ph], [bx + out, by + out, br], dock.markSize)),
    uRow: [out, out],
    uBar: [tx + out, ty + out, tw, th],
    uSize: [width + out * 2, height + out * 2],
    uInkOn: inkOn ? rgba(inkOn) : NONE,
  }), [c, ground, out, width, height, tx, ty, tw, th, track?.color, inkOn, px, py, pw, ph, bx, by, br, dock?.markSize]); // eslint-disable-line react-hooks/exhaustive-deps
  const paint = useMemo(() => (fillColor ? rgba(fillColor) : NONE), [fillColor]);

  const counted = useSharedValue(false);
  useAnimatedReaction(() => open.value > 0.01, (now) => {
    if (now === counted.value) return;
    counted.value = now;
    lensesOut.value += now ? 1 : -1;
  });
  useEffect(() => () => { runOnUI(() => { 'worklet'; if (counted.value) { counted.value = false; lensesOut.value -= 1; } })(); }, [counted]);

  const markScale = dock?.mark.scale;
  const uniforms = useDerivedValue(() => {
    const o = open.value * (shown ? shown.value : 1);
    const tex = waterTex.value;
    let seen = { uWater: 0, uOrigin: [0, 0], uTexScale: 1, uTexSize: [1, 1] };
    if (o > 0.002 && tex.image) {
      const m = measure(at);
      if (m) seen = { uWater: 1, uOrigin: [m.pageX - tex.x, m.pageY - tex.y], uTexScale: tex.scale, uTexSize: [tex.w, tex.h] };
    }
    const p = place.value;
    const f = fill?.value;
    return {
      ...fixed, ...seen,
      uLabelScale: picture?.scale.value ?? 1,
      uMarkScale: markScale?.value ?? 1,
      uCenter: [out + p.x, out + p.y],
      uHalf: [Math.max(p.w, 1), Math.max(p.h, 1)],
      uOpen: Math.min(Math.max(o, 0), 1),
      uFill: f ? [f.box[0] + out, f.box[1] + out, f.box[2], f.box[3]] : [0, 0, 0, 0],
      uFillColor: [paint[0]!, paint[1]!, paint[2]!, f ? paint[3]! * Math.min(Math.max(f.alpha, 0), 1) : 0],
    };
  });
  const water = useDerivedValue(() => waterTex.value.image ?? blank);

  if (!effect) return null;
  return (
    <Animated.View ref={at} pointerEvents="none" style={[styles.lens, { start: -out, top: -out, width: width + out * 2, height: height + out * 2 }, style]}>
      <Canvas pointerEvents="none" colorSpace="srgb" style={StyleSheet.absoluteFill}>
        <Fill>
          <Shader source={effect} uniforms={uniforms}>
            <ImageShader image={water} sampling={sampling} />
            <ImageShader image={picture?.image ?? blank} tx="decal" ty="decal" sampling={sampling} />
            <ImageShader image={dock?.mark.image ?? blank} tx="decal" ty="decal" sampling={sampling} />
          </Shader>
        </Fill>
      </Canvas>
    </Animated.View>
  );
}

/** Puts a lens up only while its control is used: a page of switches would otherwise keep a canvas for each */
export function useAwake(after = 2500) {
  const [awake, setAwake] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const wake = () => { clearTimeout(timer.current); setAwake(true); };
  const rest = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setAwake(false), after); };
  return { awake, wake, rest };
}

/** If the lens shader can't be made, the controls keep their own pill and knob */
export const hasLens = !!effect;

const styles = StyleSheet.create({ lens: { position: 'absolute' } });
