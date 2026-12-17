/**
 * The maths behind the Events map, ported from the website's globe (Client/src/page-scripts/events.js).
 * No imports here: the tests read this file with plain Node.
 */

export type Spot = { lat: number; lng: number; accuracy?: number; approx?: boolean };
/** [west, south, east, north], as MapLibre takes them */
export type Bounds = [number, number, number, number];

const rad = Math.PI / 180;
export const EARTH = 6371008.8;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** How far a scan looks: the same choices as the website's chips */
export const RANGES = [500, 1000, 2000, 5000, 10000] as const;
export const DEFAULT_RANGE = 1000;
export const fmtRange = (m: number) => (m >= 1000 ? `${m / 1000} km` : `${m} m`);
export const isRange = (m: number) => (RANGES as readonly number[]).includes(m);

/** A true circle on the Earth (not a flat one), as a ring of [lng, lat] points */
export function ring(lat: number, lng: number, m: number, steps = 128): [number, number][] {
  const d = m / EARTH, p1 = lat * rad, l1 = lng * rad, out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const b = (i / steps) * 2 * Math.PI;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
    const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    out.push([l2 / rad, p2 / rad]);
  }
  return out;
}

export type AreaKind = 'zone' | 'zone-in' | 'scan' | 'scanning' | 'acc' | 'approx';
export type AreaFeature = { type: 'Feature'; properties: { kind: AreaKind }; geometry: { type: 'Polygon'; coordinates: [number, number][][] } };
export const area = (kind: AreaKind, lat: number, lng: number, m: number): AreaFeature =>
  ({ type: 'Feature', properties: { kind }, geometry: { type: 'Polygon', coordinates: [ring(lat, lng, m)] } });

/** The box around a circle of `m` metres */
export function boundsAround(lat: number, lng: number, m: number): Bounds {
  const dy = m / 111320, dx = m / (111320 * Math.max(0.05, Math.cos(lat * rad)));
  return [lng - dx, lat - dy, lng + dx, lat + dy];
}

/** A box stretched to take in extra [lng, lat] points (events whose zone sits past the scan's edge) */
export function extend([w, s, e, n]: Bounds, points: [number, number][]): Bounds {
  for (const [lng, lat] of points) { w = Math.min(w, lng); e = Math.max(e, lng); s = Math.min(s, lat); n = Math.max(n, lat); }
  return [w, s, e, n];
}

/** Metres covered by one screen point at this latitude and zoom (MapLibre's 512-point tiles) */
export const metersPerPixel = (lat: number, zoom: number) => (40075016.686 * Math.cos(lat * rad)) / (512 * 2 ** zoom);

/** Album prints grow as you come in, from 42% far out to full size (the website's --pin-k) */
export const pinScale = (zoom: number) => clamp(0.42 + ((zoom - 3) * 0.58) / 12, 0.42, 1);

/** Prints gather into one stack once they'd crowd each other on screen */
export function crowded(points: [number, number][], zoom: number): boolean {
  if (points.length < 2) return false;
  if (zoom < 9) return true;
  const lats = points.map((p) => p[1]), lngs = points.map((p) => p[0]);
  const mid = (Math.min(...lats) + Math.max(...lats)) / 2;
  const mpp = metersPerPixel(mid, zoom);
  const spanX = ((Math.max(...lngs) - Math.min(...lngs)) * 111320 * Math.cos(mid * rad)) / mpp;
  const spanY = ((Math.max(...lats) - Math.min(...lats)) * 111320) / mpp;
  return Math.max(spanX, spanY) < 64 * pinScale(zoom);
}

/** Straight-line distance in metres (fine for a scan's few kilometres) */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Where the sun is overhead (accurate to a fraction of a degree) */
export function sunNow(ms = Date.now()) {
  const d = ms / 864e5 - 10957.5;   // days since 1 Jan 2000, 12:00 UTC
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / rad, dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (((18.697374558 + 24.06570982441908 * d) % 24) + 24) % 24;
  const lng = ((((ra - gmst * 15) % 360) + 540) % 360) - 180;
  return { lat: dec / rad, lng, sinDec: Math.sin(dec), cosDec: Math.cos(dec) };
}

/** How high the sun is (degrees) at a place: below 0 it has set */
export const sunAlt = (s: ReturnType<typeof sunNow>, lat: number, lng: number) =>
  Math.asin(clamp(Math.sin(lat * rad) * s.sinDec + Math.cos(lat * rad) * s.cosDec * Math.cos((lng - s.lng) * rad), -1, 1)) / rad;

/** How much night shows: none in daylight, all of it once the sun is 10° down, a twilight band between */
export const nightness = (alt: number) => smooth(4, -10, alt);

/** Far out, face your own side of the world (from the phone's time zone) */
export const homeLng = (offsetMin = new Date().getTimezoneOffset()) => clamp(-offsetMin / 4, -180, 180);

/** The map's zoom at which a circle of `m` metres fills `px` points of the screen */
export const fitZoom = (lat: number, m: number, px: number) => Math.log2((40075016.686 * Math.cos(lat * rad) * px) / (512 * 2 * Math.max(1, m)));

/**
 * How long the map takes to move to a new scan (Follow me, a place, a nearer one): short across a town, longer across
 * the world or far in or out, never more than about a second and a half (Audit #2 Issue 17).
 */
export function flightMs(m: number, zoomChange = 0): number {
  const far = clamp(Math.log10(Math.max(1, m / 1000)) / Math.log10(5000), 0, 1);   // 1 km .. 5000 km
  const deep = clamp(Math.abs(zoomChange) / 16, 0, 1);
  return Math.round(450 + 900 * Math.max(far, deep));
}
