// Files in the photo storage that nothing in the database points to any more (W-24): left behind when the server stopped
// between saving a file and noting it, or a delete that never finished. Gone through once a day, a part at a time.
//
// It only COUNTS them (the log says how many, never which) until ORPHAN_FILES_DELETE=on is set. Look at the counts for a week
// or two first. And whatever is set:
//   - only names Momento itself makes are looked at (OURS); anything else, legal-hold/ and backups/ included, is left alone
//   - only files older than 7 days (ORPHAN_FILES_DAYS; never under 2), so nothing that's still arriving
//   - not in an album with a legal hold or an open report
//   - at most 500 a day, and none at all when most files look unused (then it's probably the wrong database)
import mongoose from 'mongoose';
import { listFiles, removeFiles } from './storageService.js';
import { Album } from '../models/Album.js';
import { Photo } from '../models/Photo.js';
import { User } from '../models/User.js';
import { HeldPhoto } from '../models/HeldPhoto.js';
import { UploadCheck } from '../models/UploadCheck.js';
import { LegalHold } from '../models/LegalHold.js';
import { Report } from '../models/Report.js';
import { ContestEntry } from '../models/Game.js';
import { ZipFile } from './zipService.js';

const DAY = 86400000, LOOK = 5000, MOST = 500, MIN_DAYS = 2;
const ID = '[0-9a-f]{24}', UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
// The names storageService, coverService, avatarService, contestService, uploadIntake and zipService make. (album) is the
// album they belong to; (main) the name in the database, for a picture's smaller copies
const OURS = [
  new RegExp(`^(?<main>(?<album>${ID})/${UUID}(?:\\.[a-z0-9]{2,5})?)(?:\\.(?:thumb|mini|view|preview)\\.(?:webp|jpg))?$`),
  new RegExp(`^(?<main>covers/(?<album>${ID})/[\\w-]+(?:\\.thumb)?\\.webp)$`),
  new RegExp(`^(?<main>avatars/${ID}/${UUID}\\.webp)$`),
  new RegExp(`^(?<main>temp-minigames/(?<album>${ID})/${ID}/${UUID}\\.jpg)(?:\\.thumb\\.webp)?$`),
  new RegExp(`^(?<main>minigames-top10/(?<album>${ID})/${ID}/${ID}\\.jpg)(?:\\.thumb\\.webp)?$`),
  new RegExp(`^(?<main>zips/(?<album>${ID})/[0-9a-f]{32}\\.zip)$`),
  new RegExp(`^(?<main>quarantine/${UUID})$`),
];
// Every field that holds a file's name
const POINTERS = [
  [Photo, ['storageKey', 'thumbnailKey', 'miniKey', 'viewKey', 'previewKey']], [HeldPhoto, ['storageKey', 'thumbnailKey']],
  [UploadCheck, ['rawKey', 'files.storageKey']], [LegalHold, ['fileKey']], [ContestEntry, ['key', 'thumbKey']],
  [Album, ['cover.key', 'cover.thumbKey']], [User, ['avatarKey']], [ZipFile, ['key']],
];
const at = (row, path) => path.split('.').reduce((o, k) => o?.[k], row);
async function pointedTo(names) {
  const used = new Set();
  await Promise.all(POINTERS.map(async ([model, fields]) => {
    const rows = await model.collection.find({ $or: fields.map((f) => ({ [f]: { $in: names } })) }, { projection: Object.fromEntries(fields.map((f) => [f, 1])) }).toArray();
    for (const row of rows) for (const f of fields) used.add(at(row, f));
  }));
  return used;
}

const Place = mongoose.models.OrphanPlace || mongoose.model('OrphanPlace',
  new mongoose.Schema({ _id: String, day: String, after: String }, { versionKey: false }));

export async function orphanFiles(now = new Date(), { force = false, remove = process.env.ORPHAN_FILES_DELETE === 'on', minAgeDays = Number(process.env.ORPHAN_FILES_DAYS) || 7, look = LOOK, most = MOST } = {}) {
  const today = now.toISOString().slice(0, 10);
  let place = await Place.findById('files').lean();
  if (!force) {
    if (place?.day === today) return null;
    const mine = await Place.updateOne({ _id: 'files', day: place?.day ?? null }, { $set: { day: today } }, { upsert: !place }).catch((err) => { if (err.code === 11000) return null; throw err; });
    if (!mine || !(mine.modifiedCount || mine.upsertedCount)) return null;
  }
  // The next part of the storage, in the order of the names
  const files = await listFiles({ after: place?.after || '', most: look });
  const done = files.length < look, old = now.getTime() - Math.max(MIN_DAYS, minAgeDays) * DAY;
  const [holds, reports] = await Promise.all([LegalHold.distinct('album', { releasedAt: null }), Report.distinct('album', { status: 'open' })]);
  const shielded = new Set([...holds, ...reports].map(String));
  const ours = files.flatMap((f) => {
    const m = f.at.getTime() < old && OURS.map((r) => r.exec(f.key)).find(Boolean);
    return m && !shielded.has(m.groups.album) ? [{ key: f.key, main: m.groups.main }] : [];
  });
  const used = await pointedTo([...new Set(ours.flatMap((f) => [f.key, f.main]))]);
  const unused = ours.filter((f) => !used.has(f.key) && !used.has(f.main)).map((f) => f.key);
  const stopped = remove && unused.length > 20 && unused.length > ours.length / 2;
  const go = remove && !stopped ? unused.slice(0, most) : [];
  if (go.length) await removeFiles(go);
  if (stopped) console.warn('Unused files: most files look unused, so none were removed. Is this the right database for this storage?');
  // (more to remove here than fits in a day: this part again tomorrow)
  const again = go.length && go.length < unused.length;
  place = { after: again ? place?.after || '' : done ? '' : files.at(-1).key };
  await Place.updateOne({ _id: 'files' }, { $set: place }, { upsert: true });
  return { looked: files.length, unused: unused.length, removed: go.length, done, ...(stopped && { stopped }) };
}
