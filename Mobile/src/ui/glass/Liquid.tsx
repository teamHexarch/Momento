import { createRef, useRef, useState, type ComponentRef } from 'react';
import { PixelRatio, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Canvas, FilterMode, Fill, ImageShader, makeImageFromView, MipmapMode, Shader, Skia, TileMode, type SkImage } from '@shopify/react-native-skia';
import { useTheme } from '@/theme/ThemeProvider';
import { glassUniforms } from './material';
import { GLASS } from './shaders';

/** The whole app, under every pop-up: what a pop-up's liquid glass looks through */
export const appRoot = createRef<ComponentRef<typeof View>>();

export type Snapshot = { image: SkImage; x: number; y: number; scale: number };

/**
 * A picture of the app as it stands, taken as a pop-up opens (the pop-up's own window isn't in it). Null when it can't
 * be taken: the pop-up then stands on its solid card.
 */
export async function snapApp(): Promise<Snapshot | null> {
  const root = appRoot.current;
  if (!root) return null;
  try {
    const [image, at] = await Promise.all([
      makeImageFromView(appRoot as never),
      new Promise<{ x: number; y: number; w: number }>((done) => root.measureInWindow((x, y, w) => done({ x, y, w }))),
    ]);
    if (!image || !at.w) return null;
    const frosted = frost(image);
    if (frosted) image.dispose();
    const out = frosted ?? image;
    return { image: out, x: at.x, y: at.y, scale: out.width() / at.w };
  } catch {
    return null;
  }
}

/** Glass frosts what's behind it. Once, small (a quarter the size, which costs little and blurs a little on its own) */
const SHRINK = 4;
const FROST = 18;   // in points
function frost(image: SkImage): SkImage | null {
  const w = Math.max(1, Math.round(image.width() / SHRINK));
  const h = Math.max(1, Math.round(image.height() / SHRINK));
  const surface = Skia.Surface.MakeOffscreen(w, h);
  if (!surface) return null;
  const paint = Skia.Paint();
  const sigma = (FROST * PixelRatio.get()) / SHRINK / 2;
  paint.setImageFilter(Skia.ImageFilter.MakeBlur(sigma, sigma, TileMode.Clamp, null));
  surface.getCanvas().drawImageRect(image, Skia.XYWHRect(0, 0, image.width(), image.height()), Skia.XYWHRect(0, 0, w, h), paint);
  surface.flush();
  const shot = surface.makeImageSnapshot();
  const plain = shot.makeNonTextureImage();
  shot.dispose();
  surface.dispose();
  return plain;
}

const effect = Skia.RuntimeEffect.Make(GLASS)!;

type Place = { x: number; y: number; w: number; h: number };
type Props = {
  snap: Snapshot; radius: number; tint: [number, number, number, number];
  /** where the card stands in the window once open, for a card that is measured scaled (a bubble, as it grows) */
  place?: Place | null;
};

/** Fills its parent (a pop-up's card) with the snapshot, seen through the app's liquid glass */
export function LiquidPane({ snap, radius, tint, place }: Props) {
  const { c } = useTheme();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [measured, setAt] = useState<Place | null>(null);
  const at = place ?? measured;
  const measure = (e: LayoutChangeEvent) => {
    if (place) return;
    const { width: w, height: h } = e.nativeEvent.layout;
    // where the card is in the window, as the snapshot is
    ref.current?.measureInWindow((x, y) => setAt({ x, y, w, h }));
  };
  return (
    <View ref={ref} collapsable={false} pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={measure}>
      {at && (
        <Canvas style={{ width: at.w, height: at.h }} colorSpace="srgb">
          <Fill>
            <Shader
              source={effect}
              uniforms={{
                ...glassUniforms({ variant: 'card', c, surface: c.ground, width: at.w, height: at.h, radius, px: 1 / PixelRatio.get() }).shader,
                uScene: 1, uOrigin: [at.x - snap.x, at.y - snap.y], uTexScale: snap.scale,
                uTexSize: [snap.image.width(), snap.image.height()], uColor: tint,
              }}
            >
              <ImageShader image={snap.image} sampling={{ filter: FilterMode.Linear, mipmap: MipmapMode.None }} />
            </Shader>
          </Fill>
        </Canvas>
      )}
    </View>
  );
}
