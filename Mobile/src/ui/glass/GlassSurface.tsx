import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  PixelRatio, Pressable, StyleSheet, View,
  type GestureResponderEvent, type LayoutChangeEvent, type PressableProps, type StyleProp, type ViewStyle,
} from 'react-native';
import { Canvas, FilterMode, Fill, ImageShader, MipmapMode, Shader, Skia, type SkImage } from '@shopify/react-native-skia';
import Animated, { measure, useAnimatedRef, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, radius as radii } from '@/theme/tokens';
import { glassColor, glassUniforms, glassWash, rgba, type GlassVariant, type Rgba } from './material';
import { GLASS } from './shaders';
import { usePageScrollY, waterTex } from '../Backdrop';

const effect = Skia.RuntimeEffect.Make(GLASS);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
/** what glass looks through before the water is drawn: nothing */
const blank: SkImage | null = (() => { const s = Skia.Surface.Make(1, 1); return s ? s.makeImageSnapshot() : null; })();
const sampling = { filter: FilterMode.Linear, mipmap: MipmapMode.None };

/** The colour glass lies on, as the website's surfaceColorOf: the page's ground, or the card or pane around it */
const Under = createContext<string | null>(null);
export function GlassBackground({ color, children }: { color: string; children: ReactNode }) {
  return <Under.Provider value={color}><Wash.Provider value={null}>{children}</Wash.Provider></Under.Provider>;
}

/** The wash of the see-through glass around, when the page's water shows through it (null: nothing shows through) */
const Wash = createContext<Rgba | null>(null);
/** What a control lies on, for its lens to bend: a colour, and how much of the water behind the page it hides */
export function useGround(): Rgba {
  const { c } = useTheme();
  const around = useContext(Under);
  const wash = useContext(Wash);
  return useMemo(() => {
    const [r, g, b] = rgba(around ?? c.ground);
    return wash ?? [r, g, b, around ? 1 : 0];
  }, [around, wash, c]);
}

