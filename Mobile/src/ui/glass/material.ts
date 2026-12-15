/** What each kind of glass is made of: colours and sizes for the shader. Pure, so it can be checked in Node */
import { motion, type Palette } from '../../theme/tokens.ts';

export type GlassVariant = 'clear' | 'primary' | 'tinted' | 'danger' | 'menu' | 'bar' | 'card';
export type Rgba = [number, number, number, number];

/** '#RGB', '#RRGGBB', '#RRGGBBAA', rgb(), rgba() or 'transparent' as 0-1 numbers */
export function rgba(css: string): Rgba {
  if (css === 'transparent') return [0, 0, 0, 0];
  if (css.startsWith('#')) {
    const hex = css.length === 4 ? [...css.slice(1)].map((x) => x + x).join('') : css.slice(1);
    const at = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
    return [at(0), at(2), at(4), hex.length === 8 ? at(6) : 1];
  }
  const [r, g, b, a = 1] = css.slice(css.indexOf('(') + 1, -1).split(',').map(Number);
  return [r / 255, g / 255, b / 255, a];
}

const mix = (a: Rgba, b: Rgba, t: number): Rgba => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3]];
const css = (c: Rgba) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${+c[3].toFixed(3)})`;
const withAlpha = (c: string, a: number): Rgba => { const v = rgba(c); return [v[0], v[1], v[2], a]; };

/** The words and icons on a kind of glass */
export function glassInk(variant: GlassVariant, c: Palette): string {
  if (variant === 'primary') return c.lg.accentInk;
  if (variant === 'tinted') return '#FFFFFF';
  if (variant === 'danger') return c.lg.dangerInk;
  return c.ink;
}

export type GlassSpec = {
  variant: GlassVariant; c: Palette; surface: string;
  /** tinted and primary: the glass's colour; clear: the wash's colour */
  color?: string;
  width: number; height: number; radius: number; px: number;
};

/** The pane's colour in its middle: what the view shows before the shader draws, and what glass on top of it sits on */
export function glassColor({ variant, c, surface, color }: Pick<GlassSpec, 'variant' | 'c' | 'surface' | 'color'>): string {
  const under = rgba(surface);
  if (variant === 'primary' || variant === 'tinted' || variant === 'danger') return css(rgba(tintOf(variant, c, color)));
  const cover = variant === 'menu' ? c.lg.menuCover : variant === 'card' ? 0.85 : c.lg.cover;
  const wash = color ?? (variant === 'menu' ? c.lg.menu : variant === 'card' ? c.lg.card : c.lg.tint);
  if (under[3] < 1) return css(withAlpha(wash, under[3]));
  return css(mix(under, rgba(wash), cover));
}

function tintOf(variant: GlassVariant, c: Palette, color?: string) {
  return color ?? (variant === 'primary' ? c.lg.accent : variant === 'danger' ? c.lg.danger : c.lg.deep);
}

/**
 * How much of its own colour each kind of glass carries over what it bends. Clear glass is nearly all see-through, as
 * liquidglass's; the dock and menus hold more (words sit on them); the orange and green beads are mostly their colour
 */
export function glassWash(variant: GlassVariant, c: Palette, color?: string): Rgba {
  const night = c.scheme === 'dark';
  if (variant === 'primary' || variant === 'tinted' || variant === 'danger') return withAlpha(tintOf(variant, c, color), 0.9);
  if (variant === 'menu') return withAlpha(color ?? c.lg.menu, c.lg.menuCover);
  if (variant === 'bar') return withAlpha(color ?? c.lg.bar, night ? 0.6 : 0.5);
  if (variant === 'card') return withAlpha(color ?? c.lg.card, night ? 0.45 : 0.34);
  return withAlpha(color ?? c.lg.tint, night ? 0.06 : 0.16);
}

export function glassUniforms({ variant, c, surface, color, width, height, radius, px }: GlassSpec) {
  const under = rgba(surface);
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  const short = Math.min(width, height) / 2;
  const card = variant === 'card' || variant === 'menu';
  const lum = 0.2126 * under[0] + 0.7152 * under[1] + 0.0722 * under[2];
  const t = Math.min(Math.max((lum - 0.25) / 0.35, 0), 1);
  const small = width / Math.max(height, 1) <= 2.2;
  return {
    shader: {
      uSize: [width, height],
      uRadius: r,
      // liquidglass's pill: a bevel 40 deep, or all the way in on a small button; a card's is shallower
      uZ: Math.max(2, card ? Math.min(28, short) : Math.min(40, short)),
      uPx: px,
      uRefract: card ? 0.9 : 1,
      uChroma: 0.15,
      uEdge: 0.2,
      uFresnel: 1,
      uSat: 0.12,
      uBright: 0,
      uBlur: 2,
      uUnder: under,
      uColor: glassWash(variant, c, color),
      uStroke: c.scheme === 'dark' ? 0.08 : 0.14,
      uTouch: [width / 2, 0],
      uLight: 0,
      uLightR: Math.min(Math.max(0.9 * Math.max(width, height), 36), 180),
      uGlow: 0,
      uGlowR: height,
    },
    /** the press light's strength, by how light the thing under the glass is */
    light: 0.16 + (0.3 - 0.16) * t * t * (3 - 2 * t),
    glowReach: height * (small ? motion.glow.reachSmall : motion.glow.reach),
    glowSpread: height * (small ? motion.glow.spreadSmall : motion.glow.spread),
  };
}
