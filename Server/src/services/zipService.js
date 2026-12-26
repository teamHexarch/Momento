import crypto from 'node:crypto';
import { once } from 'node:events';
import { PassThrough } from 'node:stream';
import { ZipArchive } from 'archiver';
import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { Photo } from '../models/Photo.js';
import { User } from '../models/User.js';
import { openPhoto, saveStream, removeFile } from './storageService.js';
import { sendEmail } from './emailService.js';
import { zipReadyHtml } from './emailTemplates.js';

// Big albums are zipped in the background instead of while the browser waits: the zip goes into the
// photo storage, and the person gets an email with a link (good for 3 days). One zip is built at a
// time, so a few big requests at once don't use up the server's memory.

// (ZIP_BIG_PHOTOS lowers the photo count, for tests)
export const BIG_PHOTOS = Number(process.env.ZIP_BIG_PHOTOS) || 300, BIG_BYTES = 1024 ** 3;
const KEEP_MS = 3 * 86400000;

const zipSchema = new mongoose.Schema({
  album: { type: mongoose.Schema.Types.ObjectId, ref: 'Album', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  token: { type: String, required: true },
  key: String,
  name: String,
  status: { type: String, enum: ['queued', 'building', 'ready', 'failed'], default: 'queued' },
  photos: Number,
  // What the person had hidden from their own view when they asked (left out of the zip), and how many times it was started
  hidden: { type: [mongoose.Schema.Types.ObjectId], default: undefined },
  tries: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
zipSchema.index({ album: 1, user: 1, status: 1 });
export const ZipFile = mongoose.models.ZipFile || mongoose.model('ZipFile', zipSchema);

// Is this album too big to zip while the browser waits?
export async function isBig(albumId, hidden = []) {
  const [s] = await Photo.aggregate([
    { $match: { album: albumId, _id: { $nin: hidden }, deletedAt: null } },
    { $group: { _id: null, n: { $sum: 1 }, bytes: { $sum: '$size' } } },
  ]);
  return !!s && (s.n > BIG_PHOTOS || s.bytes > BIG_BYTES);
}

// Starts (or reuses) a background zip for this person and album
export async function requestZip(album, user, hidden = []) {
  const busy = await ZipFile.findOne({ album: album._id, user: user._id, status: { $in: ['queued', 'building'] } });
  if (busy) {
    // Not in this server's hands: a restart cut it off, so it's started again
    if (!inHand.has(busy.id)) { await ZipFile.updateOne({ _id: busy._id }, { hidden }); enqueue(busy.id); }
    return busy;
  }
  const safe = album.name.replace(/[^\w\- ]+/g, '').trim() || 'album';
  const z = await ZipFile.create({ album: album._id, user: user._id, token: crypto.randomBytes(16).toString('hex'), name: `${safe}.zip`, hidden, expiresAt: new Date(Date.now() + KEEP_MS) });
  enqueue(z.id);
  return z;
}

// At start-up: zips a restart or update cut off are made again, so nobody waits for an email that never comes (W-04).
// (Ones from before "hidden" was kept wait until they're asked for again: requestZip.)
export async function resumeZips() {
  const cut = await ZipFile.find({ status: { $in: ['queued', 'building'] }, hidden: { $exists: true }, expiresAt: { $gt: new Date() } }, '_id').sort({ createdAt: 1 });
  for (const z of cut) enqueue(z.id);
  return cut.length;
}

// A zip that was started this many times and never finished may be what stops the server: it's given up on
const MAX_TRIES = 3;
const queue = [], inHand = new Set();
function enqueue(id) {
  if (inHand.has(id)) return;
  inHand.add(id);
  queue.push(id);
  pump();
}
let running = false;
async function pump() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const id = queue.shift();
      await build(id).catch((err) => console.error(`Background zip failed: ${err.message}`));
      inHand.delete(id);
    }
  } finally { running = false; }
}
// For tests: wait until the queue is empty
export const idle = async () => { while (running || queue.length) await new Promise((r) => setTimeout(r, 50)); };

// Puts photos into a zip one at a time: each is fetched (from disk or S3) only when the zip is ready for it. When
// `stopped` rejects (the person left, or the zip can't be saved), the photo that was open is let go of (W-02).
export async function fillZip(zip, photos, stopped) {
  stopped.catch(() => {});
  let photo;
  try {
    for (const [i, p] of photos.entries()) {
      const ext = p.storageKey.slice(p.storageKey.lastIndexOf('.'));
      photo = await openPhoto(p.storageKey);
      zip.append(photo, { name: `${String(i + 1).padStart(4, '0')}${ext}` });
      await Promise.race([once(zip, 'entry'), stopped]);
    }
    await Promise.race([zip.finalize(), stopped]);
  } catch (err) {
    photo?.destroy();
    zip.abort();
    throw err;
  }
}

async function build(id) {
  const z = await ZipFile.findByIdAndUpdate(id, { status: 'building', $inc: { tries: 1 } }, { returnDocument: 'after' }).populate('album', 'name');
  if (!z?.album) return;
  if (z.tries > MAX_TRIES) { await ZipFile.updateOne({ _id: z._id }, { status: 'failed' }); return; }
  const photos = await Photo.find({ album: z.album._id, _id: { $nin: z.hidden || [] }, deletedAt: null }, 'storageKey').sort({ createdAt: 1 });
  const key = `zips/${z.album._id}/${z.token}.zip`;
  const body = new PassThrough();
  const saving = saveStream(key, body, 'application/zip');
  try {
    const zip = new ZipArchive({ store: true });   // photos are already compressed
    zip.pipe(body);
    await fillZip(zip, photos, new Promise((_, stop) => saving.catch(stop)));
    await saving;
    await ZipFile.updateOne({ _id: z._id }, { status: 'ready', key, photos: photos.length });
  } catch (err) {
    await ZipFile.updateOne({ _id: z._id }, { status: 'failed' });
    body.destroy();
    await saving.catch(() => {});
    await removeFile(key).catch(() => {});
    throw err;
  }
  const user = await User.findById(z.user, 'name email');
  const link = `${config.publicUrl}/api/albums/${z.album._id}/zip/${z.token}`;
  if (user) await sendEmail({ to: user.email, subject: `Your download of ${z.album.name} is ready`, html: zipReadyHtml(user, z.album.name, photos.length, link) })
    .catch((err) => console.error(`Zip email failed: ${err.message}`));
}

// The hourly tidy: zips older than 3 days go (file and record)
export async function removeExpiredZips(now = new Date()) {
  const old = await ZipFile.find({ expiresAt: { $lt: now } }).limit(100);
  for (const z of old) {
    if (z.key) await removeFile(z.key).catch(() => {});
    await z.deleteOne();
  }
  return old.length;
}