export type GlassSurfaceProps = Omit<PressableProps, 'style' | 'children'> & {
  /** clear (default), primary (the sun or moon bead), tinted, danger, menu (thick), bar (pinned bars), card */
  variant?: GlassVariant;
  /** corner radius; a pill by default (28 for a card, 22 for a menu) */
  radius?: number;
  /** what the glass sits on. Default: what is around it. An rgba() with alpha makes see-through glass (over photos) */
  surface?: string;
  /** the colour of tinted or primary glass; the wash of clear glass */
  color?: string;
  /** rainbow rim 0-1; default by theme */
  iris?: number;
  /** soft pool of light at the top 0-1 */
  sheen?: number;
  /** swell when pressed (default) */
  swell?: boolean;
  /** drop shadow (default) */
  shadow?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/**
 * A pane of the website's computer glass. Size, padding and alignment come from `style`, as on a View. With onPress it
 * is a button: it swells, lights where the finger is and springs back. The shader draws once at rest.
 */
export function GlassSurface(props: GlassSurfaceProps) {
  const { c } = useTheme();
  const around = useContext(Under);
  // a card straight on the water is liquid glass; a card on a sheet or another card stays a plain, solid card
  if (props.variant !== 'card') return <Pane {...props} />;
  return onWater(props, around, c.lg.bar) ? <Pane radius={radii.card} swell={false} {...props} /> : <Card {...props} />;
}

/** Glass straight on the page's water (or on the dock, which shows it) bends it; glass on a card or a sheet bends that */
function onWater({ surface }: GlassSurfaceProps, around: string | null, bar: string) {
  return surface === undefined && (!around || around === bar);
}

function Pane({
  variant = 'clear', radius, surface, color, iris: _iris, sheen: _sheen, swell = true, shadow = true, style, children,
  onPress, onLongPress, onPressIn, onPressMove, onPressOut, onLayout, disabled, ...rest
}: GlassSurfaceProps) {
  const { c, still } = useTheme();
  const around = useContext(Under);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const through = onWater({ surface }, around, c.lg.bar);
  const under = surface ?? (variant === 'bar' ? c.lg.bar : around ?? c.ground);
  const r = radius ?? (variant === 'menu' ? radii.menu : variant === 'card' ? radii.card : radii.pill);
  // glass on top of this one, and its words, go by the colour it comes to over the page
  const fill = glassColor({ variant, c, surface: through ? c.ground : under, color });
  const wash = useMemo(() => (through ? glassWash(variant, c, color) : null), [through, variant, c, color]);
  const pressable = !!(onPress || onLongPress);

  const material = useMemo(
    () => glassUniforms({ variant, c, surface: under, color, radius: r, px: 1 / PixelRatio.get(), ...size }),
    [variant, c, under, color, r, size],
  );

  // where on the screen the pane stands, each time the water moves or the page scrolls, so it bends what's behind it
  const at = useAnimatedRef<Animated.View>();
  const scrolled = usePageScrollY();
  const seen = useDerivedValue(() => {
    const tex = waterTex.value;
    if (scrolled) void scrolled.value;
    if (!through || !tex.image) return { uScene: 0, uOrigin: [0, 0], uTexScale: 1, uTexSize: [1, 1] };
    const m = measure(at);
    if (!m) return { uScene: 0, uOrigin: [0, 0], uTexScale: 1, uTexSize: [1, 1] };
    return { uScene: 1, uOrigin: [m.pageX - tex.x, m.pageY - tex.y], uTexScale: tex.scale, uTexSize: [tex.w, tex.h] };
  });
  const image = useDerivedValue(() => (through ? waterTex.value.image : null) ?? blank);

  const swollen = useSharedValue(0);
  const light = useSharedValue(0);
  const glow = useSharedValue(0);
  const spread = useSharedValue(0);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const origin = useRef({ x: 0, y: 0, at: 0 });

  const uniforms = useDerivedValue(() => {
    const lit = light.value;
    if (lit <= 0.001 && glow.value <= 0.001) return { ...material.shader, ...seen.value };
    return {
      ...material.shader,
      ...seen.value,
      uTouch: [x.value, y.value],
      uLight: Math.max(lit, 0) * material.light,
      uGlow: Math.max(glow.value, 0) * motion.glow.amount,
      uGlowR: material.glowReach + material.glowSpread * spread.value,
    };
  });

  const grow = swell && !still && size.width ? Math.min(motion.press.scale, 1 + (2 * motion.press.grow) / size.width) - 1 : 0;
  const scale = useAnimatedStyle(() => ({ transform: [{ scale: 1 + grow * swollen.value }] }));

  const down = (e: GestureResponderEvent) => {
    const { pageX, pageY, locationX, locationY } = e.nativeEvent;
    origin.current = { x: pageX - locationX, y: pageY - locationY, at: Date.now() };
    x.value = locationX;
    y.value = locationY;
    if (glow.value < 0.08) spread.value = 0;
    swollen.value = withSpring(1, motion.spring.press);
    light.value = withSpring(1, motion.spring.lightRise);
    glow.value = withSpring(1, motion.spring.glowRise);
    spread.value = withSpring(1, motion.spring.glowSpread);
    onPressIn?.(e);
  };
  const move = (e: GestureResponderEvent) => {
    x.value = e.nativeEvent.pageX - origin.current.x;
    y.value = e.nativeEvent.pageY - origin.current.y;
    onPressMove?.(e);
  };
  const up = (e: GestureResponderEvent) => {
    // a quick tap still shows: the light stays for its least time before it goes
    const wait = Math.max(0, motion.glow.hold - (Date.now() - origin.current.at));
    swollen.value = wait > 100 ? withSequence(withTiming(1, { duration: wait - 100 }), withSpring(0, motion.spring.press)) : withSpring(0, motion.spring.press);
    light.value = withDelay(wait, withSpring(0, motion.spring.lightFade));
    glow.value = withDelay(wait, withSpring(0, motion.spring.glowFade));
    onPressOut?.(e);
  };

  const measured = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (Math.abs(s.width - width) < 0.5 && Math.abs(s.height - height) < 0.5 ? s : { width, height }));
    onLayout?.(e);
  };

  const solid = surface === undefined || !surface.startsWith('rgba');
  const box: StyleProp<ViewStyle> = [
    { borderRadius: r },
    solid && !through && { backgroundColor: fill },
    // the website's soft drop shadow: below the pane, never a dark haze round its edge
    shadow && solid && { boxShadow: dropShadow(variant, c.scheme === 'dark') },
    disabled && styles.off,
    style,
  ];
  const body = (
    <>
      {effect && size.width > 0 && (
        <Canvas pointerEvents="none" colorSpace="srgb" style={[styles.canvas, size]}>
          <Fill>
            <Shader source={effect} uniforms={uniforms}>
              <ImageShader image={image} sampling={sampling} />
            </Shader>
          </Fill>
        </Canvas>
      )}
      <Under.Provider value={fill}><Wash.Provider value={wash}>{children}</Wash.Provider></Under.Provider>
    </>
  );

  if (!pressable) return <Animated.View ref={at} {...(rest as object)} style={box} onLayout={measured}>{body}</Animated.View>;
  return (
    <AnimatedPressable
      ref={at} accessibilityRole="button" unstable_pressDelay={40} {...rest} disabled={disabled}
      onPress={onPress} onLongPress={onLongPress} onPressIn={down} onPressMove={move} onPressOut={up} onLayout={measured}
      style={[box, scale]}
    >
      {body}
      {/* takes the touch, so its place is measured from the pane and not from a word on it */}
      <View style={StyleSheet.absoluteFill} />
    </AnimatedPressable>
  );
}

