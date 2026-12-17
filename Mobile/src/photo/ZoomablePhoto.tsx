import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDecay, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import type { Photo } from '@/api';
import { useTheme } from '@/theme/ThemeProvider';
import { spring } from '@/theme/tokens';
import { imageUri } from '@/ui/imageUri';
import { SCREEN_LEFT } from '@/ui/rtl';
import { fitRect, shapeOf } from '@/ui/zoom';
import { bounds, clamp, dragged, MAX_ZOOM, settle, soft, zoomAt, ZOOMED } from './zoomMath';

/** Back inside its edges, or back to whole: quick, and a touch springy */
const SETTLE = spring(18, 0.86);
/** The heart a double tap gives: pops up past its size and settles */
const POP = spring(13, 0.42);
const HEART = 104;

/**
 * One photo full size, in the pager (see src/app/photo/[id].tsx). Two fingers zoom it, up to 4 times, round the point
 * between them; zoomed, one finger moves it about, stopping at its edges with a little give, and the pager holds still
 * (`onZoom`). Pinched smaller than whole, it springs back. A tap shows or hides the bars once it's plain it wasn't a
 * double tap. A double tap likes it (❤️, never taking a like back) with a heart where the finger was; zoomed in, a
 * double tap zooms back out instead, as that's what a double tap on a zoomed photo is usually for.
 */
export const ZoomablePhoto = memo(function ZoomablePhoto({ photo, width, height, label, active, onTap, onLike, onZoom, onLoaded }: {
  photo: Photo; width: number; height: number; label: string;
  /** the page shown: one swiped away goes back to whole */
  active: boolean;
  onTap: () => void;
  /** a double tap likes it; without, a double tap only zooms back out (Deleted and Hidden) */
  onLike?: (id: string) => void;
  onZoom: (zoomed: boolean) => void;
  onLoaded: (id: string, width: number, height: number) => void;
}) {
  const { still } = useTheme();
  const [shape, setShape] = useState(() => shapeOf(photo.id));
  const [hearts, setHearts] = useState<{ key: number; x: number; y: number }[]>([]);

  const page = useMemo(() => ({ width, height }), [width, height]);
  // the picture shown whole: what can be moved about once zoomed (the whole page, until its shape is known)
  const box = useMemo(() => (shape ? fitRect(shape, width, height) : page), [shape, width, height, page]);

  const s = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  /** the pinch's own scale, before it resists past the limits */
  const raw = useSharedValue(1);
  const pinching = useSharedValue(false);
  const panOn = useSharedValue(false);
  const fx = useSharedValue(0);
  const fy = useSharedValue(0);

  const rest = useCallback((to: { s: number; tx: number; ty: number }) => {
    'worklet';
    raw.set(to.s);
    if (still) { s.set(to.s); tx.set(to.tx); ty.set(to.ty); return; }
    s.set(withSpring(to.s, SETTLE));
    tx.set(withSpring(to.tx, SETTLE));
    ty.set(withSpring(to.ty, SETTLE));
  }, [still, raw, s, tx, ty]);

  /** let go of a drag: past an edge it springs back inside; inside, it glides on and stops at the edge with a bounce */
  const glide = useCallback((v: SharedValue<number>, bound: number, speed: number) => {
    'worklet';
    if (Math.abs(v.value) > bound) v.set(still ? clamp(v.value, bound) : withSpring(clamp(v.value, bound), SETTLE));
    else if (bound > 0 && !still) v.set(withDecay({ velocity: speed, clamp: [-bound, bound], rubberBandEffect: true, rubberBandFactor: 0.7 }));
  }, [still]);

  // swiped to another photo: this one is whole again for when it comes back
  useEffect(() => {
    if (active) return;
    cancelAnimation(s); cancelAnimation(tx); cancelAnimation(ty);
    s.set(1); tx.set(0); ty.set(0); raw.set(1);
  }, [active, s, tx, ty, raw]);

  // the pager stops while the photo is pinched or zoomed, and pages again once it's whole
  useAnimatedReaction(() => pinching.value || s.value > ZOOMED, (now, before) => {
    // (a page drawn whole says nothing: the one zoomed beside it may still be)
    if (now !== before && (now || before !== null)) scheduleOnRN(onZoom, now);
  }, [onZoom]);
  useAnimatedReaction(() => s.value > ZOOMED, (now) => { panOn.set(now); });

  const pinch = usePinchGesture({
    onActivate: (e) => {
      'worklet';
      cancelAnimation(s); cancelAnimation(tx); cancelAnimation(ty);
      raw.set(s.value);
      fx.set(e.focalX);
      fy.set(e.focalY);
      pinching.set(true);
    },
    onUpdate: (e) => {
      'worklet';
      raw.set(raw.get() * e.scaleChange);
      const z = zoomAt({ s: s.value, tx: tx.value, ty: ty.value }, soft(raw.value), e.focalX, e.focalY, page);
      // and follows the fingers as they move together
      tx.set(z.tx + e.focalX - fx.value);
      ty.set(z.ty + e.focalY - fy.value);
      s.set(z.s);
      fx.set(e.focalX);
      fy.set(e.focalY);
    },
    onDeactivate: () => {
      'worklet';
      rest(settle({ s: s.value, tx: tx.value, ty: ty.value }, fx.value, fy.value, page, box));
    },
    onFinalize: () => { 'worklet'; pinching.set(false); },
  });

  const pan = usePanGesture({
    enabled: panOn, averageTouches: true,
    onActivate: () => { 'worklet'; cancelAnimation(tx); cancelAnimation(ty); },
    onUpdate: (e) => {
      'worklet';
      // two fingers: the pinch moves it
      if (pinching.value) return;
      const b = bounds(s.value, page, box);
      tx.set(dragged(tx.value, e.changeX, b.x));
      ty.set(dragged(ty.value, e.changeY, b.y));
    },
    onDeactivate: (e) => {
      'worklet';
      // still settling from a pinch past the limits: that takes it where it goes
      if (pinching.value || s.value > MAX_ZOOM || s.value <= ZOOMED) return;
      const b = bounds(s.value, page, box);
      glide(tx, b.x, e.velocityX);
      glide(ty, b.y, e.velocityY);
    },
  });

  const heart = useCallback((x: number, y: number) => {
    if (!onLike) return;
    setHearts((h) => [...h.slice(-2), { key: Date.now(), x, y }]);
    onLike(photo.id);
  }, [onLike, photo.id]);
  const doubleTap = useTapGesture({
    numberOfTaps: 2, maxDelay: 260,
    onActivate: (e) => {
      'worklet';
      if (s.value > ZOOMED) rest({ s: 1, tx: 0, ty: 0 });
      else scheduleOnRN(heart, e.x, e.y);
    },
  });
  const tap = useTapGesture({ onActivate: () => { 'worklet'; scheduleOnRN(onTap); } });
  const taps = useExclusiveGestures(doubleTap, tap);
  const gesture = useSimultaneousGestures(pinch, pan, taps);

  const zoomed = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: s.value }] }));
  const gone = useCallback((key: number) => setHearts((h) => h.filter((x) => x.key !== key)), []);

  return (
    <GestureDetector gesture={gesture}>
      <View
        collapsable={false} style={{ width, height, overflow: 'hidden' }}
        accessible accessibilityRole="image" accessibilityLabel={label}
        accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate') onTap(); }}
      >
        <Animated.View style={[StyleSheet.absoluteFill, zoomed]}>
          <Image
            // decoded at a few times the screen's size, so it's still sharp zoomed in, but never at a huge photo's full
            // size (a bitmap that big can't be drawn on Android)
            source={{ uri: imageUri(photo.url) }} style={{ width, height }} resizeMode="contain" resizeMethod="resize" resizeMultiplier={2.5}
            onLoad={(e) => {
              const { width: w, height: h } = e.nativeEvent.source;
              if (w > 0 && h > 0) setShape(w / h);
              onLoaded(photo.id, w, h);
            }}
          />
        </Animated.View>
        {hearts.map((h) => <Heart key={h.key} id={h.key} x={h.x} y={h.y} still={still} onDone={gone} />)}
      </View>
    </GestureDetector>
  );
});

