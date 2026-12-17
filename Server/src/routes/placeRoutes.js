// Place search for the Events map and event venues (QA MOM-014): GET /api/places?q=…[&lang=&lat=&lon=].
// Asks Photon (photon.komoot.io, free, built on OpenStreetMap) from the server, so a slow or failing service gives a
// plain answer within 5 seconds, repeated searches are answered from memory for a day, and Photon sees this server, not
// each visitor's browser. Answers in Photon's own shape ({ features: [...] }), trimmed to what the pages read.
// osm_type and osm_id stay, so a venue can keep a place ID ("osm:" + type + id, e.g. osm:W27462786; Audit #2, BE#1).
export const placeIdOf = (p = {}) => (/^[NWR]$/.test(p.osm_type ?? '') && /^\d+$/.test(String(p.osm_id ?? '')) ? `osm:${p.osm_type}${p.osm_id}` : '');
import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { HttpError } from '../utils/httpError.js';

const UPSTREAM = process.env.PLACES_URL || 'https://photon.komoot.io/api/';
const KEEP_MS = 24 * 3600000, KEEP = 500, TIMEOUT_MS = 5000;
const cache = new Map();   // oldest first
const limit = rateLimit({ windowMs: 60000, limit: 60, keyGenerator: (req) => ipKeyGenerator(req.ip), standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many searches. Wait a minute, then try again.' } });

export const placeRoutes = Router();
placeRoutes.get('/', limit, async (req, res) => {
  const q = String(req.query.q ?? '').trim().replace(/\s+/g, ' ');
  if (q.length < 2 || q.length > 100) throw new HttpError(400, 'Type at least 2 characters.');
  const u = new URL(UPSTREAM);
  u.searchParams.set('q', q);
  u.searchParams.set('limit', '6');
  const lang = String(req.query.lang ?? '');
  if (['en', 'de', 'fr'].includes(lang)) u.searchParams.set('lang', lang);
  const lat = Number(req.query.lat), lon = Number(req.query.lon);
  // (nearby first: rounded to about 10 km, so it isn't a precise location)
  if (req.query.lat !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) { u.searchParams.set('lat', lat.toFixed(1)); u.searchParams.set('lon', lon.toFixed(1)); }
  const key = u.search.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < KEEP_MS) return void res.set('Cache-Control', 'private, max-age=3600').json(hit.body);
  let body;
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': 'Momento place search' } });
    if (!r.ok) throw new Error(`answered ${r.status}`);
    const data = await r.json();
    body = { features: (Array.isArray(data?.features) ? data.features : []).slice(0, 6).map(({ properties: p = {}, geometry: g = {} }) => ({
      properties: { name: p.name, housenumber: p.housenumber, street: p.street, district: p.district, locality: p.locality, city: p.city, state: p.state, country: p.country,
        osm_type: p.osm_type, osm_id: p.osm_id, placeId: placeIdOf(p) || undefined },
      geometry: { coordinates: g.coordinates },
    })) };
  } catch (err) {
    console.warn(`Place search: ${err.name === 'TimeoutError' ? 'took longer than 5 s' : err.message}`);
    throw new HttpError(502, 'Place search is unavailable right now.', 'places-unavailable');
  }
  cache.delete(key);
  cache.set(key, { at: Date.now(), body });
  if (cache.size > KEEP) cache.delete(cache.keys().next().value);
  res.set('Cache-Control', 'private, max-age=3600').json(body);
});
