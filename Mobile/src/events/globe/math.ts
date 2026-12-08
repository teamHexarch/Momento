/**
 * The globe's geometry: where a place lands on the sphere as drawn, and back. The shader (shader.ts) does the
 * same sums per pixel, so the prints sit exactly on the picture. Everything here also runs on the UI thread
 * ('worklet'). No imports: the tests read this file with plain Node.
 */

const RAD = Math.PI / 180;

export function limit(v: number, lo: number, hi: number): number {
  'worklet';
  return Math.min(hi, Math.max(lo, v));
}

/** A longitude, brought back into -180..180 */
export function wrapLng(lng: number): number {
  'worklet';
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

/**
 * Looking straight down at (lat0, lng0): a place's position on a globe of radius 1. x is right, y is up, and z
 * is towards you (below 0 it's round the back).
 */
export function project(lat: number, lng: number, lat0: number, lng0: number): { x: number; y: number; z: number } {
  'worklet';
  const p = lat * RAD, p0 = lat0 * RAD, d = (lng - lng0) * RAD;
  return {
    x: Math.cos(p) * Math.sin(d),
    y: Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(d),
    z: Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(d),
  };
}

/** The place under a point of the globe (x, y as above), or null off its edge */
export function unproject(x: number, y: number, lat0: number, lng0: number): { lat: number; lng: number } | null {
  'worklet';
  const r2 = x * x + y * y;
  if (r2 > 1) return null;
  const z = Math.sqrt(1 - r2), p0 = lat0 * RAD;
  return {
    lat: Math.asin(limit(y * Math.cos(p0) + z * Math.sin(p0), -1, 1)) / RAD,
    lng: wrapLng(lng0 + Math.atan2(x, z * Math.cos(p0) - y * Math.sin(p0)) / RAD),
  };
}

/** The shortest way round from one longitude to another, in degrees */
export function turn(from: number, to: number): number {
  'worklet';
  return wrapLng(to - from);
}

/** The flat map's zoom that shows the ground at the same size as a globe of this radius (512-point tiles) */
export function zoomForRadius(radius: number, lat: number): number {
  'worklet';
  return Math.log2((2 * Math.PI * radius * Math.max(0.2, Math.cos(lat * RAD))) / 512);
}

export function radiusForZoom(zoom: number, lat: number): number {
  'worklet';
  return (512 * 2 ** zoom) / (2 * Math.PI * Math.max(0.2, Math.cos(lat * RAD)));
}

/** The globe's sizes for a box: at rest, as small as it goes, and where the flat map takes over */
export function globeSizes(width: number, height: number) {
  const rest = Math.max(40, Math.min(width, height) * 0.39);
  return { rest, min: rest * 0.8, handoff: rest * 5 };
}
