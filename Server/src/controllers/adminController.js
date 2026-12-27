import { fixFileName } from './albumController.js';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Photo } from '../models/Photo.js';
import { Report } from '../models/Report.js';
import { Takedown } from '../models/Takedown.js';
import { HeldPhoto } from '../models/HeldPhoto.js';
import { ModerationDecision } from '../models/ModerationDecision.js';
import { UploadCheck } from '../models/UploadCheck.js';
import { Album } from '../models/Album.js';
import { SecuritySetting } from '../models/SecuritySetting.js';
import { deletePhotos, openPhoto } from '../services/storageService.js';
import { photoForStaff, dropHeld } from '../services/heldPhotos.js';
import { sha256 } from '../services/contentSafety.js';
import { staffSawMinor } from '../services/nsfwService.js';
import { forgetSwitches } from '../services/switches.js';
import { audit } from '../services/auditService.js';
import { notOwner } from '../middleware/adminAccess.js';
import { HttpError } from '../utils/httpError.js';
import { sendStream } from '../utils/sendStream.js';
import { PUBLISH_MAX } from '../services/rekognitionService.js';
import { REASON_KEYS, MUST_STAY_PRIVATE } from '../utils/reviewReasons.js';

// Staff tools (all under /api/admin, staff only: everyone else gets 404). Every action is in the audit log.
const STRIKES_TO_SUSPEND = 3;
const UNDER_REVIEW = 'Account under review';   // what a legal hold sets
const id = (v) => { if (!mongoose.isValidObjectId(v)) throw new HttpError(404, 'Not found.'); return v; };

