import type { Palette } from '../../theme/tokens.ts';
import { rgba } from './material.ts';

/** The tab lens's settings that come from the theme (see LENS); where it is and how open it is come each frame */
export function lensLook(c: Palette, px: number) {
  const night = c.scheme === 'dark';
  const [r, g, b] = rgba(c.lg.bar);
  return {
    uTrack: [r, g, b, night ? 0.22 : 0.2],
    // a faint brightening, so the lens reads as glass over the dock, never a hole in it
    uBody: night ? [1, 1, 1, 0.05] : [1, 1, 1, 0.1],
    uMag: 1.22,
    uRefract: 7,
    uChroma: 1.0,
    uRimA: night ? 0.55 : 0.95,
    uShadowA: night ? 0.45 : 0.22,
    uPx: px,
  };
}
