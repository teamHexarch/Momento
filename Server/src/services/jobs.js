import mongoose from 'mongoose';
import zlib from 'node:zlib';
import { PassThrough, Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { config } from '../config/env.js';
import { Album } from '../models/Album.js';
import { Membership } from '../models/Membership.js';
import { groupPeopleOf } from './groupAccess.js';
import { Photo } from '../models/Photo.js';
import { User } from '../models/User.js';
import { sendEmail } from './emailService.js';
import { closingHtml, recapHtml } from './emailTemplates.js';
import { saveFile, saveStream, listFolders, removePrefix } from './storageService.js';
import { unsubscribeUrl } from '../controllers/privacyController.js';
import { notify } from './notifyService.js';
import { alert } from './securityAlerts.js';

// Jobs the server runs by itself, once an hour (see server.js). Each one claims its work in the
// database before doing it, so nothing is sent twice even if the server restarts mid-way.
//  - "An album is about to close" emails (the switch under "Email me when")
//  - The weekly recap emails (the same, off by default)
//  - Tidying up: unconfirmed sign-ups after 7 days, join requests left waiting for 30 days
//  - A daily backup of the database, kept 14 days, plus one per month for a year (in the photo bucket)

const HOUR = 3600000, DAY = 24 * HOUR;

// Who is in an album (members, and the people in its friend group)
async function peopleIn(album) {
  const [rows, group] = await Promise.all([
    Membership.find({ album: album._id, via: { $ne: 'group' } }, 'user'),
    groupPeopleOf(album),
  ]);
  return [...new Set([...rows, ...group].map((r) => String(r.user)))];
}
const mail = async (list) => {
  const results = await Promise.allSettled(list.map((m) => sendEmail(m)));
  results.filter((r) => r.status === 'rejected').forEach((r) => console.error(`Job email failed: ${r.reason?.message}`));
  return results.filter((r) => r.status === 'fulfilled').length;
};

// ---- "Your album closes soon": once per album, when uploads close within the next 12 hours ----
export async function closingSoon(now = new Date()) {
  const albums = await Album.find({ endsAt: { $gt: now, $lte: new Date(now.getTime() + 12 * HOUR) }, closingNoticeAt: null }).limit(50);
  let sent = 0;
  for (const a of albums) {
    // Claim it first: only one run ever sends for an album
    const claimed = await Album.findOneAndUpdate({ _id: a._id, closingNoticeAt: null }, { closingNoticeAt: now });
    if (!claimed) continue;
    const ids = await peopleIn(a);
    // Everyone in it gets it in their inbox too (the email only goes to those who didn't turn it off)
    for (const u of ids) await notify({ user: u, type: 'closing', album: a._id });
    const people = await User.find({ _id: { $in: ids }, emailVerified: true, 'notify.closing': { $ne: false } }, 'name email').limit(300);
    const hours = Math.max(1, Math.round((a.endsAt - now) / HOUR));
    const link = `${config.frontendUrl}/albums?album=${a.id}`;
    sent += await mail(people.map((p) => {
      const unsubscribe = unsubscribeUrl(p, 'closing');
      return { to: p.email, subject: `Last chance to add your photos to ${a.name}`, html: closingHtml(p, a, hours, link, unsubscribe), unsubscribe };
    }));
  }
  return sent;
}

// ---- The weekly recap: new photos from other people in your albums this past week ----
export async function weeklyRecap(now = new Date()) {
  const { albumIdsOf } = await import('../controllers/albumController.js');
  const due = await User.find({ emailVerified: true, 'notify.recap': true, $or: [{ recapAt: null }, { recapAt: { $lt: new Date(now - 7 * DAY) } }] }, 'name email').limit(100);
  let sent = 0;
  for (const u of due) {
    const claimed = await User.findOneAndUpdate({ _id: u._id, $or: [{ recapAt: null }, { recapAt: { $lt: new Date(now - 7 * DAY) } }] }, { recapAt: now });
    if (!claimed) continue;
    const ids = await albumIdsOf(u._id);
    if (!ids.length) continue;
    const rows = await Photo.aggregate([
      { $match: { album: { $in: ids }, uploader: { $ne: u._id }, deletedAt: null, createdAt: { $gte: new Date(now - 7 * DAY) } } },
      { $group: { _id: '$album', n: { $sum: 1 } } },
      { $sort: { n: -1 } },
    ]);
    const total = rows.reduce((t, r) => t + r.n, 0);
    if (!total) continue;   // nothing new: no email
    const names = new Map((await Album.find({ _id: { $in: rows.slice(0, 5).map((r) => r._id) } }, 'name')).map((a) => [String(a._id), a.name]));
    const top = rows.slice(0, 5).map((r) => ({ name: names.get(String(r._id)) || 'An album', n: r.n }));
    const unsubscribe = unsubscribeUrl(u, 'recap');
    sent += await mail([{ to: u.email, subject: `${total} new photo${total === 1 ? '' : 's'} in your Momento albums this week`, html: recapHtml(u, total, top, `${config.frontendUrl}/albums`, unsubscribe), unsubscribe }]);
  }
  return sent;
}

// ---- Tidying up ----
// ---- Photos waiting for staff review (promised within 1-2 working days of the upload) ----
// One email per photo to STAFF_REVIEW_EMAIL: on the working day before it's due ("1 working day left") and on
// the day ("due today"), each once. Nothing once it's been reviewed (status is no longer 'review-requested').
export async function reviewReminders(now = new Date()) {
  const [{ ModerationDecision }, { UploadCheck }, { workingDaysLeft }, { fixFileName }] = await Promise.all([
    import('../models/ModerationDecision.js'), import('../models/UploadCheck.js'), import('../utils/workingDays.js'),
    import('../controllers/albumController.js')]);
  const waiting = await ModerationDecision.find({ status: 'review-requested', dueDay: { $exists: true },
    $or: [{ oneDayReminderSent: { $ne: true } }, { dueTodayReminderSent: { $ne: true } }] }).limit(200);
  let sent = 0;
  for (const d of waiting) {
    const left = workingDaysLeft(d.dueDay, now);
    const flag = left === 1 && !d.oneDayReminderSent ? 'oneDayReminderSent' : left <= 0 && !d.dueTodayReminderSent ? 'dueTodayReminderSent' : null;
    if (!flag) continue;
    // Claimed first, so two servers (or two runs) never send the same reminder twice
    const claimed = await ModerationDecision.updateOne({ _id: d._id, status: 'review-requested', [flag]: { $ne: true } }, { $set: { [flag]: true } });
    if (!claimed.modifiedCount) continue;
    const job = await UploadCheck.findById(d._id, 'originalName createdAt kept').lean();
    const album = d.album ? await Album.findById(d.album, 'name').lean() : null;
    const link = `${config.frontendUrl}/review?id=${d._id}`;
    const uploaded = new Date(job?.createdAt || d.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: process.env.REVIEW_TIMEZONE || 'Australia/Sydney' });
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const headline = flag === 'oneDayReminderSent' ? 'Reminder: You haven’t reviewed this photo yet — 1 working day left' : 'Action Required: Photo review is due today';
    const { sendTeamMail } = await import('./teamMail.js');
    await sendTeamMail({
      group: 'system',
      kind: 'review-reminder',
      to: config.staffReview.inbox,
      title: `Review reminder · ${headline}`,
      html: `<p><b>${esc(headline)}</b></p>
        <table cellpadding="6" style="border-collapse:collapse;font-size:14px">
          <tr><td style="color:#5C596B">File</td><td><b>${esc(job?.originalName ? fixFileName(job.originalName) : 'Photo')}</b></td></tr>
          <tr><td style="color:#5C596B">Album</td><td><b>${esc(album?.name || job?.kept?.albumName || '')}</b></td></tr>
          <tr><td style="color:#5C596B">Uploaded</td><td><b>${esc(uploaded)}</b></td></tr>
          <tr><td style="color:#5C596B">Due</td><td><b>${esc(d.dueDay)}</b></td></tr>
        </table>
        <p><a href="${esc(link)}" style="display:inline-block;padding:12px 22px;border-radius:100px;background:#2E2C3A;color:#F8F7FA;text-decoration:none;font-weight:600">Open the review page</a></p>
        <p style="color:#5C596B;font-size:13px">${esc(link)} (staff accounts only)</p>`,
    }).catch((err) => console.error(`Review reminder for ${d.id} failed: ${err.message}`));
    sent++;
  }
  return { reminded: sent };
}

