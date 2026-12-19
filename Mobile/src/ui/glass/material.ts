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
  if (variant === 'tinted' || variant === 'danger') return css(rgba(tintOf(variant, c, color)));
  const cover = variant === 'primary' ? c.lg.accentCover : variant === 'menu' ? c.lg.menuCover : variant === 'card' ? 0.85 : c.lg.cover;
  const wash = color ?? (variant === 'primary' ? c.lg.accent : variant === 'menu' ? c.lg.menu : variant === 'card' ? c.lg.card : c.lg.tint);
  if (under[3] < 1) return css(withAlpha(wash, under[3]));
  return css(mix(under, rgba(wash), cover));
}

function tintOf(variant: GlassVariant, c: Palette, color?: string) {
  return color ?? (variant === 'primary' ? c.lg.accent : variant === 'danger' ? c.lg.danger : c.lg.deep);
}

/**
 * How much of its own colour each kind of glass carries over what it bends. Clear glass and cards are mostly
 * see-through, as the website's (frosted, under a light wash); the dock a little less, menus more (words sit on them);
 * the orange and green beads are their colour all the way to the edge
 */
export function glassWash(variant: GlassVariant, c: Palette, color?: string): Rgba {
  const night = c.scheme === 'dark';
  if (variant === 'primary') return withAlpha(color ?? c.lg.accent, c.lg.accentCover);
  if (variant === 'tinted' || variant === 'danger') return withAlpha(tintOf(variant, c, color), night ? 0.88 : 0.86);
  if (variant === 'menu') return withAlpha(color ?? c.lg.menu, c.lg.menuCover);
  if (variant === 'bar') return withAlpha(color ?? c.lg.bar, night ? 0.4 : 0.68);
  if (variant === 'card') return withAlpha(color ?? c.lg.card, night ? 0.5 : 0.42);
  // every other button: clear glass, a little white by day and a little teal at night
  return withAlpha(color ?? c.lg.tint, night ? 0.1 : 0.42);
}

export function glassUniforms({ variant, c, surface, color, width, height, radius, px }: GlassSpec) {
  const night = c.scheme === 'dark';
  const under = rgba(surface);
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  const short = Math.min(width, height) / 2;
  const big = variant === 'card' || variant === 'menu' || short > 40;
  const bead = variant === 'tinted' || variant === 'danger';
  const main = variant === 'primary';
  const lum = 0.2126 * under[0] + 0.7152 * under[1] + 0.0722 * under[2];
  const t = Math.min(Math.max((lum - 0.25) / 0.35, 0), 1);
  const small = width / Math.max(height, 1) <= 2.2;
  // the website's rim: white, brightest at the top and the bottom; fainter on coloured glass and at night
  const rim: [number, number, number] = bead ? [0.9, 0.25, 0.5] : night ? (main ? [0.75, 0.3, 0.5] : [0.6, 0.22, 0.4]) : [1, 0.6, 0.95];
  return {
    shader: {
      uSize: [width, height],
      uRadius: r,
      uPx: px,
      // the bend stays near the edge: a card's falls off steeply (as the website's GlassCard), a button's a bit wider
      // a coloured bead is a thick, curved slab: its bend reaches further in and falls off gently
      uBand: bead ? Math.max(4, Math.min(0.5 * short, 16)) : Math.max(4, 0.7 * short),
      uCurve: bead ? 3 : big ? 12 : 5,
      uRefract: bead ? 16 : big ? 22 : 12,
      uChroma: bead ? 0.1 : big ? 0.04 : 0.08,
      uSat: bead ? 0.6 : 0.35,
      uBlur: 2,
      uUnder: under,
      uColor: glassWash(variant, c, color),
      uRim: rim,
      uRimW: 1.5,
      uOutline: night ? [0, 0, 0, 0.3] : [11 / 255, 42 / 255, 46 / 255, bead || main ? 0.18 : 0.12],
      uOutlineW: 0.6,
      uSheen: bead ? 0.12 : night ? 0.08 : 0.3,
      uGloss: bead ? 1 : variant === 'menu' ? 0.1 : night ? 0.2 : 0.35,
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
