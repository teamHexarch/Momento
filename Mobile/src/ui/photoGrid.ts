import { gutter } from '../theme/tokens.ts';

/** How every grid of photos is laid out: room round it (the window's margin), the gap between, and each photo's corners */
export const GRID = { pad: gutter, gap: 8, corner: 12 };

/** How wide one of `columns` photos is on a page this wide: with the gaps they fill the space between the margins, but for a hair (a row that wraps must never lose its last one to rounding) */
export const gridTile = (width: number, columns: number) => (width - GRID.pad * 2 - GRID.gap * (columns - 1)) / columns - 0.01;
