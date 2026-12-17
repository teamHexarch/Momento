/**
 * A photo opening from its grid tile (Audit #2, Issue 12): the tile grows into the photo, shown whole, and shrinks back
 * into its tile when the photo closes. Grids register their tiles here, and the full-size viewer flies between them
 * (see src/app/photo/[id].tsx). No imports here: the tests read this file with plain Node.
 */
export type Rect = { x: number; y: number; width: number; height: number };

type Measurable = { measureInWindow: (done: (x: number, y: number, width: number, height: number) => void) => void };

/** the tiles on screen now, by photo id, and the shape (width / height) of each photo whose picture has loaded */
const tiles = new Map<string, Measurable>();
const shapes = new Map<string, number>();

/** Where a picture of this shape (width / height) sits shown whole on a screen this size; square when not known yet */
export function fitRect(shape: number | undefined, width: number, height: number): Rect {
  const s = shape && Number.isFinite(shape) && shape > 0 ? shape : 1;
  const w = s > width / height ? width : height * s;
  const h = w / s;
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

/** Whether a tile can be seen on the screen, so a photo can fly back into it (not scrolled away, not zero-sized) */
export function onScreen(r: Rect, width: number, height: number): boolean {
  return r.width > 0 && r.height > 0 && r.x + r.width > 0 && r.x < width && r.y + r.height > 0 && r.y < height;
}

/** Remembers a photo's shape as one of its pictures loads */
export function rememberShape(id: string, width: number, height: number) {
  if (width > 0 && height > 0) shapes.set(id, width / height);
}
export const shapeOf = (id: string) => shapes.get(id);

/** The props for a grid tile a photo opens from: its ref says where it is, its picture's load says its shape */
export function zoomTile(id: string) {
  return {
    ref: (v: Measurable | null) => {
      if (!v) return undefined;
      tiles.set(id, v);
      return () => { if (tiles.get(id) === v) tiles.delete(id); };
    },
    onLoad: (e: { nativeEvent: { source: { width: number; height: number } } }) => rememberShape(id, e.nativeEvent.source.width, e.nativeEvent.source.height),
  };
}

/** Where a photo's tile is on the screen now, or null when it has none (not in a grid, or scrolled out of it) */
export function findTile(id: string, done: (r: Rect | null) => void) {
  const tile = tiles.get(id);
  if (!tile) { done(null); return; }
  // a tile on its way off the screen may never answer: the photo opens and closes without it, rather than not at all
  let answered = false;
  const once = (r: Rect | null) => { if (!answered) { answered = true; done(r); } };
  const late = setTimeout(() => once(null), 150);
  tile.measureInWindow((x, y, width, height) => { clearTimeout(late); once({ x, y, width, height }); });
}
