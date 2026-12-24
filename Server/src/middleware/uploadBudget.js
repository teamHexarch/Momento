import { HttpError } from '../utils/httpError.js';
import { UploadCharge } from '../models/UploadCharge.js';

// Uploads are read into memory (so they can be checked before anything is stored), and one request may
// carry 30 photos. So there's a ceiling on how much upload data the server holds at once
// (UPLOAD_MEMORY_MB, 400 unless set; the server has 1 GB), and each account may send 4 uploads at a time (the page sends 3 side by side).
// One account's uploads together may hold at most UPLOAD_USER_MB (150) of that, so a single account can't
// fill it and make everyone else wait. (One upload alone may be bigger, up to the ceiling: a big camera RAW.)
// Over any of these, the upload is turned away straight away, before any of it is read; the page can try again.
const BUDGET = (Number(process.env.UPLOAD_MEMORY_MB) || 400) * 1024 * 1024;
const USER_SHARE = (Number(process.env.UPLOAD_USER_MB) || 150) * 1024 * 1024;
const PER_USER = 4;
let inFlight = 0;
const perUser = new Map(), userBytes = new Map();

export function uploadBudget(req, res, next) {
  const size = Number(req.get('content-length'));
  // Browsers always say how big an upload is; one that won't is refused
  if (!Number.isFinite(size) || size <= 0) return next(new HttpError(411, 'The upload didn’t say how big it is. Try again.'));
  if (size > BUDGET) return next(new HttpError(413, 'That upload is too large. Send fewer photos at a time.'));
  const who = String(req.user?._id || req.ip);
  if ((perUser.get(who) || 0) >= PER_USER) return next(new HttpError(429, 'Wait for your other upload to finish, then try again.', 'upload-busy'));
  const mine = userBytes.get(who) || 0;
  if (mine > 0 && mine + size > USER_SHARE) return next(new HttpError(429, 'Wait for your other upload to finish, then try again.', 'upload-busy'));
  if (inFlight + size > BUDGET) return next(new HttpError(503, 'Momento is busy with a lot of uploads right now. Try again in a minute.', 'busy'));
  inFlight += size;
  perUser.set(who, (perUser.get(who) || 0) + 1);
  userBytes.set(who, mine + size);
  let done = false;
  const release = () => {
    if (done) return;
    done = true;
    inFlight -= size;
    const n = (perUser.get(who) || 1) - 1;
    if (n) perUser.set(who, n); else perUser.delete(who);
    const left = (userBytes.get(who) || size) - size;
    if (left > 0) userBytes.set(who, left); else userBytes.delete(who);
  };
  res.on('finish', release);
  res.on('close', release);
  next();
}

// For tests
export const uploadsInFlight = () => ({ bytes: inFlight, users: perUser.size });

// ---- Daily storage quota (audit M3, M5) ----
// What one account may send in 24 hours, in bytes: UPLOAD_DAY_GB (5 GB unless set). Stops one account filling the
// photo bucket (and the bill) through albums it made itself. Counted in the database (models/UploadCharge.js) before
// anything is sent, so it holds after a restart and for photos that are never published.
const DAY = 86400000;
const DAY_QUOTA = (Number(process.env.UPLOAD_DAY_GB) || 5) * 1024 ** 3;
// Adds the rows first and counts after, so requests sent at the same moment can't each see the same free room.
// Over the limit: they're taken out again and it throws a 429 daily-quota.
async function charge(userId, rows) {
  if (!rows.length) return [];
  const at = new Date(Date.now());
  const added = await UploadCharge.insertMany(rows.map((r) => ({ ...r, user: userId, at })));
  const [day] = await UploadCharge.aggregate([
    { $match: { user: userId, at: { $gt: new Date(at.getTime() - DAY) } } },
    { $group: { _id: null, bytes: { $sum: '$bytes' } } },
  ]);
  if (day.bytes > DAY_QUOTA) {
    await UploadCharge.deleteMany({ _id: { $in: added.map((r) => r._id) } });
    throw new HttpError(429, `You’ve added a lot today (the limit is ${DAY_QUOTA / 1024 ** 3} GB a day). Try the rest tomorrow.`, 'daily-quota');
  }
  return added;
}

// Direct uploads: a place in storage for each file ({ size, sha256 }), counted against the day. A photo that was
// asked for before and never processed (a dropped connection) keeps its place and isn't counted again.
export async function chargeDirect(userId, albumId, files, newKey) {
  const open = await UploadCharge.find({ user: userId, at: { $gt: new Date(Date.now() - DAY / 2) }, album: albumId,
    hash: { $in: files.map((f) => f.sha256) }, used: false }).lean();
  const keys = files.map((f) => {
    const i = open.findIndex((r) => r.hash === f.sha256 && r.bytes === f.size);
    return i < 0 ? null : open.splice(i, 1)[0].key;
  });
  const rows = [];
  files.forEach((f, i) => {
    if (keys[i]) return;
    keys[i] = newKey();
    rows.push({ bytes: f.size, key: keys[i], album: albumId, hash: f.sha256, used: false });
  });
  await charge(userId, rows);
  return keys;
}
// True for the one request that gets to process what was sent to this place: from then on it isn't given out again
export async function claimDirect(userId, key) {
  return Boolean(await UploadCharge.findOneAndUpdate({ user: userId, key, used: false }, { $set: { used: true } }));
}

// Uploads through the server: the whole request is counted before it's read. req.settleQuota(bytes) then corrects it
// to what was really kept (copies and photos left out aren't stored). An upload that's cut off or refused counts nothing.
export async function dailyQuota(req, res, next) {
  try {
    const [row] = await charge(req.user._id, [{ bytes: Number(req.get('content-length')) || 0 }]);
    let settled = false, last = Promise.resolve();
    // One after the other: the connection may close while the photos it did send are still being queued
    req.settleQuota = (bytes) => {
      settled = true;
      last = last.then(() => (bytes
        ? UploadCharge.updateOne({ _id: row._id }, { $set: { user: row.user, at: row.at, bytes } }, { upsert: true })
        : UploadCharge.deleteOne({ _id: row._id })))
        .catch((err) => console.error('Daily upload total not corrected:', err.message));
      return last;
    };
    res.on('close', () => { if (!settled) req.settleQuota(0); });
    next();
  } catch (err) { next(err); }
}