export async function tidy(now = new Date()) {
  const { deleteAccount } = await import('./accountService.js');
  // Sign-ups never confirmed after 7 days, that never made an album or added a photo
  let accounts = 0;
  const stale = await User.find({ emailVerified: false, createdAt: { $lt: new Date(now - 7 * DAY) } }).limit(50);
  for (const u of stale) {
    if (await Album.exists({ host: u._id }) || await Photo.exists({ uploader: u._id })) continue;
    await deleteAccount(u);
    accounts++;
  }
  // Requests to join that nobody answered in 30 days (declined ones stay: the decline sticks)
  const r = await Album.updateMany({ 'requests.status': 'pending', 'requests.at': { $lt: new Date(now - 30 * DAY) } },
    { $pull: { requests: { status: 'pending', at: { $lt: new Date(now - 30 * DAY) } } } });
  // Background zips older than 3 days
  const { removeExpiredZips } = await import('./zipService.js');
  const zips = await removeExpiredZips(now);
  // Expired logins come off every account
  const sessions = await User.updateMany({ 'sessions.expiresAt': { $lte: now } }, { $pull: { sessions: { expiresAt: { $lte: now } } } });
  // Account deletions that stopped halfway (the server restarted, storage was down) are finished
  let resumed = 0;
  for (const u of await User.find({ deletingAt: { $lt: new Date(now - 10 * 60000) } }).select('+deletingAt').limit(20)) {
    await deleteAccount(u);
    resumed++;
  }
  // Resolved reports older than a year go
  const { Report } = await import('../models/Report.js');
  const reports = await Report.deleteMany({ status: { $ne: 'open' }, updatedAt: { $lt: new Date(now - 365 * DAY) } });
  // Photo files whose background delete stopped halfway (services/storageService.js, deletePhotosLater)
  const { drainDeletes } = await import('./storageService.js');
  const { files } = await drainDeletes();
  return { accounts, requests: r.modifiedCount, zips, sessions: sessions.modifiedCount, resumed, reports: reports.deletedCount, files };
}

