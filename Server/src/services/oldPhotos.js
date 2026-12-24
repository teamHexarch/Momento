// Photos from before the clean-up at upload got stricter (audit H2 and M6) are cleaned in the background, a few at a
// time (services/jobs.js, every hour), until none are left:
//   - a moving picture becomes one still picture, its first: only that one was ever checked for nudity. This is for good
//   - anything hidden in an original file goes (where it was taken, a motion photo's video, a second picture). The
//     picture itself stays exactly the same, and a file is only replaced once that has been checked
// New uploads are marked clean as they're stored (storageService.storePhoto), so each photo is looked at once.
// Reported photos wait until staff have decided: they may be evidence, so nothing about them changes.
import crypto from 'node:crypto';
import { buffer } from 'node:stream/consumers';
import sharp from 'sharp';
import { Photo } from '../models/Photo.js';
import { HeldPhoto } from '../models/HeldPhoto.js';
import { Report } from '../models/Report.js';
import { ContestEntry } from '../models/Game.js';
import { stripLocation } from '../utils/gpsStrip.js';
import { sanitizePhoto, isMoving, readableImage, RAW_TYPES } from './imageService.js';
import { openPhoto, saveFile, storePhoto, deletePhoto, CLEAN_VERSION } from './storageService.js';

const MAX_TRIES = 3;
const RAW = new Set(Object.values(RAW_TYPES));
const quiet = { timestamps: false };   // nothing people see changed, so open albums needn't refresh
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// Do both files show the same picture? Decoded in full, compared small
async function samePicture(a, b) {
  const look = async (file) => sharp(await readableImage(file), { limitInputPixels: false, failOn: 'none' }).resize(96, 96, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const size = async (file) => { const m = await sharp(file, { limitInputPixels: false }).metadata(); return `${m.format} ${m.width}x${m.height} ${m.orientation || 1}`; };
  return await size(a) === await size(b) && (await look(a)).data.equals((await look(b)).data);
}

// What happened to one photo: 'still', 'cleaned' or 'fine'
async function cleanOne(photo) {
  const original = await buffer(await openPhoto(photo.storageKey));
  const raw = RAW.has(photo.mimeType);
  // The fingerprint of older photos that have none: taken now, so a takedown still finds every copy
  const mark = { cleaned: CLEAN_VERSION, ...(!photo.hash && { hash: crypto.createHash('sha256').update(original).digest('hex') }) };
  const here = { _id: photo._id, storageKey: photo.storageKey };

  if (!raw && await isMoving(original)) {
    const { takenAt, ...clean } = await sanitizePhoto(original, { name: photo.originalName });
    // The new files first; the photo then points at them; only then do the old ones go
    const files = await storePhoto(String(photo.album), clean);
    const moved = await Photo.updateOne(here, { $set: { ...files, ...mark }, $unset: { cleanTries: 1 } });
    // (deleted meanwhile: the new files go instead)
    await deletePhoto(moved.matchedCount ? photo.storageKey : files.storageKey);
    return 'still';
  }

  const { buffer: clean } = stripLocation(original);
  if (clean.equals(original)) { await Photo.updateOne(here, { $set: mark, $unset: { cleanTries: 1 } }, quiet); return 'fine'; }
  // (a camera RAW can't be decoded here: its hidden parts are blanked in place, so its size must not change)
  if (raw ? clean.length !== original.length : !await samePicture(original, clean)) throw new Error('the cleaned file looks different');
  // The same address, replaced in one step, so nobody ever opens half a file
  await saveFile(photo.storageKey, clean, photo.mimeType);
  await Photo.updateOne(here, { $set: { ...mark, size: clean.length }, $unset: { cleanTries: 1 } }, quiet);
  return 'cleaned';
}

// Photo competition entries: kept as a preview, which could move too
async function cleanEntries() {
  let still = 0;
  for (const e of await ContestEntry.find({ mime: 'image/webp', cleaned: null }).limit(50)) {
    try {
      const file = await buffer(await openPhoto(e.key));
      if (await isMoving(file)) { await saveFile(e.key, await sharp(file).webp({ quality: 82 }).toBuffer(), e.mime); still++; }
    } catch (err) { console.error(`Older competition entry ${e.id}: ${err.message}`); }
    await ContestEntry.updateOne({ _id: e._id }, { $set: { cleaned: CLEAN_VERSION } });
  }
  return still;
}

// Works for up to maxMs, one photo at a time with a pause after each, so the site stays quick
export async function cleanOldPhotos({ maxMs = 10 * 60000, pause = 500 } = {}) {
  const until = Date.now() + maxMs, count = { checked: 0, still: 0, cleaned: 0, failed: 0, entries: await cleanEntries() };
  const reported = await Report.distinct('photo', { status: 'open' });
  const old = { cleaned: null, cleanTries: { $not: { $gte: MAX_TRIES } }, flaggedAt: null, auditHidden: { $ne: true } };
  const replaced = [];
  let last = null;
  while (Date.now() < until) {
    const photo = await Photo.findOne({ ...old, _id: { $nin: reported, ...(last && { $gt: last }) } }).sort({ _id: 1 });
    if (!photo) break;
    last = photo._id;
    count.checked++;
    try {
      const what = await cleanOne(photo);
      if (what !== 'fine') count[what]++;
      if (what === 'cleaned') replaced.push(photo);
    } catch (err) {
      count.failed++;
      console.error(`Older photo ${photo.id} left as it was: ${err.message}`);
      await Photo.updateOne({ _id: photo._id }, { $inc: { cleanTries: 1 } }, quiet);
    }
    if (pause) await wait(pause);
  }
  // Deleted at the very moment its file was replaced: the replacement goes too
  for (const p of replaced) {
    if (!await Photo.exists({ _id: p._id }) && !await HeldPhoto.exists({ _id: p._id })) await deletePhoto(p.storageKey);
  }
  return { ...count, left: await Photo.countDocuments({ ...old, _id: { $nin: reported } }) };
}

// For the hourly jobs: once there's nothing left, it's only looked at once a day
let restUntil = 0;
export async function cleanSomeOldPhotos() {
  if (Date.now() < restUntil) return null;
  const done = await cleanOldPhotos();
  if (!done.left) restUntil = Date.now() + 86400000;
  return done;
}
