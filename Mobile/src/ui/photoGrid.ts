/** How every grid of photos is laid out: room round it, the gap between, and each photo's corners */
export const GRID = { pad: 12, gap: 8, corner: 12 };

/** How wide one of `columns` photos is on a page this wide */
export const gridTile = (width: number, columns: number) => Math.floor((width - GRID.pad * 2 - GRID.gap * (columns - 1)) / columns);