// ---- Reports ----
// GET /api/admin/reports[?status=open|removed|dismissed]
export async function reports(req, res) {
  const status = ['open', 'removed', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
  const rows = await Report.find({ status }).sort({ createdAt: -1 }).limit(200).lean();
  // For the review page: the album's name, and where the photo is now (photoState): 'shown' in its album, 'hidden' from
  // everyone by reports, in the 'bin', 'deleted' (kept for staff only, services/heldPhotos.js) or 'gone' (nothing to decide)
  const [photos, held, albums] = await Promise.all([
    Photo.find({ _id: { $in: rows.map((r) => r.photo) } }, 'flaggedAt auditHidden deletedAt').lean(),
    HeldPhoto.find({ _id: { $in: rows.map((r) => r.photo) } }, 'albumName').lean(),
    Album.find({ _id: { $in: rows.map((r) => r.album) } }, 'name deletedAt').setOptions({ withDeleted: true }).lean(),
  ]);
  const byId = (list) => new Map(list.map((x) => [String(x._id), x]));
  const photoOf = byId(photos), heldOf = byId(held), albumOf = byId(albums);
  const where = (r) => {
    const photo = photoOf.get(String(r.photo)), album = albumOf.get(String(r.album));
    if (heldOf.has(String(r.photo))) return 'deleted';
    if (!photo) return 'gone';
    return photo.flaggedAt || photo.auditHidden ? 'hidden' : photo.deletedAt || album?.deletedAt ? 'bin' : 'shown';
  };
  res.json({ reports: rows.map((r) => ({ id: String(r._id), photo: String(r.photo), album: String(r.album), reporter: r.reporter ? String(r.reporter) : null, source: r.source || 'user', reason: r.reason, note: r.note, status: r.status, at: r.createdAt,
    albumName: albumOf.get(String(r.album))?.name || heldOf.get(String(r.photo))?.albumName || null, photoState: where(r) })) });
}

// POST /api/admin/reports/:id/dismiss  Nothing wrong: the report closes, and if reports had hidden the
// photo from everyone, it comes back (or, if its owner had deleted it meanwhile, that deletion is finished)
export async function dismissReport(req, res) {
  const r = await Report.findById(id(req.params.id));
  if (!r) throw new HttpError(404, 'Not found.');
  await Report.updateMany({ photo: r.photo, status: 'open' }, { status: 'dismissed', decidedBy: req.user._id, decidedAt: new Date() });
  await Photo.updateOne({ _id: r.photo, flaggedAt: { $ne: null } }, { $unset: { flaggedAt: 1, auditHidden: 1, deletedAt: 1, deletedBy: 1 } });
  await dropHeld({ _id: r.photo });
  await audit('report.dismissed', { req, target: r.photo });
  res.json({ ok: true });
}

// ---- POST /api/admin/photos/:id/takedown  { reason, notice } ----
// Removes the photo for good (files too), records the notice, bans the file's fingerprint, closes its
// reports, and gives the uploader a strike for copyright (3 strikes suspend the account).
export async function takedown(req, res) {
  const { reason, notice } = readTakedown(req);
  const photo = await photoForStaff(id(req.params.id));
  if (!photo) throw new HttpError(404, 'Photo not found.');
  let hash = photo.hash;
  if (!hash) {
    const chunks = [];
    for await (const c of await openPhoto(photo.storageKey)) chunks.push(c);
    hash = sha256(Buffer.concat(chunks));
  }
  await Takedown.create({ hash, photo: photo._id, album: photo.album, uploader: photo.uploader, reason, notice, by: req.user._id });
  await deletePhotos([photo.storageKey]);
  await Photo.deleteOne({ _id: photo._id });
  await Report.updateMany({ photo: photo._id, status: 'open' }, { status: 'removed', decidedBy: req.user._id, decidedAt: new Date() });
  // Any other copy of the same file elsewhere goes too
  const copies = await Photo.find({ hash, _id: { $ne: photo._id } }, 'storageKey');
  if (copies.length) { await deletePhotos(copies.map((p) => p.storageKey)); await Photo.deleteMany({ _id: { $in: copies.map((p) => p._id) } }); }
  await dropHeld({ _id: photo._id });
  const { removeContestEntries } = await import('../services/contestService.js');
  const alsoRemoved = copies.length + await dropHeld({ hash }) + await removeContestEntries({ hash });
  const { strikes, suspended } = await strike(req, reason, photo.uploader);
  await audit('takedown', { req, target: photo._id, meta: { reason, uploader: String(photo.uploader), strikes, copies: alsoRemoved } });
  res.json({ removed: 1 + alsoRemoved, strikes, suspended });
}
// POST /api/admin/contest-entries/:id/takedown  { reason, notice }: the same for a photo entered in a competition (its id
// is in the picture's address, .../submissions/<id>/image). Entries from before 2026-12-26 have no fingerprint to ban.
export async function takedownEntry(req, res) {
  const { reason, notice } = readTakedown(req);
  const { ContestEntry } = await import('../models/Game.js');
  const { removeContestEntries } = await import('../services/contestService.js');
  const entry = await ContestEntry.findById(id(req.params.id)).lean();
  if (!entry) throw new HttpError(404, 'Photo not found.');
  const { hash } = entry;
  if (hash) await Takedown.create({ hash, photo: entry._id, album: entry.album, uploader: entry.user, reason, notice, by: req.user._id });
  // Any other copy of the same file goes too
  const removed = await removeContestEntries({ _id: entry._id }) + await removeCopies(hash);
  const { strikes, suspended } = await strike(req, reason, entry.user);
  await audit('takedown', { req, target: entry._id, meta: { kind: 'contest-entry', reason, uploader: String(entry.user), strikes, removed } });
  res.json({ removed, strikes, suspended });
}
// Every copy of a file, by its fingerprint: in albums, held for staff, and in competitions. Returns how many
async function removeCopies(hash) {
  if (!hash) return 0;
  const { removeContestEntries } = await import('../services/contestService.js');
  const copies = await Photo.find({ hash }, 'storageKey');
  if (copies.length) { await deletePhotos(copies.map((p) => p.storageKey)); await Photo.deleteMany({ _id: { $in: copies.map((p) => p._id) } }); }
  return copies.length + await removeContestEntries({ hash }) + await dropHeld({ hash });
}
function readTakedown(req) {
  const reason = ['copyright', 'abuse', 'nudity', 'privacy', 'other'].includes(req.body?.reason) ? req.body.reason : null;
  if (!reason) throw new HttpError(400, 'Say why: copyright, abuse, nudity, privacy or other.');
  return { reason, notice: String(req.body?.notice ?? '').slice(0, 5000) };
}
// A copyright takedown counts against the uploader; STRIKES_TO_SUSPEND of them suspend the account
async function strike(req, reason, uploader) {
  let strikes = null, suspended = false;
  if (reason === 'copyright' && uploader) {
    const u = await User.findOneAndUpdate({ _id: uploader }, { $inc: { strikes: 1 } }, { returnDocument: 'after' });
    strikes = u?.strikes ?? null;
    if (u && u.strikes >= STRIKES_TO_SUSPEND && !u.suspendedAt) {
      await User.updateOne({ _id: u._id }, { $set: { suspendedAt: new Date(), suspendedReason: `${u.strikes} copyright strikes` } });
      suspended = true;
      await audit('account.suspended', { req, target: u._id, meta: { strikes: u.strikes } });
    }
  }
  return { strikes, suspended };
}

// POST /api/admin/users/:id/unsuspend  (also clears strikes when { clearStrikes: true })
// Only an owner can lift a legal hold's suspension (security audit M7). The holds are looked at too: an account that was
// already suspended for something else when it was put on hold keeps its first reason.
export async function unsuspend(req, res) {
  const refused = notOwner(req);
  if (refused) {
    const { LegalHold } = await import('../models/LegalHold.js');
    const user = await User.findById(id(req.params.id), 'suspendedReason').lean();
    if (user?.suspendedReason === UNDER_REVIEW || await LegalHold.exists({ uploader: id(req.params.id), releasedAt: null })) throw refused;
  }
  const set = { $unset: { suspendedAt: 1, suspendedReason: 1 }, ...(req.body?.clearStrikes === true && { $set: { strikes: 0 } }) };
  const r = await User.updateOne({ _id: id(req.params.id) }, set);
  if (!r.matchedCount) throw new HttpError(404, 'Not found.');
  await audit('account.unsuspended', { req, target: req.params.id });
  res.json({ ok: true });
}

// ---- What staff may approve (W-26) ----
// Above what publishes by itself (75 and up), or never checked; the rest are held only for a look at ages
const refused = (d) => !(d.autoLevel <= PUBLISH_MAX);
// Why this one can't be approved, whoever asks (null: it can). Only album photos are kept for staff to see.
// From level 75 up it's too sexual to approve if someone in it may be under 18 (W-27); at 25 and 50 (swimwear, bare skin)
// staff decide. Level 100 counts from either look. One from 75 up needs an answer about ages from the first look: if they were
// never read (the check failed, or it's from before they were asked), it may show a minor, whatever a later look says.
// staffSaid: staff already refused this file because someone in it may be under 18 (nsfwService.staffSawMinor)
const cannotApprove = (d, job, staffSaid) => {
  if (staffSaid || d.minor || (refused(d) && d.secondLook?.minor)) return 'may-be-minor';
  if (!job?.files) return 'no-picture';
  if ([d.autoLevel, d.secondLook?.level].includes(100)) return 'level-100-locked';
  return refused(d) && d.minor !== false ? 'may-be-minor' : null;
};
const shownKey = (job) => job.files.previewKey || job.files.thumbnailKey;
// This person (their own 4-hour pass) and this exact file: noted when it was sent to them, and again when they pressed Reveal.
// Both are needed to approve a refused one
const seenBy = (req, job) => `${req.admin.passId} ${job.hash} ${shownKey(job)}`;

// ---- Automatic decisions people asked a human to review ----
// GET /api/admin/moderation[?status=review-requested]
export async function decisions(req, res) {
  const status = ['final', 'review-requested', 'allowed', 'upheld'].includes(req.query.status) ? req.query.status : 'review-requested';
  const rows = await ModerationDecision.find({ status }).sort({ at: -1 }).limit(200).lean();
  // For the review page (review.html): which album and file each one is, and whether a private preview exists
  // (uploads waiting for a decision; refused covers and avatars were never stored)
  const ids = rows.map((d) => d._id);
  const [jobs, albums, minors] = await Promise.all([
    UploadCheck.find({ _id: { $in: ids } }, 'originalName state kept +files').lean(),
    Album.find({ _id: { $in: rows.map((d) => d.album).filter(Boolean) } }, 'name').lean(),
    staffSawMinor(...rows.map((d) => d.hash)),
  ]);
  const jobOf = new Map(jobs.map((j) => [String(j._id), j]));
  const albumName = new Map(albums.map((a) => [String(a._id), a.name]));
  res.json({ decisions: rows.map((d) => {
    const job = jobOf.get(String(d._id));
    return { id: String(d._id), user: String(d.user), kind: d.kind, model: d.model, threshold: d.threshold, scores: d.scores, autoLevel: d.autoLevel ?? null, reason: d.reason, status: d.status, severity: d.severity ?? null, reasons: d.reasons || [], at: d.at,
      dueDay: d.dueDay || null, album: d.album ? String(d.album) : null, albumName: (d.album && albumName.get(String(d.album))) || job?.kept?.albumName || null, fileName: job?.originalName ? fixFileName(job.originalName) : null,
      preview: !!job && ['review', 'rejected'].includes(job.state), cannotApprove: cannotApprove(d, job, minors.has(d.hash)), viewFirst: refused(d),
      // the album or the uploader's account was deleted while it waited: it can't be published any more
      gone: !!job?.kept };
  }) });
}
// POST /api/admin/moderation/:id  { allow: true|false, severity: 0|25|50|75|85|95|100, reasons?: ['clothed', ...] }
// Allowed: that exact file passes the check next time, in albums only. Refused with an error: a picture nobody can see (409 no-picture), a
// possible minor (403 may-be-minor), and a refused photo this person hasn't loaded (409 view-first) or revealed (409 reveal-first). The severity (Momento's content level) is always required.
// Keeping a photo private also needs at least one reason (utils/reviewReasons.js: what is shown, what is happening,
// the context); publishing needs none. Staff may keep any
// level private (a clothed photo of a sexual act, say), but level 100, or a possible minor, is never published.
// A refusal because someone may be under 18 is for good: it covers every copy of that file, and no later decision removes
// it. The decision is saved before the photo moves, so of two sent at once only one counts.
// The 7 levels (services/rekognitionService.js); 15 is still accepted from an older review page
const staffRefused = () => new HttpError(403, 'Staff already refused this photo because someone in it may be under 18, so it can’t be approved.', 'may-be-minor');
const SEVERITIES = [0, 15, 25, 50, 75, 85, 95, 100];
export async function decide(req, res) {
  if (typeof req.body?.allow !== 'boolean') throw new HttpError(400, 'Choose approve or uphold.');
  const severity = req.body?.severity;
  if (!SEVERITIES.includes(severity)) throw new HttpError(400, 'Choose a level: 0, 25, 50, 75, 85, 95 or 100.');
  const allow = req.body?.allow === true;
  const reasons = req.body?.reasons ?? [];
  if (!Array.isArray(reasons) || reasons.length > REASON_KEYS.length || !reasons.every((r) => REASON_KEYS.includes(r))) {
    throw new HttpError(400, 'Those reasons aren’t on the list.');
  }
  if (!allow && !reasons.length) throw new HttpError(400, 'Tick at least one reason for keeping it private.');
  if (allow && severity === 100) throw new HttpError(400, 'Level 100 can’t be published.');
  if (allow && reasons.some((r) => MUST_STAY_PRIVATE.includes(r))) throw new HttpError(400, 'A photo that may show someone under 18 can’t be published.');
  const why = [...new Set(reasons)];
  const job = await UploadCheck.findById(id(req.params.id)).select('+files');
  const asked = await ModerationDecision.findById(id(req.params.id)).select('+seen +revealed').lean();
  if (!asked) throw new HttpError(404, 'Not found.');
  if (allow) {
    if ((await staffSawMinor(asked.hash)).size) throw staffRefused();
    const stop = cannotApprove(asked, job);
    if (stop === 'may-be-minor') throw new HttpError(403, 'A photo that may show someone under 18 can’t be published.', stop);
    if (stop === 'no-picture') throw new HttpError(409, 'This picture isn’t kept, so nobody can see it and it can’t be approved.', stop);
    // Rekognition was sure it's level 100 (nudity or explicit): it can't be published, whatever the rating
    if (stop) throw new HttpError(400, 'The automatic check found level 100 content, so this photo can’t be published.', stop);
    if (refused(asked) && !asked.seen?.includes(seenBy(req, job))) throw new HttpError(409, 'Look at this photo before you approve it.', 'view-first');
    if (refused(asked) && !asked.revealed?.includes(seenBy(req, job))) throw new HttpError(409, 'Press Reveal and look at this photo before you approve it.', 'reveal-first');
  }
  const late = () => new HttpError(409, 'This upload is no longer awaiting a decision.');
  if (job && !['review', 'rejected'].includes(job.state)) throw late();
  // Approving: unless someone just refused it as under 18. Refusing: unless someone just approved it (it's on its way to
  // the album), and an under-18 reason from before stays on it. Either way: only if what the automatic check says about it is still what was
  // read above (a closer look may have ended in between)
  const same = { hash: asked.hash, autoLevel: asked.autoLevel ?? null, minor: asked.minor ?? null, 'secondLook.at': asked.secondLook?.at ?? null };
  const d = await ModerationDecision.findOneAndUpdate({ _id: id(req.params.id), ...same, ...(allow ? { reasons: { $nin: MUST_STAY_PRIVATE } } : job && { status: { $ne: 'allowed' } }) }, [{ $set: {
    status: allow ? 'allowed' : 'upheld', reviewedBy: req.user._id, reviewedAt: new Date(), severity,
    reasons: { $concatArrays: [why, { $filter: { input: { $ifNull: ['$reasons', []] }, cond: { $in: ['$$this', MUST_STAY_PRIVATE.filter((r) => !why.includes(r))] } } }] },
    // Dev Mode: the person (their access code's label) and session, since everyone shares the admin account
    ...(req.dev && { reviewer: { $literal: req.dev.reviewerLabel }, reviewerSession: { $literal: req.dev.sessionId } }) } }], { returnDocument: 'after', updatePipeline: true });
  if (!d) {
    const now = await ModerationDecision.findById(id(req.params.id), 'reasons status').lean();
    if (!now) throw new HttpError(404, 'Not found.');
    if (allow && now.reasons?.some((r) => MUST_STAY_PRIVATE.includes(r))) throw staffRefused();
    if (now.status === 'allowed') throw late();
    throw new HttpError(409, 'The automatic check looked at this photo again just now. Load the page again, then decide.', 'checked-again');
  }
  if (job) {
    const moved = await UploadCheck.updateOne({ _id: job._id, state: { $in: ['review', 'rejected'] } },
      { $set: { state: allow && !job.kept ? 'publish' : 'rejected', due: new Date(), attempts: 0 } });
    // (removed meanwhile, or the other of two decisions sent at once counted: an approval that moved nothing isn't one)
    if (!moved.matchedCount) {
      if (allow) await ModerationDecision.updateOne({ _id: d._id, status: 'allowed', reviewedAt: d.reviewedAt }, { $set: { status: 'upheld' } });
      throw late();
    }
  }
  await audit('moderation.reviewed', { req, target: d._id, meta: { allow, severity, reasons: why } });
  // The person who asked hears the answer: in their inbox and by email (only for album photos they sent for review)
  // (kept only for this decision, because its album or account is gone: nothing to publish and nobody to tell)
  if (job?.kept) await (await import('../services/uploadChecks.js')).discardChecks({ _id: job._id });
  else if (job && d.requestedAt) tellUploader(d, allow).catch((err) => console.error(`Review ${d.id} decided, but telling the uploader failed: ${err.message}`));
  res.json({ id: d.id, status: d.status, severity: d.severity ?? null, reasons: d.reasons || [] });
}

async function tellUploader(d, allow) {
  const [{ notify }, { sendEmail }, { reviewResultHtml }, { config }] = await Promise.all([
    import('../services/notifyService.js'), import('../services/emailService.js'), import('../services/emailTemplates.js'), import('../config/env.js')]);
  await notify({ user: d.user, type: allow ? 'review-approved' : 'review-declined', album: d.album, ...(allow && { photo: d._id }) });
  const [user, album] = await Promise.all([User.findById(d.user, 'name email emailVerified deletingAt'), d.album ? Album.findById(d.album, 'name') : null]);
  if (!user?.email || user.deletingAt) return;
  await sendEmail({
    to: user.email,
    subject: allow ? 'Your photo was approved' : 'Your photo was declined',
    html: reviewResultHtml(user, album?.name, allow, `${config.frontendUrl}/albums${d.album ? `?album=${d.album}` : ''}`),
  });
}

// ---- GET /api/admin/moderation-status  How the automatic check decides, and how many reviews are waiting ----
// AWS Rekognition (services/rekognitionService.js): each label's level and its fixed threshold
export async function moderationStatus(req, res) {
  const rk = await import('../services/rekognitionService.js');
  const [waiting, reviewed, rated] = await Promise.all([
    ModerationDecision.countDocuments({ kind: 'photo', status: 'review-requested' }),
    ModerationDecision.countDocuments({ kind: 'photo', status: { $in: ['allowed', 'upheld'] }, reviewedBy: { $exists: true } }),
    ModerationDecision.countDocuments({ kind: 'photo', status: { $in: ['allowed', 'upheld'] }, severity: { $in: SEVERITIES } }),
  ]);
  res.json({ enabled: true, engine: 'rekognition', levels: rk.LEVELS, publishMax: rk.PUBLISH_MAX,
    minorsCheck: { from: rk.MINORS_CHECK_FROM, ageBelow: rk.MINOR_AGE_BELOW },
    rekognition: { labels: rk.thresholds() }, waiting, reviewed, rated });
}

// GET /api/admin/moderation/:id  One request: still waiting, or who reviewed it, when, and what they decided
// (the review page shows this when a staff email's link points to a photo a teammate already reviewed)
export async function decisionStatus(req, res) {
  const d = await ModerationDecision.findById(id(req.params.id)).lean();
  if (!d) throw new HttpError(404, 'Not found.');
  const [reviewer, job, album] = await Promise.all([
    d.reviewedBy ? User.findById(d.reviewedBy, 'name email').lean() : null,
    UploadCheck.findById(d._id, 'originalName kept').lean(),
    d.album ? Album.findById(d.album, 'name').lean() : null,
  ]);
  res.json({
    id: String(d._id), status: d.status, waiting: d.status === 'review-requested',
    decision: d.status === 'allowed' ? 'approved' : d.status === 'upheld' ? 'declined' : null,
    // On the shared admin account the person is the reviewer label (Dev Mode), not the account
    reviewedBy: d.reviewer ? (d.reviewer === req.dev?.reviewerLabel ? 'you' : d.reviewer)
      : reviewer ? (String(reviewer._id) === String(req.user._id) ? 'you' : reviewer.name || reviewer.email) : null,
    reviewedAt: d.reviewedAt || null, severity: d.severity ?? null, reasons: d.reasons || [],
    fileName: job?.originalName ? fixFileName(job.originalName) : null, albumName: album?.name || job?.kept?.albumName || null,
    gone: !!job?.kept,
  });
}

// Every time staff look at a private review image is written to the audit log (audit M1): who, which photo, when.
// The review page loads an image more than once, so one row per staff member and image every 10 minutes.
const previewSeen = new Map();
async function logPreview(req, kind, target, meta) {
  const key = `${req.user?._id}:${kind}:${target}`, now = Date.now();
  if (previewSeen.get(key) > now - 600000) return;
  previewSeen.set(key, now);
  if (previewSeen.size > 5000) for (const [k, at] of previewSeen) if (at <= now - 600000) previewSeen.delete(k);
  await audit('staff.preview', { req, target, meta: { kind, ...meta } }).catch(() => {});
}

export async function moderationPreview(req, res) {
  const job = await UploadCheck.findOne({ _id: id(req.params.id), state: { $in: ['review', 'rejected'] } }).select('+files');
  if (!job?.files) throw new HttpError(404, 'Review image unavailable.');
  // May be under 18, or level 100 (W-28): nobody needs to see it to keep it private or hold it for police
  const never = cannotApprove(await ModerationDecision.findById(job._id).lean() || {}, job, (await staffSawMinor(job.hash)).size > 0);
  if (never === 'may-be-minor') throw new HttpError(403, 'This photo may show someone under 18, so it isn’t shown.', never);
  if (never === 'level-100-locked') throw new HttpError(403, 'The automatic check found level 100 in this photo, so it isn’t shown.', never);
  await logPreview(req, 'upload-check', job._id, { album: String(job.album) });
  const big = !!job.files.previewKey;
  const stream = await openPhoto(shownKey(job));
  res.set('Cache-Control', 'private, no-store').type(big ? (job.files.previewMimeType || 'image/jpeg') : 'webp');
  // All of it was sent to this person: they may now approve it
  if (await sendStream(stream, res) && req.method === 'GET') await ModerationDecision.updateOne({ _id: job._id }, { $addToSet: { seen: seenBy(req, job) } }).catch((err) => console.error(`Viewing not noted: ${err.message}`));
}
// POST /api/admin/moderation/:id/reveal  The reviewer pressed Reveal on the photo they loaded (review.html shows it blurred until
// then). Noted for this person's pass and this exact file, and in the audit log: a refused photo can't be approved without it
export async function reveal(req, res) {
  const job = await UploadCheck.findOne({ _id: id(req.params.id), state: { $in: ['review', 'rejected'] } }).select('+files');
  const d = job?.files && await ModerationDecision.findById(job._id).select('+seen').lean();
  if (!d) throw new HttpError(404, 'Review image unavailable.');
  const never = cannotApprove(d, job, (await staffSawMinor(job.hash)).size > 0);
  if (never) throw new HttpError(403, 'This photo isn’t shown.', never);
  if (!d.seen?.includes(seenBy(req, job))) throw new HttpError(409, 'Look at this photo before you approve it.', 'view-first');
  const noted = await ModerationDecision.updateOne({ _id: d._id }, { $addToSet: { revealed: seenBy(req, job) } });
  if (noted.modifiedCount) await audit('moderation.revealed', { req, target: d._id, meta: { hash: job.hash } });
  res.json({ ok: true });
}

export async function reportPreview(req, res) {
  const report = await Report.findById(id(req.params.id));
  const photo = report && await photoForStaff(report.photo);
  if (!photo?.thumbnailKey) throw new HttpError(404, 'Review image unavailable.');
  await logPreview(req, 'report', photo._id, { reportId: String(report._id) });
  const stream = await openPhoto(photo.thumbnailKey);
  res.set('Cache-Control', 'private, no-store').type('webp');
  await sendStream(stream, res);
}

// ---- Emergency switches ----
// GET /api/admin/switches · PATCH { signupsPaused?, uploadsPaused?, joinsPaused? }
const view = (s) => ({ signupsPaused: !!s?.signupsPaused, uploadsPaused: !!s?.uploadsPaused, joinsPaused: !!s?.joinsPaused, sessionsValidAfter: s?.sessionsValidAfter || null });
export async function getSwitches(req, res) {
  res.json(view(await SecuritySetting.findById('switches').lean()));
}
export async function setSwitches(req, res) {
  const $set = { updatedBy: req.user._id };
  for (const k of ['signupsPaused', 'uploadsPaused', 'joinsPaused']) if (typeof req.body?.[k] === 'boolean') $set[k] = req.body[k];
  const s = await SecuritySetting.findOneAndUpdate({ _id: 'switches' }, { $set }, { upsert: true, returnDocument: 'after' }).lean();
  forgetSwitches();
  await audit('staff.switches', { req, meta: view(s) });
  res.json(view(s));
}
// POST /api/admin/sessions/revoke-all  Signs everyone out, everywhere (you too: log in again after)
export async function revokeAll(req, res) {
  const now = new Date();
  await audit('staff.sessions-revoked', { req, meta: { at: now } });
  await SecuritySetting.updateOne({ _id: 'switches' }, { $set: { sessionsValidAfter: now, updatedBy: req.user._id } }, { upsert: true });
  const r = await User.updateMany({ 'sessions.0': { $exists: true } }, { $set: { sessions: [] } });
  forgetSwitches();
  res.json({ signedOut: r.modifiedCount, at: now });
}

// DELETE /api/admin/comments/:id: the admin team removes any photo comment (logged against the person)
export async function removeComment(req, res) {
  const { PhotoComment } = await import('../models/PhotoComment.js');
  const c = await PhotoComment.findById(id(req.params.id));
  if (!c) throw new HttpError(404, 'Comment not found.', 'COMMENT_NOT_FOUND');
  if ((await PhotoComment.deleteOne({ _id: c._id })).deletedCount) {
    await Photo.updateOne({ _id: c.photo, commentCount: { $gt: 0 } }, { $inc: { commentCount: -1 } });
  }
  await audit('comment.removed', { req, target: c._id, meta: { photo: String(c.photo), author: String(c.author) } });
  res.json({ ok: true });
}

// Finding a cover or profile picture to remove (review.html, "Pictures").
// POST /api/admin/pictures  { find }: an album's code or link, or someone's email
//   → { album?: { id, name, cover }, user?: { id, name, hasPicture }, albums?: [...the ones they host], people?: [...others in the album with a picture] }
const PEOPLE_SHOWN = 100;
export async function findPictures(req, res) {
  const find = String(req.body?.find ?? '').trim().slice(0, 500);
  const [{ hostCover }, { normaliseCode }, { Membership }] = await Promise.all([
    import('../services/coverService.js'), import('../utils/albumCodes.js'), import('../models/Membership.js')]);
  const pictured = (u) => u && { id: u.id, name: (u.name || '').trim() || 'Guest', hasPicture: !!u.avatarKey };
  const covered = (a) => ({ id: a.id, name: a.name, cover: hostCover(a)?.thumbUrl || null });
  let out = null;
  if (/^[^\s@/]+@[^\s@/]+$/.test(find)) {
    const user = await User.findOne({ email: find.toLowerCase() }, 'name avatarKey');
    if (user) out = { user: pictured(user), albums: (await Album.find({ host: user._id }, 'name cover').sort({ _id: -1 }).limit(PEOPLE_SHOWN)).map(covered) };
  } else {
    const byId = /(?:^|[=/])([0-9a-f]{24})(?:$|[&/?#])/i.exec(find)?.[1];
    const code = normaliseCode(/[/]s[/]([^/?#]+)/.exec(find)?.[1] || /[?&#]join=([^&#]+)/.exec(find)?.[1] || find);
    const album = byId ? await Album.findById(byId) : code.length === 7 ? await Album.findOne({ code }) : null;
    if (album) {
      const { groupPeopleOf } = await import('../services/groupAccess.js');
      const inside = [...await Membership.find({ album: album._id }, 'user').lean(), ...await groupPeopleOf(album)].map((m) => m.user);
      const [host, people] = await Promise.all([User.findById(album.host, 'name avatarKey'),
        User.find({ _id: { $in: inside, $ne: album.host }, avatarKey: { $type: 'string' } }, 'name avatarKey').limit(PEOPLE_SHOWN)]);
      out = { album: covered(album), user: pictured(host), people: people.map(pictured) };
    }
  }
  if (!out) throw new HttpError(404, 'Nothing found. Check the album code or email.', 'nothing-found');
  await audit('staff.pictures-found', { req, target: out.album?.id || out.user?.id, meta: { by: out.album ? 'album' : 'email' } });
  res.set('Cache-Control', 'private, no-store').json(out);
}
// GET /api/admin/users/:id/avatar  Their profile picture, for the staff page
export async function userAvatar(req, res) {
  const user = await User.findById(id(req.params.id), 'avatarKey');
  if (!user?.avatarKey) throw new HttpError(404, 'That account has no profile photo.');
  await logPreview(req, 'avatar', user._id);
  const stream = await openPhoto(user.avatarKey);
  res.set('Cache-Control', 'private, no-store').type('webp');
  await sendStream(stream, res);
}

// Covers and profile pictures: the admin team removes one for good (DELETE /api/admin/albums/:id/cover, /users/:id/avatar)
export async function removeAlbumCover(req, res) {
  const album = await Album.findById(id(req.params.id)).setOptions({ withDeleted: true });
  if (!album?.cover?.key) throw new HttpError(404, 'That album has no cover.');
  const { removeCover } = await import('../services/coverService.js');
  await removeCover(album);
  await audit('cover.removed', { req, target: album._id, meta: { host: String(album.host) } });
  res.json({ ok: true });
}
export async function removeUserAvatar(req, res) {
  const user = await User.findById(id(req.params.id));
  if (!user?.avatarKey) throw new HttpError(404, 'That account has no profile photo.');
  const { removeAvatar } = await import('../services/avatarService.js');
  await removeAvatar(user);
  await audit('avatar.removed', { req, target: user._id });
  res.json({ ok: true });
}

// ---- Legal hold: suspected child sexual abuse material, or a police request (docs/legal/csam-procedure.md) ----
// POST /api/admin/moderation/:id/legal-hold   an upload in the review queue (or declined)
// POST /api/admin/photos/:id/legal-hold       a published or reported photo
// Body: { reason: 'csam' | 'police-request' | 'other', note }
// The original file is copied to legal-hold/<hold id>/ (kept until the owner releases it), then the upload or photo is
// removed everywhere, its fingerprint banned, its reports closed and the uploader quietly suspended ("account under
// review": nobody tells them why, so they are not tipped off). The team gets a security alert. Nobody can preview the
// held copy through Momento: it is only ever handed to the police.
const HOLD_REASONS = ['csam', 'police-request', 'other'];
async function holdFile(req, { kind, source, fileKey, mimeType, size, hash, albumId, uploaderId, uploadedAt, fileName, was = {} }) {
  const reason = HOLD_REASONS.includes(req.body?.reason) ? req.body.reason : null;
  if (!reason) throw new HttpError(400, 'Say why: csam, police-request or other.', 'hold-reason');
  const note = String(req.body?.note ?? '').trim().slice(0, 2000);
  const { LegalHold } = await import('../models/LegalHold.js');
  const { saveStream } = await import('../services/storageService.js');
  const [album, uploader] = await Promise.all([
    albumId ? Album.findById(albumId, 'name code').lean() : null,
    uploaderId ? User.findById(uploaderId, 'name email').lean() : null,
  ]);
  const hold = new LegalHold({ kind, reason, note, source, album: albumId, albumName: album?.name || was.albumName, albumCode: album?.code || was.albumCode,
    uploader: uploaderId, uploaderName: uploader?.name || was.uploaderName, uploaderEmail: uploader?.email || was.uploaderEmail, uploadedAt, fileName, mimeType, size, hash,
    by: req.user._id, fileKey: 'pending' });
  // The evidence copy first: if it can't be made, nothing is removed
  const ext = (/\.[a-z0-9]{2,5}$/i.exec(fileKey) || [''])[0];
  hold.fileKey = `legal-hold/${hold._id}/original${ext}`;
  await saveStream(hold.fileKey, await openPhoto(fileKey), mimeType || 'application/octet-stream');
  await hold.save();
  if (hash) await Takedown.create({ hash, photo: source, album: albumId, uploader: uploaderId, reason: 'abuse', notice: `Legal hold ${hold._id}`, by: req.user._id });
  if (uploaderId) await User.updateOne({ _id: uploaderId, suspendedAt: null }, { $set: { suspendedAt: new Date(), suspendedReason: UNDER_REVIEW } });
  await audit('legal.hold', { req, target: hold._id, meta: { kind, reason, source: String(source), album: albumId ? String(albumId) : null } });
  return hold;
}

export async function legalHoldUpload(req, res) {
  const job = await UploadCheck.findById(id(req.params.id)).select('+files');
  if (!job?.files?.storageKey) throw new HttpError(404, 'That upload is no longer here.');
  const hold = await holdFile(req, { kind: 'upload', source: job._id, fileKey: job.files.storageKey, mimeType: job.files.mimeType,
    size: job.files.size, hash: job.hash, albumId: job.album, uploaderId: job.user, uploadedAt: job.createdAt, fileName: fixFileName(job.originalName || ''),
    was: job.kept || {} });
  // Out of the queue and storage (the held copy stays); its decision record closes as declined
  const { discardChecks } = await import('../services/uploadChecks.js');
  await discardChecks({ _id: job._id });
  if (job.hash) await (await import('../services/contestService.js')).removeContestEntries({ hash: job.hash });
  await ModerationDecision.updateOne({ _id: job._id }, { $set: { status: 'upheld', reviewedBy: req.user._id, reviewedAt: new Date() } }).catch(() => {});
  res.status(201).json({ hold: String(hold._id) });
}

// POST /api/admin/contest-entries/:id/legal-hold   the same for a photo entered in a competition
export async function legalHoldEntry(req, res) {
  const { ContestEntry } = await import('../models/Game.js');
  const { removeContestEntries } = await import('../services/contestService.js');
  const entry = await ContestEntry.findById(id(req.params.id)).lean();
  if (!entry) throw new HttpError(404, 'Photo not found.');
  const hold = await holdFile(req, { kind: 'contest-entry', source: entry._id, fileKey: entry.key, mimeType: entry.mime, hash: entry.hash,
    albumId: entry.album, uploaderId: entry.user, uploadedAt: entry.createdAt });
  const removed = await removeContestEntries({ _id: entry._id }) + await removeCopies(entry.hash);
  res.status(201).json({ hold: String(hold._id), removed });
}

export async function legalHoldPhoto(req, res) {
  const photo = await photoForStaff(id(req.params.id));
  if (!photo) throw new HttpError(404, 'Photo not found.');
  const hold = await holdFile(req, { kind: 'photo', source: photo._id, fileKey: photo.storageKey, mimeType: photo.mimeType,
    size: photo.size, hash: photo.hash, albumId: photo.album, uploaderId: photo.uploader, uploadedAt: photo.createdAt, fileName: fixFileName(photo.originalName || ''),
    was: photo });   // (a held photo remembers the album and account, which may be gone)
  // Every copy of the same file goes, like a takedown (the held copy stays)
  const copies = photo.hash ? await Photo.find({ hash: photo.hash }, 'storageKey') : await Photo.find({ _id: photo._id }, 'storageKey');
  await deletePhotos(copies.map((p) => p.storageKey));
  await Photo.deleteMany({ _id: { $in: copies.map((p) => p._id) } });
  const kept = await dropHeld({ $or: [{ _id: photo._id }, ...(photo.hash ? [{ hash: photo.hash }] : [])] });
  await Report.updateMany({ photo: { $in: [photo._id, ...copies.map((p) => p._id)] }, status: 'open' }, { status: 'removed', decidedBy: req.user._id, decidedAt: new Date() });
  const entries = photo.hash ? await (await import('../services/contestService.js')).removeContestEntries({ hash: photo.hash }) : 0;
  res.status(201).json({ hold: String(hold._id), removed: copies.length + kept + entries });
}

// GET /api/admin/legal-holds   every hold (details only: no files, no previews)
export async function legalHolds(req, res) {
  const { LegalHold } = await import('../models/LegalHold.js');
  const rows = await LegalHold.find({}).sort({ at: -1 }).limit(200).lean();
  res.json({ holds: rows.map((h) => ({ id: String(h._id), kind: h.kind, reason: h.reason, note: h.note, at: h.at, albumName: h.albumName,
    albumCode: h.albumCode, uploaderName: h.uploaderName, uploaderEmail: h.uploaderEmail, uploadedAt: h.uploadedAt, fileName: h.fileName,
    reported: h.report?.at ? { agency: h.report.agency, reference: h.report.reference, at: h.report.at } : null, releasedAt: h.releasedAt || null })) });
}

// POST /api/admin/legal-holds/:id/reported  { agency, reference }   records the report made to the authorities
export async function legalHoldReported(req, res) {
  const { LegalHold } = await import('../models/LegalHold.js');
  const agency = String(req.body?.agency ?? '').trim().slice(0, 120);
  const reference = String(req.body?.reference ?? '').trim().slice(0, 120);
  if (!agency) throw new HttpError(400, 'Which agency was it reported to?', 'hold-agency');
  const r = await LegalHold.updateOne({ _id: id(req.params.id), releasedAt: null }, { $set: { report: { agency, reference, at: new Date(), by: req.user._id } } });
  if (!r.matchedCount) throw new HttpError(404, 'Not found.');
  await audit('legal.reported', { req, target: req.params.id, meta: { agency, reference } });
  res.json({ ok: true });
}

// POST /api/admin/legal-holds/:id/release  { note }   owner only, once the police no longer need it: the held file is deleted
export async function legalHoldRelease(req, res) {
  const { LegalHold } = await import('../models/LegalHold.js');
  const note = String(req.body?.note ?? '').trim().slice(0, 2000);
  if (!note) throw new HttpError(400, 'Say why it can be released (for example, the police reference and their reply).', 'hold-note');
  const hold = await LegalHold.findOne({ _id: id(req.params.id), releasedAt: null });
  if (!hold) throw new HttpError(404, 'Not found.');
  const { removeFile } = await import('../services/storageService.js');
  await removeFile(hold.fileKey);
  hold.releasedAt = new Date(); hold.releasedBy = req.user._id; hold.releaseNote = note;
  await hold.save();
  await audit('legal.released', { req, target: hold._id, meta: { note } });
  res.json({ ok: true });
}

// GET /api/admin/beta-numbers?days=7  The beta's numbers for the staff page: totals only (services/betaMetrics.js)
export async function betaNumbersView(req, res) {
  const days = Math.min(Math.max(Number(req.query.days) || 7, 1), 90);
  const { betaNumbers } = await import('../services/betaMetrics.js');
  res.set('Cache-Control', 'private, no-store').json(await betaNumbers({ days }));
}