// ---- Once a day: rows that point at a photo or album that no longer exists (audit B3) ----
// Comments and reports of deleted photos, notifications and reports of deleted albums. Deleting an album already
// removes its own; this catches the rest (single photos deleted for good, older data). Up to 5,000 of each a night.
async function claimDaily(id, now) {
  const day = now.toISOString().slice(0, 10);
  if ((await JobState.updateOne({ _id: id, at: { $lt: new Date(day) } }, { at: now })).modifiedCount === 1) return true;
  if (await JobState.exists({ _id: id })) return false;
  try { await JobState.create({ _id: id, at: now }); return true; } catch { return false; }
}
export async function orphans(now = new Date(), { force = false } = {}) {
  if (!force && !await claimDaily('orphans', now)) return null;
  const [{ PhotoComment }, { Report }, { Notification }, { UploadConsent }, { User }] = await Promise.all([
    import('../models/PhotoComment.js'), import('../models/Report.js'), import('../models/Notification.js'),
    import('../models/UploadConsent.js'), import('../models/User.js')]);
  const missing = async (model, field, target, extra = {}) => {
    const rows = await model.aggregate([
      { $match: { [field]: { $type: 'objectId' }, ...extra } },
      { $lookup: { from: target.collection.name, localField: field, foreignField: '_id', as: 'x', pipeline: [{ $project: { _id: 1 } }] } },
      { $match: { x: { $size: 0 } } }, { $limit: 5000 }, { $project: { _id: 1 } }]);
    if (!rows.length) return 0;
    return (await model.deleteMany({ _id: { $in: rows.map((r) => r._id) } })).deletedCount;
  };
  // (a deleted photo staff still have to decide on keeps its reports: services/heldPhotos.js)
  const { HeldPhoto } = await import('../models/HeldPhoto.js');
  const notHeld = { photo: { $nin: await HeldPhoto.distinct('_id') } };
  return {
    comments: await missing(PhotoComment, 'photo', Photo),
    reports: await missing(Report, 'photo', Photo, notHeld),
    albumReports: await missing(Report, 'album', Album, notHeld),
    notifications: await missing(Notification, 'album', Album),
    uploadConsents: await missing(UploadConsent, 'album', Album) + await missing(UploadConsent, 'user', User),
  };
}