/**
 * The website's card glass: nearly solid, with a thick bright rim. Plain views, no canvas: a canvas the size of a tall
 * card costs far more memory than it shows.
 */
function Card({ radius = radii.card, surface, color, shadow = true, style, children, onPress, ...rest }: GlassSurfaceProps) {
  const { c } = useTheme();
  const around = useContext(Under);
  const fill = glassColor({ variant: 'card', c, surface: surface ?? around ?? c.ground, color });
  // Straight on the water, the card is the website's GlassCard: a wash of its colour the water shows through. On
  // anything else (a sheet, another card) it stays solid. What lies on it still goes by the solid colour
  const onWater = surface === undefined && !around && !color;
  const [r, g, b] = rgba(c.lg.card);
  const face = onWater ? `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${c.lg.see.card})` : fill;
  const night = c.scheme === 'dark';
  const rim = [
    `inset 0px 0px 0px 1.5px rgba(255,255,255,${c.lg.cardBorder * (night ? 0.8 : 1)})`,
    `inset 0px 0px 0px 2.5px rgba(11,42,46,${c.lg.cardOutline * 0.6})`,
    night ? 'inset 0px 0px 14px 3px rgba(255,255,255,0.05)' : 'inset 0px 0px 14px 3px rgba(11,42,46,0.06)',
    `inset 0px -6px 10px -6px rgba(255,255,255,${night ? 0.12 : 0.9})`,
    ...(shadow ? [c.css.cardGlassShadow] : []),
  ].join(', ');
  const box: StyleProp<ViewStyle> = [{ borderRadius: radius, backgroundColor: face, boxShadow: rim }, style];
  const body = <Under.Provider value={fill}><Wash.Provider value={null}>{children}</Wash.Provider></Under.Provider>;
  if (!onPress) return <View {...(rest as object)} style={box}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" {...rest} onPress={onPress} style={({ pressed }) => [box, pressed && styles.pressed]}>
      {body}
    </Pressable>
  );
}

function dropShadow(variant: string, night: boolean) {
  const ink = night ? '0,0,0' : '10,40,38';
  if (variant === 'card' || variant === 'menu') return `0px 16px 36px -10px rgba(${ink},${night ? 0.5 : 0.12}), 0px 26px 56px -20px rgba(${ink},${night ? 0.45 : 0.1})`;
  return `0px 6px 14px -6px rgba(${ink},${night ? 0.55 : 0.22}), 0px 1px 2px rgba(${ink},${night ? 0.3 : 0.08})`;
}

const styles = StyleSheet.create({
  canvas: { position: 'absolute', start: 0, top: 0 },
  off: { opacity: 0.45 },
  pressed: { transform: [{ scale: 0.985 }] },
});
