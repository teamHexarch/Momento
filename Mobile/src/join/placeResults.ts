/**
 * The place search's answer (Photon's shape, as Server/src/routes/placeRoutes.js trims it) as places to pick.
 * Kept apart from the search itself, with no app imports, so it can be tested on its own.
 */
export type Place = { name: string; address: string; lat: number; lng: number; placeId: string };

export type PlaceFeature = { geometry?: { coordinates?: number[] }; properties?: Record<string, string | number | undefined> };

/** The venue's place ID: the server's ("osm:" + OpenStreetMap type and number), or worked out from Photon's own fields */
export function placeIdOf(p: Record<string, string | number | undefined>): string {
  if (typeof p.placeId === 'string' && p.placeId) return p.placeId;
  return /^[NWR]$/.test(String(p.osm_type ?? '')) && /^\d+$/.test(String(p.osm_id ?? '')) ? `osm:${p.osm_type}${p.osm_id}` : '';
}

/** Ones without a position are left out; the address skips what the name already says */
export function toPlaces(features: PlaceFeature[], q: string): Place[] {
  const out: Place[] = [];
  for (const f of features) {
    const [lng, lat] = f.geometry?.coordinates ?? [];
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    const raw = f.properties ?? {};
    const pr = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === 'string' ? v : undefined])) as Record<string, string | undefined>;
    const street = [pr.housenumber, pr.street].filter(Boolean).join(' ');
    const name = pr.name || street || pr.city || q;
    const parts = [pr.name ? street : '', pr.district || pr.locality, pr.city, pr.state, pr.country];
    const address = parts.filter((s, i): s is string => !!s && s !== name && parts.indexOf(s) === i).join(', ');
    out.push({ name, address, lat, lng, placeId: placeIdOf(raw) });
  }
  return out;
}