// ---- Daily backup: every collection, as compressed JSON lines, into the photo storage ----
// backups/day-<YYYY-MM-DD>/ for each of the last 14 days (BACKUP_DAYS); backups/month-<YYYY-MM>/ keeps the last one
// of every month, for 12 months. Restore with scripts/restoreBackup.js.
export const BACKUP_DAYS = 14;
const JobState = mongoose.models.JobState || mongoose.model('JobState', new mongoose.Schema({ _id: String, at: Date }, { versionKey: false }));
// The separate backup bucket (BACKUP_BUCKET), or null to keep backups in the photo bucket
let vaultStore;
async function backupStore() {
  if (!config.aws.backupBucket) return null;
  if (vaultStore) return vaultStore;
  const [{ S3Client }, { objectStorage }] = await Promise.all([import('@aws-sdk/client-s3'), import('./storage/objectStorage.js')]);
  const credentials = config.aws.backupKeyId && config.aws.backupSecret
    ? { accessKeyId: config.aws.backupKeyId, secretAccessKey: config.aws.backupSecret } : undefined;
  vaultStore = objectStorage({ name: 's3-backup', label: 'Backup bucket', bucket: config.aws.backupBucket,
    keyHint: 'give the backup key s3:PutObject on this bucket',
    client: new S3Client({ region: config.aws.region, maxAttempts: 3, ...(credentials && { credentials }) }) });
  return vaultStore;
}
export async function backup(now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  // Once a day, whichever hourly run gets there first
  let claimed = (await JobState.updateOne({ _id: 'backup', at: { $lt: new Date(day) } }, { at: now })).modifiedCount === 1;
  if (!claimed && !(await JobState.exists({ _id: 'backup' }))) {
    try { await JobState.create({ _id: 'backup', at: now }); claimed = true; } catch { /* another run got there first */ }
  }
  if (!claimed) return null;
  try {
    return await writeBackup(now, day);
  } catch (err) {
    // A failed backup gives the day back, so the next hourly run tries again, and a person is told (once a day)
    await JobState.deleteOne({ _id: 'backup' });
    if (await claimDaily('backup-alert', now)) {
      await alert('The daily backup failed', [`Day: ${day}`, `Bucket: ${config.aws.backupBucket || '(the photo storage)'}`,
        `Error: ${err.name}: ${err.message}`, 'The server tries again every hour until it works.']).catch(() => {});
    }
    throw err;
  }
}
async function writeBackup(now, day) {
  const month = now.toISOString().slice(0, 7);
  const { EJSON } = mongoose.mongo.BSON;
  const db = mongoose.connection.db;
  const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).filter((n) => !n.startsWith('system.'));
  let docs = 0;
  const vault = await backupStore();
  const put = vault ? (key, body, type) => vault.save(key, body, type) : saveFile;
  const putStream = vault ? (key, body, type) => vault.saveStream(key, body, type) : saveStream;
  const folders = [`backups/day-${day}`, `backups/month-${month}`];
  // One line per document, no line break at the end
  async function* lines(name) {
    let first = true;
    for await (const d of db.collection(name).find({})) {
      yield (first ? '' : '\n') + EJSON.stringify(d, { relaxed: false });
      first = false; docs++;
    }
  }
  // Read, compressed and stored a little at a time (W-16): a big collection never has to fit in memory. Both copies are
  // written from one reading; when either fails, or the reading does, all of it stops and the backup counts as failed
  for (const name of names) {
    // (the listener: a stream stopped after its own part is done still says 'error', which would end the server unheard)
    const zip = zlib.createGzip().on('error', () => {});
    const copies = folders.map(() => new PassThrough().on('error', () => {}));
    for (const copy of copies) zip.pipe(copy);
    const work = [pipeline(Readable.from(lines(name)), zip), ...copies.map((copy, i) => putStream(`${folders[i]}/${name}.jsonl.gz`, copy, 'application/gzip'))];
    try { await Promise.all(work); }
    catch (err) {
      for (const s of [zip, ...copies]) s.destroy(err);
      await Promise.allSettled(work);
      throw err;
    }
  }
  // Last: it says the backup is complete (restoreBackup.js needs it). Until 27 Dec 2026 only the day's copy had one, so
  // restoring a month's copy from before then needs the day's _info.json put beside it
  const info = Buffer.from(JSON.stringify({ at: now, collections: names, documents: docs }, null, 2));
  for (const folder of folders) await put(`${folder}/_info.json`, info, 'application/json');
  // In the separate backup bucket, old backups are expired by the bucket's own lifecycle rule (the server's key there
  // can only add files), so nothing more to do here
  if (vault) return { collections: names.length, documents: docs, bucket: config.aws.backupBucket };
  // Monthly backups are kept 12 months, so a deleted account is gone from every backup within a year
  const oldest = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 12, 1)).toISOString().slice(0, 7);
  // Daily backups go after BACKUP_DAYS days. The older weekday folders (day-Mon … day-Sun, before 2026-11-25) go once
  // a week of dated ones exists, so there's never a gap.
  const firstKept = new Date(Date.parse(day) - (BACKUP_DAYS - 1) * DAY).toISOString().slice(0, 10);
  const kept = await listFolders('backups/');
  const dated = kept.filter((f) => /backups\/day-\d{4}-\d{2}-\d{2}\/$/.test(f)).length;
  let expired = 0, expiredDays = 0;
  for (const folder of kept) {
    const m = /backups\/month-(\d{4}-\d{2})\/$/.exec(folder);
    if (m && m[1] < oldest) { await removePrefix(folder); expired++; }
    const d = /backups\/day-(\d{4}-\d{2}-\d{2})\/$/.exec(folder);
    if (d && d[1] < firstKept) { await removePrefix(folder); expiredDays++; }
    if (/backups\/day-[A-Z][a-z]{2}\/$/.test(folder) && dated >= 7) { await removePrefix(folder); expiredDays++; }
  }
  return { collections: names.length, documents: docs, expiredMonths: expired, expiredDays };
}