/** The heart of a double tap: springs up where the finger was, tilted a little, then rises as it fades */
function Heart({ id, x, y, still, onDone }: { id: number; x: number; y: number; still: boolean; onDone: (id: number) => void }) {
  const k = useSharedValue(still ? 1 : 0);
  const o = useSharedValue(1);
  const tilt = ((id % 3) - 1) * 10;
  useEffect(() => {
    if (!still) k.set(withSpring(1, POP));
    o.set(withDelay(still ? 350 : 520, withTiming(0, { duration: 240 }, (done) => { 'worklet'; if (done) scheduleOnRN(onDone, id); })));
  }, [still, k, o, id, onDone]);
  const style = useAnimatedStyle(() => ({
    opacity: o.value,
    transform: [{ translateY: -24 * (1 - o.value) }, { scale: 0.2 + 0.8 * k.value }, { rotate: `${tilt}deg` }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.heart, { [SCREEN_LEFT]: x - HEART / 2, top: y - HEART / 2 }, style]}>
      <Svg width={HEART} height={HEART} viewBox="0 0 24 24">
        <Path
          d="M12 20.6s-7.6-4.5-9.5-9.3C1 7.6 3.2 4.4 6.6 4.4c2.1 0 3.6 1.1 5.4 3.2 1.8-2.1 3.3-3.2 5.4-3.2 3.4 0 5.6 3.2 4.1 6.9-1.9 4.8-9.5 9.3-9.5 9.3z"
          fill="#FF3B5C" stroke="#FFFFFF" strokeWidth={0.9} strokeLinejoin="round"
        />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  heart: { position: 'absolute', width: HEART, height: HEART },
});
