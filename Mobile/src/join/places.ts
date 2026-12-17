/**
 * Finding a venue by name: Photon (OpenStreetMap search, photon.komoot.io), made for search-as-you-type. It's what the
 * website uses when the server has no Google Maps key, and it needs no key. No imports here: the tests read this file
 * with plain Node.
 */
export type Place = { name: string; address: string; lat: number; lng: number; placeId: string };

type Feature = { geometry?: { coordinates?: [number, number] }; properties?: Record<string, string | number | undefined> };

/** Shortest search worth sending */
export const MIN_QUERY = 3;
/** Photon answers in these languages only (any other is turned away) */
const LANGS = ['en', 'de', 'fr'];
/**
 * Who's asking. Photon turns away okhttp's own User-Agent, which React Native sends on Android, with a 403, and the
 * app took that for "no places": nothing ever showed under the venue search (Audit #2, Issue 5)
 */
const AGENT = 'Momento (Android app; https://hexarch.org)';

/** A search that couldn't be done (no connection, or Photon refusing): not the same as no places found */
export class PlaceSearchError extends Error {}

/** Photon's address for a search. `near` (to about a kilometre) puts places close to it first */
export function photonUrl(query: string, near?: { lat: number; lng: number }, lang = 'en', limit = 8): string {
  const p = new URLSearchParams({ q: query.trim(), limit: String(limit), lang: LANGS.includes(lang) ? lang : 'en' });
  if (near) { p.set('lat', near.lat.toFixed(2)); p.set('lon', near.lng.toFixed(2)); }
  return `https://photon.komoot.io/api/?${p}`;
}

/**
 * Photon's answer as places: a name, and the rest of the address on one line (street, suburb, city, state, country),
 * each part once. The same name and address come once.
 */
export function fromPhoton(data: { features?: Feature[] } | null | undefined): Place[] {
  const seen = new Set<string>();
  const out: Place[] = [];
  for (const f of data?.features ?? []) {
    const c = f.geometry?.coordinates;
    if (!c || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
    const pr = f.properties ?? {};
    const s = (k: string) => (pr[k] == null ? '' : String(pr[k]).trim());
    const street = [s('housenumber'), s('street')].filter(Boolean).join(' ');
    const town = s('city') || s('town') || s('village');
    const name = s('name') || street || town;
    if (!name) continue;
    const parts = [s('name') ? street : '', s('district') || s('locality'), town, s('state'), s('country')];
    const address = parts.filter((v, i) => v && v !== name && parts.indexOf(v) === i).join(', ');
    const key = `${name}|${address}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, address, lat: c[1], lng: c[0], placeId: s('osm_type') && s('osm_id') ? `osm:${s('osm_type')}${s('osm_id')}` : '' });
  }
  return out;
}

/** Places matching what was typed, best first. Throws PlaceSearchError when the search itself fails */
export async function searchPlaces(query: string, near?: { lat: number; lng: number }, lang = 'en', signal?: AbortSignal): Promise<Place[]> {
  if (query.trim().length < MIN_QUERY) return [];
  let res: Response;
  try {
    res = await fetch(photonUrl(query, near, lang), { headers: { Accept: 'application/json', 'User-Agent': AGENT }, signal });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new PlaceSearchError('unreachable');
  }
  if (!res.ok) throw new PlaceSearchError(`refused (${res.status})`);
  return fromPhoton(await res.json().catch(() => null));
}