// Runs every job once (each catches its own errors)
export async function runJobs() {
  const step = async (name, fn) => {
    try {
      const r = await fn();
      if (r && (typeof r !== 'object' || Object.values(r).some(Boolean))) console.log(`Job ${name}: ${JSON.stringify(r)}`);
    } catch (err) { console.error(`Job ${name} failed: ${err.message}`); }
  };
  await step('closing-soon emails', () => closingSoon());
  await step('review reminders', () => reviewReminders());
  // Photo competitions open for more than 24 hours: ended, keeping the top 10 (services/contestService.js)
  await step('competitions', async () => (await import('./contestService.js')).sweepContests());
  if (config.features.recap) await step('weekly recaps', () => weeklyRecap());   // parked: FEATURE_RECAP=on
  await step('tidy', () => tidy());
  await step('host feedback', async () => (await import('./betaMetrics.js')).hostFeedback());
  await step('beta numbers', async () => (await import('./betaMetrics.js')).weeklyBetaEmail());
  await step('orphans', () => orphans());
  await step('unused files', async () => (await import('./orphanFiles.js')).orphanFiles());
  await step('unused data', async () => (await claimDaily('retention', new Date())) ? (await import('./retention.js')).retention() : null);
  // Link-preview pictures used to be kept under og/ in storage, and stayed after their photo was deleted (audit M8).
  // Nothing is saved there any more; what's left goes (looked at once a day)
  await step('old link previews', async () => { if (await claimDaily('old-link-previews', new Date())) await removePrefix('og/'); });
  await step('backup', () => backup());
  // Last, because it can take 10 minutes: photos from before the stricter clean-up at upload
  await step('older photos', async () => (await import('./oldPhotos.js')).cleanSomeOldPhotos());
}
