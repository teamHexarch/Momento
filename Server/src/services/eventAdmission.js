import mongoose from 'mongoose';
import { Album } from '../models/Album.js';
import { Membership } from '../models/Membership.js';
import { HttpError } from '../utils/httpError.js';
import { hasGroupAccess, wasRemoved } from './groupAccess.js';

import { notify } from './notifyService.js';

// Someone the host removed stays out, by whichever way in, until the host allows them back
export const removedFrom = () => new HttpError(403, 'The host removed you from this album. Only they can let you back in.', 'ALBUM_REMOVED');

// Looked up again once they're in: joining that began before they were removed can't put them back
async function stillWelcome(album, user) {
  if (!await Album.exists({ _id: album._id, removed: user })) return;
  await Membership.deleteOne({ album: album._id, user, role: 'guest' });
  throw removedFrom();
}

async function grant(album, user, via) {
  try {
    await Membership.updateOne({ album: album._id, user }, { $setOnInsert: { role: 'guest', via } }, { upsert: true });
  } catch (err) { if (err.code !== 11000) throw err; }
  await Membership.updateOne({ album: album._id, user, via: 'group' }, { $set: { via } });
  await stillWelcome(album, user);
}

// Inside the sharing zone: within its radius plus the phone's own uncertainty (coords.accuracy), but at most
// MAX_GPS_ALLOWANCE (100 m) extra. Indoors (a hall, a house) GPS is often 30-100 m out, so a guest standing at the
// venue isn't turned away; a very vague fix can't stretch the circle by more than 100 m.
export const MAX_GPS_ALLOWANCE = 100;
export function inZone(point, zone) {
  if (!point || !['lat','lng','accuracy','timestamp'].every(k => Number.isFinite(point[k]))) return false;
  const { lat, lng, accuracy, timestamp } = point;
  const age = Date.now() - timestamp;
  if (age < -5000 || age > 120000 || Math.abs(lat) > 90 || Math.abs(lng) > 180 || accuracy < 0) return false;
  const rad = Math.PI / 180;
  const h = Math.sin((lat-zone.lat)*rad/2)**2 + Math.cos(lat*rad)*Math.cos(zone.lat*rad)*Math.sin((lng-zone.lng)*rad/2)**2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(h,1))) <= zone.radiusM + Math.min(accuracy, MAX_GPS_ALLOWANCE);
}


// The admission flow, in order: the invite (code, link or public event) has already been found by
// the caller → already a member? → is joining open (host switch + deadline, on server time)? →
// does this album check location, and is the guest in range? → otherwise a pending request the host
// approves or declines. Approved, location and invite admissions each save one membership.
// After the host removes someone, the old code still opens the album, and a removed person can make a new account. So
// from then on newcomers with the code ask the host first, until the host makes a new code (albumController.resetCode) or
// lets the last removed person back. (Albums from before this rule: whenever someone is on the removed list.)
export const asksNewcomers = (album) => album.askNewcomers ?? !!album.removed?.length;

export async function admit(album, user, body = {}, { found = false } = {}) {
  if (wasRemoved(user._id, album)) throw removedFrom();
  const member = await Membership.findOne({ album: album._id, user: user._id });
  if (member && member.via !== 'group') return { already: true };
  if (await hasGroupAccess(user._id, album)) {
    await Membership.updateOne({ album: album._id, user: user._id }, { $set: { via: 'invite' }, $setOnInsert: { role: 'guest' } }, { upsert: true });
    await stillWelcome(album, user._id);
    return { already: true };
  }
  const previous = album.requests.find(r => r.user.equals(user._id));
  // A host's decline sticks: the person stays out, and the album's photos stay private
  if (previous?.status === 'declined') throw new HttpError(403, 'The host declined your request.');
  const deadline = album.joinDeadline ?? album.endsAt ?? new Date(Date.parse(album.date) + 31 * 86400000);
  const closed = !album.joiningOpen || (deadline && deadline <= new Date());
  // A public event found on the map (no code from the host): the host always lets each person in, because nothing can
  // prove where a phone really is
  const needsApproval = found || asksNewcomers(album);
  // When the host decides anyway, nobody is asked where they are
  const needsLocation = !needsApproval && !album.group && !!album.zone?.radiusM && album.visibility !== 'public' && album.locationRequired;
  if (!closed && needsLocation && body.location === undefined) throw new HttpError(409, 'Check your location to join this event.', 'check-location');
  if (closed || needsApproval || (needsLocation && !inZone(body.location, album.zone))) {
    const asked = await Album.updateOne({ _id: album._id, 'requests.user': { $ne: user._id } },
      { $push: { requests: { user: user._id, name: user.name || 'Guest', status: 'pending', at: new Date() } } });
    // The host hears someone is waiting (once: asking again doesn't buzz them again)
    if (asked.modifiedCount) await notify({ user: album.host, type: 'request', actor: user._id, album: album._id });
    return { pending: true };
  }
  // Someone still waiting who now passes the checks (joining reopened, or they reached the venue)
  // gets in straight away, and their request leaves the host's list
  await grant(album, user._id, needsLocation ? 'location' : 'invite');
  await notify({ user: album.host, type: 'joined', actor: user._id, album: album._id });
  if (previous) await Album.updateOne({ _id: album._id }, { $pull: { requests: { user: user._id, status: { $in: ['pending', 'approving'] } } } });
  return { already: false };
}

export async function reviewRequest(req, res) {
  const { id, guest } = req.params;
  if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(guest)) throw new HttpError(404, 'This request is no longer pending.');
  const approve = req.body?.approve;
  if (typeof approve !== 'boolean') throw new HttpError(400, 'Choose approve or decline.');
  const filter = { _id: id, host: req.user._id, requests: { $elemMatch: { user: guest,
    status: approve ? { $in: ['pending','approving'] } : 'pending' } } };
  const album = await Album.findOneAndUpdate(filter, { $set: { 'requests.$.status': approve ? 'approving' : 'declined' } });
  if (!album) throw new HttpError(404, 'This request is no longer pending.');
  if (approve) {
    await grant(album, guest, 'approval');
    await notify({ user: guest, type: 'approved', actor: req.user._id, album: album._id });
    await Album.updateOne({ _id: id }, { $pull: { requests: { user: guest, status: 'approving' } } });
  }
  res.json({ ok: true });
}

export async function eventPolicy(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Event not found.');
  const update = {};
  for (const key of ['joiningOpen','locationRequired']) {
    if (typeof req.body?.[key] === 'boolean') update[key] = req.body[key];
  }
  if ('joinDeadline' in (req.body || {})) {
    const date = req.body.joinDeadline ? new Date(req.body.joinDeadline) : null;
    if (date && !Number.isFinite(+date)) throw new HttpError(400, 'Choose a valid deadline.');
    update.joinDeadline = date;
  }
  const result = await Album.updateOne({ _id: req.params.id, host: req.user._id }, { $set: update });
  if (!result.matchedCount) throw new HttpError(404, 'Event not found.');
  res.json({ ok: true });
}
