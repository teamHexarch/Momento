/**
 * Finding a venue by name: Photon (OpenStreetMap search, photon.komoot.io), the free search the website falls
 * back to when Google's isn't available. No key needed.
 */
export type Place = { name: string; address: string; lat: number; lng: number; placeId: string };

type Feature = { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> };

export async function searchPlaces(query: string, near?: { lat: number; lng: number }, lang = 'en'): Promise<Place[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const p = new URLSearchParams({ q, limit: '8', lang: ['en', 'de', 'fr', 'it'].includes(lang) ? lang : 'en' });
  if (near) { p.set('lat', String(near.lat)); p.set('lon', String(near.lng)); }
  const res = await fetch(`https://photon.komoot.io/api/?${p}`, { headers: { Accept: 'application/json' } });
  if (!res.ok) return [];
  const data = (await res.json()) as { features?: Feature[] };
  return (data.features ?? []).map((f) => {
    const pr = f.properties;
    const name = pr.name || [pr.housenumber, pr.street].filter(Boolean).join(' ') || pr.city || q;
    const address = [pr.name && pr.street ? [pr.housenumber, pr.street].filter(Boolean).join(' ') : '', pr.city || pr.town || pr.village, pr.state, pr.country]
      .filter(Boolean).join(', ');
    return { name, address, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], placeId: pr.osm_type && pr.osm_id ? `osm:${pr.osm_type}${pr.osm_id}` : '' };
  });
}
