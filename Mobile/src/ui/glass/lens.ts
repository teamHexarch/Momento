import type { Palette } from '../../theme/tokens.ts';
import { glassUniforms, glassWash, rgba, type Rgba } from './material.ts';

/**
 * The sliding lens's settings that come from the theme (see LENS); where it is and how open it is come each frame.
 * `ground` is what the control lies on: a colour, and how much of the water it hides (the dock by default).
 * `reach` is the open lens's half height in points: a small lens bends less.
 */
export function lensLook(c: Palette, px: number, ground?: Rgba, reach = 37) {
  const night = c.scheme === 'dark';
  const [r, g, b] = rgba(c.lg.bar);
  return {
    uTrack: ground ?? [r, g, b, night ? 0.22 : 0.2],
    // a faint brightening, so the lens reads as glass over the dock, never a hole in it
    uBody: night ? [1, 1, 1, 0.05] : [1, 1, 1, 0.1],
    uMag: 1.22,
    uRefract: 7 * Math.min(reach / 37, 1),
    uChroma: 1.0,
    uRimA: night ? 0.55 : 0.95,
    uShadowA: night ? 0.45 : 0.22,
    uPx: px,
  };
}

/** A lens that isn't on the dock */
export const NO_DOCK = {
  uPane: [0, 0, 0, 0], uPaneRim: [0, 0, 0, 0], uPaneGloss: 0, uPaneBend: 0,
  uBead: [0, 0, 0], uBeadColor: [0, 0, 0, 0], uMarkSize: 0, uMarkScale: 1,
};

/** The dock for the lens to bend, on the lens's canvas: its glass, as glassUniforms makes it, and the bead raised on it */
export function dockLook(c: Palette, pane: number[], bead: number[], markSize: number) {
  const { uRim, uSheen, uGloss } = glassUniforms({ variant: 'bar', c, surface: c.lg.bar, width: pane[2]!, height: pane[3]!, radius: pane[3]!, px: 1 }).shader;
  return {
    uPane: pane, uPaneRim: [...uRim, uSheen], uPaneGloss: uGloss, uPaneBend: 8,
    uBead: bead, uBeadColor: glassWash('primary', c), uMarkSize: markSize,
  };
}

/** A control with no track of its own to bend: the words alone (the dock, a tab row) */
export const NO_TRACK = { uBar: [0, 0, 0, 0], uBarColor: [0, 0, 0, 0], uFill: [0, 0, 0, 0], uFillColor: [0, 0, 0, 0], uInkOn: [0, 0, 0, 0] };
