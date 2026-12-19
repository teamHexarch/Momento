import type { Palette } from '../../theme/tokens.ts';
import { glassUniforms, glassWash, rgba, type Rgba } from './material.ts';

/** How far the lens swells while it travels or is held: the website's, 12 % wider and 35 % taller. The shader counts on it */
export const TRAVEL = { w: 0.12, h: 0.35 };

/**
 * What the sliding lens takes from the theme (see LENS, whose optics are fixed); where it is and how open it is come each
 * frame. `ground` is what the control lies on: a colour, and how much of the water it hides (the dock by default).
 */
export function lensLook(c: Palette, px: number, ground?: Rgba) {
  return { uTrack: ground ?? glassWash('bar', c), uPx: px };
}

/** The glass of the bar the options lie in, as the lens bends it: the same as `railStyle` paints */
export function railLook(c: Palette) {
  const r = c.lg.rail;
  return { uBarColor: rgba(r.base), uBarTop: rgba(r.top), uBarMid: rgba(r.mid), uBarLow: rgba(r.low), uBarGlow: rgba(r.glow), uBarLine: r.line };
}

/** A track of one flat colour (a switch, a slider) */
export function flatLook(colour: string) {
  return { uBarColor: rgba(colour), uBarTop: NONE, uBarMid: NONE, uBarLow: NONE, uBarGlow: NONE, uBarLine: 0 };
}

/** The bar's glass as a style */
export const railStyle = (c: Palette) => ({ backgroundColor: c.lg.rail.base, backgroundImage: c.lg.rail.sheen, boxShadow: c.lg.rail.edge });

const NONE = [0, 0, 0, 0];

/** A lens that isn't on the dock */
export const NO_DOCK = {
  uPane: NONE, uPaneRim: NONE, uPaneGloss: 0,
  uBead: [0, 0, 0], uBeadColor: NONE, uMarkSize: 0, uMarkScale: 1,
};

/** The dock for the lens to bend, on the lens's canvas: its glass, as glassUniforms makes it, and the bead raised on it */
export function dockLook(c: Palette, pane: number[], bead: number[], markSize: number) {
  const { uRim, uSheen, uGloss } = glassUniforms({ variant: 'bar', c, surface: c.lg.bar, width: pane[2]!, height: pane[3]!, radius: pane[3]!, px: 1 }).shader;
  return {
    uPane: pane, uPaneRim: [...uRim, uSheen], uPaneGloss: uGloss,
    uBead: bead, uBeadColor: glassWash('primary', c), uMarkSize: markSize,
  };
}

/** A control with no track of its own to bend: the words alone */
export const NO_TRACK = { uBar: NONE, ...flatLook('transparent'), uFill: NONE, uFillColor: NONE, uInkOn: NONE };
