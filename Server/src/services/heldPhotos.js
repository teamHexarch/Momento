// Reported photos can't be destroyed before staff have seen them (security audit H3). Every way a person can delete a
// photo for good (the photo itself, the bin, its album, their account, the 30-day clean-ups) asks holdReported first.
import { Photo } from '../models/Photo.js';
import { HeldPhoto } from '../models/HeldPhoto.js';
import { Report } from '../models/Report.js';
import { Album } from '../models/Album.js';
import { User } from '../models/User.js';
import { deletePhotos } from './storageService.js';

const FIELDS = ['album', 'uploader', 'storageKey', 'thumbnailKey', 'originalName', 'mimeType', 'size', 'hash', 'createdAt'];

/**
 * Of these photos (ids), copies the ones staff still have to decide on into the staff-only holding area.
 * Returns a Set of their ids (strings): the caller deletes every Photo row as usual, but leaves these photos' files
 * and reports alone.
 */
export async function holdReported(ids) {
  if (!ids.length) return new Set();
  const reported = await Report.distinct('photo', { photo: { $in: ids }, status: 'open' });
  const photos = await Photo.find({ _id: { $in: ids }, $or: [{ _id: { $in: reported } }, { flaggedAt: { $ne: null } }, { auditHidden: true }] }).lean();
  if (!photos.length) return new Set();
  const [albums, people] = await Promise.all([
    Album.find({ _id: { $in: photos.map((p) => p.album) } }, 'name code').setOptions({ withDeleted: true }).lean(),
    User.find({ _id: { $in: photos.map((p) => p.uploader) } }, 'name email').lean(),
  ]);
  const byId = (rows) => new Map(rows.map((r) => [String(r._id), r]));
  const albumOf = byId(albums), personOf = byId(people);
  await HeldPhoto.bulkWrite(photos.map((p) => {
    const album = albumOf.get(String(p.album)), person = personOf.get(String(p.uploader));
    return { updateOne: { filter: { _id: p._id }, upsert: true, update: { $setOnInsert: {
      ...Object.fromEntries(FIELDS.filter((k) => p[k] !== undefined).map((k) => [k, p[k]])),
      albumName: album?.name, albumCode: album?.code, uploaderName: person?.name, uploaderEmail: person?.email, heldAt: new Date(),
    } } } };
  }));
  const held = photos.map((p) => p._id);
  await keepReported(held);
  return new Set(held.map(String));
}

// Staff find these photos through their reports. When the people who reported one have deleted their accounts (their
// reports go with them), one report with no name on it keeps the photo in the staff list.
export async function keepReported(ids) {
  if (!ids.length) return;
  const [held, hidden, open] = await Promise.all([
    HeldPhoto.find({ _id: { $in: ids } }, 'album').lean(),
    Photo.find({ _id: { $in: ids }, flaggedAt: { $ne: null } }, 'album').lean(),
    Report.distinct('photo', { photo: { $in: ids }, status: 'open' }),
  ]);
  const seen = new Set(open.map(String));
  for (const p of [...held, ...hidden]) {
    if (seen.has(String(p._id))) continue;
    seen.add(String(p._id));
    await Report.updateOne({ photo: p._id, reporter: null }, { $set: { album: p.album, source: 'model', reason: 'other', status: 'open',
      note: 'Reported by people whose accounts have since been deleted.' } }, { upsert: true });
  }
}

// ---- For the staff tools ----
// A photo by id, wherever it is now
export const photoForStaff = async (id) => await Photo.findById(id) || HeldPhoto.findById(id);

// Removes held photos for good, files too. Returns how many.
export async function dropHeld(filter) {
  const rows = await HeldPhoto.find(filter, 'storageKey').lean();
  if (!rows.length) return 0;
  await deletePhotos(rows.map((p) => p.storageKey));
  return (await HeldPhoto.deleteMany({ _id: { $in: rows.map((p) => p._id) } })).deletedCount;
}
