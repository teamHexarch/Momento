/**
 * The maths of zooming into a photo full size (see ZoomablePhoto). The photo sits whole in a page the size of the
 * screen and is moved by `tx`, `ty` (points) then scaled by `s` round the page's middle. Every function is a worklet,
 * so the gestures run it on the UI thread, and has no imports, so the tests run it with plain Node.
 */

/** Pinched in up to 4 times; never smaller than whole once let go */
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
/** Zoomed at all: past this the pager holds still and one finger moves the photo */
export const ZOOMED = 1.01;
/** How much of a drag past the photo's edge still moves it, rubber-band fashion */
export const RUBBER = 0.35;

export type Zoom = { s: number; tx: number; ty: number };

/** How far the photo may move each way at scale `s`: half of how much wider (taller) than the page it has grown */
export function bounds(s: number, page: { width: number; height: number }, photo: { width: number; height: number }) {
  'worklet';
  return {
    x: Math.max(0, (photo.width * s - page.width) / 2),
    y: Math.max(0, (photo.height * s - page.height) / 2),
  };
}

/** A pinch's scale as shown: it gives a little, then resists, past 4 times and under whole */
export function soft(raw: number) {
  'worklet';
  if (raw > MAX_ZOOM) return MAX_ZOOM * Math.pow(raw / MAX_ZOOM, 0.35);
  if (raw < MIN_ZOOM) return MIN_ZOOM * Math.pow(Math.max(raw, 0.01) / MIN_ZOOM, 0.5);
  return raw;
}

/**
 * Scaled from `z.s` to `next` round the focal point (fx, fy, in the page's points from its top left): the bit of the
 * photo under the fingers stays under them
 */
export function zoomAt(z: Zoom, next: number, fx: number, fy: number, page: { width: number; height: number }): Zoom {
  'worklet';
  const ox = fx - page.width / 2;
  const oy = fy - page.height / 2;
  const r = next / z.s;
  return { s: next, tx: ox - (ox - z.tx) * r, ty: oy - (oy - z.ty) * r };
}

/** One step of a drag along an axis: in full inside the edges, a third of it outward from an edge on */
export function dragged(at: number, delta: number, bound: number) {
  'worklet';
  const past = (at >= bound && delta > 0) || (at <= -bound && delta < 0);
  return at + (past ? delta * RUBBER : delta);
}

export const clamp = (v: number, bound: number) => {
  'worklet';
  return Math.min(Math.max(v, -bound), bound);
};

/**
 * Where the photo comes to rest once the fingers are off: back to whole if pinched under it, back to 4 times (round
 * the focal point) if past it, and back inside its edges
 */
export function settle(z: Zoom, fx: number, fy: number, page: { width: number; height: number }, photo: { width: number; height: number }): Zoom {
  'worklet';
  if (z.s <= ZOOMED) return { s: MIN_ZOOM, tx: 0, ty: 0 };
  const to = z.s > MAX_ZOOM ? zoomAt(z, MAX_ZOOM, fx, fy, page) : z;
  const b = bounds(to.s, page, photo);
  return { s: to.s, tx: clamp(to.tx, b.x), ty: clamp(to.ty, b.y) };
}
