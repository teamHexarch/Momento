import { admit } from '../services/eventAdmission.js';
import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { Album } from '../models/Album.js';
import { User } from '../models/User.js';
import { Membership } from '../models/Membership.js';
import { Photo } from '../models/Photo.js';
import { HttpError } from '../utils/httpError.js';
import { albumLifecycle, distanceM } from './albumController.js';
import { hostCover } from '../services/coverService.js';
import { wasRemoved } from '../services/groupAccess.js';

// Events: public albums (the host chose "Public" when creating it) that anyone can find on the
// Events map and ask to join (or join from inside its zone, when the host turned approving guests off).
// Invite-only albums never show here.

const thumbnailUrl = (id) => `${config.publicUrl}/api/photos/${id}?size=thumb`;
const firstName = (name) => (name || '').trim().split(/\s+/)[0] || 'Someone';
const PREVIEWS = 9;

function readPoint(src) {
  const lat = Number(src?.lat), lng = Number(src?.lng);
  if (!(Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new HttpError(400, 'Your location is needed to find events near you.');
  return { lat, lng };
}

// GET /api/events/nearby?lat=&lng=[&radius=<metres>|&km=<km>]   (no login needed)
// The scan: public events near you. The rule (Audit #2, Issue 4): an event is listed only when its venue is within
// the distance you picked AND you are inside the event's own zone, so the host's zone decides how far away it can be
// found. A 10 km scan doesn't show an event whose host chose a 2 km zone to someone 5 km away. Sorted live first,
// then nearest. Each comes with its distance and its compass direction from you, for a radar view.
// Your position comes from your phone (the browser's location, free); distances are worked out
// here, so no paid map or location service is involved.
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
function bearing(from, to) {
  const r = Math.PI / 180, dLng = (to.lng - from.lng) * r;
  const y = Math.sin(dLng) * Math.cos(to.lat * r);
  const x = Math.cos(from.lat * r) * Math.sin(to.lat * r) - Math.sin(from.lat * r) * Math.cos(to.lat * r) * Math.cos(dLng);
  return (Math.atan2(y, x) / r + 360) % 360;
}
/**
 * Whether a public event shows in a nearby scan (Audit #2, Issue 4): its venue is within the scan's distance and the
 * person is inside the event's zone. An event without a zone size isn't listed (every public event has one).
 */
export function isDiscoverable(distance, scanM, zoneM) {
  return Number.isFinite(distance) && Number(zoneM) > 0 && distance <= scanM && distance <= Number(zoneM);
}

// People who aren't in the event see only roughly where it is: the nearest point on a grid about 550 m wide, so at most
// about 400 m off. Everything they get (the listing, distance, direction) is worked out from that point, or scanning from
// many places would give the real one away. Being up to ROUGH_M off, people at the edge of the zone still find it
const ROUGH_DEG = 0.005;
export const ROUGH_M = 400;
export function roughly({ lat, lng }) {
  const snap = (v, step) => +(Math.round(v / step) * step).toFixed(5);
  const y = snap(lat, ROUGH_DEG);
  return { lat: y, lng: snap(lng, ROUGH_DEG / Math.max(.05, Math.cos(y * Math.PI / 180))) };
}

export async function nearby(req, res) {
  const at = readPoint(req.query);
  // Exactly the distance picked on the page (500 m, 1, 2, 5 or 10 km; radius in metres, or the older km), kept within
  // 100 m to 10 km. An event 3 km away isn't in a 500 m scan, even if its own zone is big enough to reach you.
  const want = Number(req.query.radius) || (Number(req.query.km) || 1) * 1000;
  const radiusM = Math.round(Math.min(10000, Math.max(100, want)));
  // A box first (cheap, on the venue), then the exact distance
  const km = radiusM / 1000 + 0.1 + ROUGH_M / 1000;
  const dLat = km / 111, dLng = km / (111 * Math.max(.2, Math.cos(at.lat * Math.PI / 180)));
  const albums = await Album.find({
    visibility: 'public',
    endsAt: { $gt: new Date() },
    'zone.lat': { $gte: at.lat - dLat, $lte: at.lat + dLat },
    'zone.lng': { $gte: at.lng - dLng, $lte: at.lng + dLng },
  }).limit(300).populate('host', 'name isMinor');
  const mine = req.user ? await Membership.find({ album: { $in: albums.map((a) => a._id) }, user: req.user._id }, 'album') : [];
  const joined = new Set(mine.map((m) => String(m.album)));
  const found = albums
    // Audit 8: events a minor made public before this rule are not listed (guests with the code still get in)
    .filter((a) => !a.host?.isMinor)
    // Nor one whose host removed this person
    .filter((a) => !req.user || !wasRemoved(req.user._id, a))
    .map((a) => {
      const exact = joined.has(String(a.id)), spot = exact ? { lat: a.zone.lat, lng: a.zone.lng } : roughly(a.zone);
      return { a, exact, spot, distanceM: Math.round(distanceM(at, spot)), reachM: a.zone?.radiusM ? a.zone.radiusM + (exact ? 0 : ROUGH_M) : undefined };
    })
    .filter((x) => isDiscoverable(x.distanceM, radiusM, x.reachM));
  const ids = found.map((x) => x.a._id);
  const [stats, members] = await Promise.all([
    Photo.aggregate([
      { $match: { album: { $in: ids }, deletedAt: null } },
      // Most reacted-to first (bookmarks are private, so they don't count)
      { $addFields: { score: { $size: { $ifNull: ['$reactions', []] } } } },
      { $group: { _id: '$album', photos: { $sum: 1 }, pics: { $topN: { n: PREVIEWS, sortBy: { score: -1, createdAt: -1 }, output: '$_id' } } } },
    ]),
    Membership.aggregate([{ $match: { album: { $in: ids } } }, { $group: { _id: '$album', n: { $sum: 1 } } }]),
  ]);
  const statOf = new Map(stats.map((s) => [String(s._id), s]));
  const countOf = new Map(members.map((m) => [String(m._id), m.n]));
  const events = found.map(({ a, exact, spot, reachM, distanceM: d }) => {
    const life = albumLifecycle(a), s = statOf.get(String(a.id));
    return {
      id: a.id, name: a.name, date: a.date, place: a.place, venue: exact && a.venue?.address ? { address: a.venue.address } : undefined,
      startsAt: a.startsAt, endsAt: a.endsAt, status: life.status, live: life.status === 'live', opensAt: life.opensAt,
      // approx: only roughly where it is. approval: the host lets each person in
      zone: { ...spot, radiusM: a.zone.radiusM }, approx: exact ? undefined : true, approval: a.approveGuests !== false,
      distanceM: d, inside: d <= reachM, inScan: d <= radiusM,
      bearing: Math.round(bearing(at, spot)), direction: d < 30 ? 'here' : COMPASS[Math.round(bearing(at, spot) / 45) % 8],
      photos: s?.photos || 0, pics: joined.has(String(a.id)) ? (s?.pics || []).map(thumbnailUrl) : [], guests: countOf.get(String(a.id)) || 0,
      hostName: a.host?.isMinor ? undefined : firstName(a.host?.name), joined: joined.has(String(a.id)),
      cover: hostCover(a),
    };
  }).sort((x, y) => (y.live - x.live) || (x.distanceM - y.distanceM));
  res.json({ events, scan: { lat: at.lat, lng: at.lng, radiusM, count: events.filter((e) => e.inScan).length }, signedIn: !!req.user });
}

// POST /api/events/:id/join  { location? }  Asks the host of a public event to let you in. If the host turned approving
// guests off, joins straight away from inside its zone (with a little allowance for the phone's own uncertainty).
export async function join(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Event not found.');
  const album = await Album.findById(req.params.id);
  if (album && await User.exists({ _id: album.host, isMinor: true })) throw new HttpError(404, 'Event not found.');
  if (!album || album.visibility !== 'public') throw new HttpError(404, 'Event not found.');
  const result = await admit(album, req.user, req.body, { found: true });
  res.status(result.pending ? 202 : result.already ? 200 : 201).json({ ...result, id: album.id });
}
export async function requests(req, res) {
  const albums = await Album.find({ 'requests.user': req.user._id }, 'name requests');
  res.json({ requests: albums.map(a => ({ name: a.name, status: a.requests.find(r => r.user.equals(req.user._id)).status })) });
}

