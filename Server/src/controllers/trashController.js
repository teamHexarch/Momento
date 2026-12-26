import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { Album } from '../models/Album.js';
import { Membership } from '../models/Membership.js';
import { Photo } from '../models/Photo.js';
import { HttpError } from '../utils/httpError.js';
import { hasGroupAccess } from '../services/groupAccess.js';
import { deletePhotos } from '../services/storageService.js';

// "Recently deleted" (My albums): deleting moves a photo to the bin (deletedAt is set) where it
// waits 30 days before it's removed for good. The host sees, recovers and purges every deleted photo in their
// albums; anyone else sees, recovers and purges the photos they added and deleted themselves.
// Guests hide other people's photos from their own view instead ("Hidden by you").
// Spec: Client/SERVER-TRASH-API.md

export const KEEP_DAYS = 30;
const DAY = 86400000;
const photoUrl = (id) => `${config.publicUrl}/api/photos/${id}`;
const firstName = (name) => (name || '').trim().split(/\s+/)[0] || 'Someone';
const rowOf = (p, albumName) => ({
  id: p.id, albumId: String(p.album), albumName,
  url: photoUrl(p.id), thumbnailUrl: `${photoUrl(p.id)}?size=thumb`, ...(p.miniKey && { miniUrl: `${photoUrl(p.id)}?size=mini` }), downloadUrl: `${photoUrl(p.id)}/download`,
});
const readIds = (body) => {
  const raw = Array.isArray(body?.photoIds) ? body.photoIds : [];
  if (raw.length > 500) throw new HttpError(400, 'Choose up to 500 photos at a time.');
  return raw.filter((id) => mongoose.isValidObjectId(id));
};

// The albums this person hosts (all of them, or the one asked for), with their names
async function hosted(userId, only) {
  if (only && !mongoose.isValidObjectId(only)) return new Map();
  const albums = await Album.find({ host: userId, ...(only && { _id: only }) }, 'name');
  return new Map(albums.map((a) => [String(a._id), a.name]));
}

// The photos a restore or purge applies to: the ones listed, or all of them ({ all: true }, optionally
// in one album), always only in the bin of albums this person hosts
async function picked(req, own = false, stillIn = false) {
  const names = await hosted(req.user._id, req.body?.album);
  const filter = { $or: [{ album: { $in: [...names.keys()] } }, ...(own ? [{ deletedBy: req.user._id, uploader: req.user._id }] : [])], deletedAt: { $ne: null } };
  if (req.body?.all !== true) filter._id = { $in: readIds(req.body) };
  const photos = await Photo.find(filter, 'storageKey flaggedAt album');
  if (!stillIn) return photos;
  // Their own photos, in albums they don't host: only while they're still in the album (audit BE-12)
  const others = [...new Set(photos.map((p) => String(p.album)))].filter((id) => !names.has(id));
  const open = new Set(names.keys());
  for (const album of await Album.find({ _id: { $in: others } }, 'group removed')) {
    const m = await Membership.findOne({ album: album._id, user: req.user._id }, 'via').lean();
    if ((m && m.via !== 'group') || await hasGroupAccess(req.user._id, album)) open.add(String(album._id));
  }
  return photos.filter((p) => open.has(String(p.album)));
}

// POST /api/trash  { photoIds }  → { moved, skipped }
export async function moveToTrash(req, res) {
  const ids = readIds(req.body);
  const photos = await Photo.find({ _id: { $in: ids }, deletedAt: null }, 'album uploader');
  const names = await hosted(req.user._id);
  // The host can delete any photo in their album; anyone can delete the photos they added
  const mine = photos.filter((p) => names.has(String(p.album)) || p.uploader?.equals(req.user._id)).map((p) => p._id);
  const skipped = (Array.isArray(req.body?.photoIds) ? req.body.photoIds.length : 0) - mine.length;
  if (!mine.length && skipped) throw new HttpError(403, 'You can delete the photos you added; the host can delete any photo in their album.');
  const r = await Photo.updateMany({ _id: { $in: mine }, deletedAt: null }, { $set: { deletedAt: new Date(), deletedBy: req.user._id } });
  res.json({ moved: r.modifiedCount, skipped });
}

// The albums this person is in but doesn't host (all of them, or the one asked for), with their names
async function joined(userId, only) {
  if (only && !mongoose.isValidObjectId(only)) return new Map();
  const rows = await Membership.find({ user: userId, ...(only && { album: only }) }, 'album').populate('album', 'name host');
  return new Map(rows.filter((m) => m.album && !m.album.host?.equals(userId)).map((m) => [String(m.album._id), m.album.name]));
}

// GET /api/trash[?album=]  → photos in the bin, newest deleted first: every one in the albums you host, and in
// other albums the ones you added and deleted yourself. Each says who deleted it (deletedBy: "You" or a first name).
export async function listTrash(req, res) {
  const me = req.user._id;
  const [names, others] = await Promise.all([hosted(me, req.query.album), joined(me, req.query.album)]);
  const photos = await Photo.find({ deletedAt: { $ne: null }, $or: [
    { album: { $in: [...names.keys()] } },
    { album: { $in: [...others.keys()] }, deletedBy: me, uploader: me },
  ] }).sort({ deletedAt: -1 }).limit(1000).populate({ path: 'deletedBy', select: 'name', model: 'User' });
  const albums = await albumRows(await binnedAlbums(me, req.query.album));
  res.json({ albums, photos: photos.map((p) => ({
    ...rowOf(p, names.get(String(p.album)) ?? others.get(String(p.album))),
    host: names.has(String(p.album)),
    deletedBy: !p.deletedBy ? null : p.deletedBy._id.equals(me) ? 'You' : firstName(p.deletedBy.name),
    deletedAt: p.deletedAt, purgeAt: new Date(p.deletedAt.getTime() + KEEP_DAYS * DAY),
  })) });
}

