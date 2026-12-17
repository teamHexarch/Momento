import { API_BASE, USER_AGENT } from '@/api/client';
import { toPlaces, type Place, type PlaceFeature } from './placeResults';

/**
 * Finding a venue or a town by name, through Momento's own place search (Server/src/routes/placeRoutes.js,
 * GET /api/places), which asks Photon (OpenStreetMap search) from the server. The app used to ask photon.komoot.io
 * itself, but Photon turns away Android's default okhttp client with a 403, so every search came back empty
 * (Audit #2, Issue 1). The search is public and read-only, so it goes to the real server in dev mode too, as the
 * Photon search did. A failed search throws PlaceSearchError with a message to show, instead of looking like
 * "nothing found".
 */
export type { Place } from './placeResults';

/** offline: the server couldn't be reached; otherwise the message is the server's own (in English) */
export class PlaceSearchError extends Error {
  constructor(message: string, readonly offline = false) { super(message); }
}

const LANGS = ['en', 'de', 'fr'];
const TIMEOUT_MS = 10000;

export async function searchPlaces(query: string, near?: { lat: number; lng: number }, lang = 'en'): Promise<Place[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const p = new URLSearchParams({ q, lang: LANGS.includes(lang) ? lang : 'en' });
  if (near) { p.set('lat', String(near.lat)); p.set('lon', String(near.lng)); }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/places?${p}`, { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT }, signal: controller.signal });
  } catch {
    throw new PlaceSearchError('Can’t reach the place search. Check your internet connection and try again.', true);
  } finally {
    clearTimeout(timer);
  }
  const data = (await res.json().catch(() => ({}))) as { features?: PlaceFeature[]; error?: string };
  if (!res.ok) throw new PlaceSearchError(typeof data.error === 'string' ? data.error : 'Place search is unavailable right now.');
  return toPlaces(data.features ?? [], q);
}