// ---- Albums in the bin (QA MOM-052): only their host sees them, restores them, or deletes them for good ----
const binnedAlbums = (userId, only) => Album.find({ host: userId, deletedAt: { $ne: null }, ...(only && { _id: only }) }).sort({ deletedAt: -1 });
async function albumRows(albums) {
  if (!albums.length) return [];
  const ids = albums.map((a) => a._id);
  const [photos, people] = await Promise.all([
    Photo.aggregate([{ $match: { album: { $in: ids } } }, { $group: { _id: '$album', n: { $sum: 1 } } }]),
    Membership.aggregate([{ $match: { album: { $in: ids }, role: { $ne: 'host' } } }, { $group: { _id: '$album', n: { $sum: 1 } } }]),
  ]);
  const count = (rows, id) => rows.find((r) => String(r._id) === String(id))?.n || 0;
  return albums.map((a) => ({
    id: a.id, name: a.name, date: a.date, place: a.place,
    photos: count(photos, a._id), guests: count(people, a._id),
    deletedAt: a.deletedAt, purgeAt: new Date(a.deletedAt.getTime() + KEEP_DAYS * DAY),
  }));
}
const oneBinned = async (req) => {
  const id = req.body?.albumId;
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Album not found.');
  const [album] = await binnedAlbums(req.user._id, id);
  if (!album) throw new HttpError(404, 'Album not found.');
  return album;
};
// POST /api/trash/albums/restore  { albumId }  → { restored: 1 }  (photos, people, groups, games and settings all come back)
export async function restoreAlbum(req, res) {
  const album = await oneBinned(req);
  await Album.updateOne({ _id: album._id, deletedAt: { $ne: null } }, { $set: { deletedAt: null }, $unset: { deletedBy: 1 } });
  res.json({ restored: 1 });
}
// POST /api/trash/albums/purge  { albumId }  → { purged: 1 }  (for good, every photo file too)
export async function purgeAlbum(req, res) {
  const album = await oneBinned(req);
  const { destroyAlbum } = await import('./albumController.js');
  await destroyAlbum(album);
  res.json({ purged: 1 });
}

// POST /api/trash/restore  { photoIds } | { all: true[, album] }  → { restored }
export async function restore(req, res) {
  const photos = await picked(req, true, true);
  // Photos hidden by reports stay hidden until staff decide
  const r = await Photo.updateMany({ _id: { $in: photos.map((p) => p._id) }, flaggedAt: null }, { $unset: { deletedAt: 1, deletedBy: 1 } });
  res.json({ restored: r.modifiedCount });
}

// POST /api/trash/purge  { photoIds } | { all: true[, album] }  → { purged }  (for good, files too)
export async function purge(req, res) {
  // A photo hidden by reports stays until staff decide (it may be evidence): never erased from the bin
  const photos = (await picked(req, true)).filter((p) => !p.flaggedAt);
  res.json({ purged: await erase(photos) });
}

// Photo rows and files go for good; a photo with an open report is kept for staff first (services/heldPhotos.js)
async function erase(photos) {
  const { holdReported } = await import('../services/heldPhotos.js');
  const held = await holdReported(photos.map((p) => p._id));
  await deletePhotos(photos.filter((p) => !held.has(String(p._id))).map((p) => p.storageKey));
  return (await Photo.deleteMany({ _id: { $in: photos.map((p) => p._id) } })).deletedCount;
}

// Removes photos that have been in the bin for more than 30 days (run by the server every few hours)
export async function purgeExpired() {
  // Albums that have been in the bin for 30 days go for good first, with everything in them
  const oldAlbums = await Album.find({ deletedAt: { $lt: new Date(Date.now() - KEEP_DAYS * DAY) } }).limit(20);
  if (oldAlbums.length) {
    const { destroyAlbum } = await import('./albumController.js');
    for (const a of oldAlbums) { await destroyAlbum(a); }
  }
  const old = await Photo.find({ deletedAt: { $lt: new Date(Date.now() - KEEP_DAYS * DAY) }, flaggedAt: null }, 'storageKey').limit(500);
  if (!old.length) return oldAlbums.length;
  await erase(old);
  return old.length;
}

// GET /api/hidden[?album=]  → the photos you hid from your own view, in every album (or one)
export async function listHidden(req, res) {
  const only = req.query.album;
  if (only && !mongoose.isValidObjectId(only)) return res.json({ photos: [] });
  const rows = await Membership.find({ user: req.user._id, 'hidden.0': { $exists: true }, ...(only && { album: only }) }, 'album hidden via')
    .populate('album', 'name group removed');
  const out = [];
  for (const m of rows) {
    if (!m.album) continue;
    // A friend-group row only counts while they're still in the group
    if (m.via === 'group' && !(await hasGroupAccess(req.user._id, m.album))) continue;
    const photos = await Photo.find({ _id: { $in: m.hidden }, deletedAt: null }).sort({ createdAt: -1 }).populate('uploader', 'name');
    for (const p of photos) out.push({ ...rowOf(p, m.album.name), by: p.uploader?._id.equals(req.user._id) ? 'You' : firstName(p.uploader?.name) });
  }
  res.json({ photos: out });
}
