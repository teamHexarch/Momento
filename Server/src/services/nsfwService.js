import { HttpError } from '../utils/httpError.js';
import { sha256 } from './contentSafety.js';
import * as rekognition from './rekognitionService.js';
import { MUST_STAY_PRIVATE } from '../utils/reviewReasons.js';

// The nudity check, for everything people upload: AWS Rekognition on AWS's computers (services/rekognitionService.js,
// the 7 levels). Nothing heavy runs on this server. Album photos go through the private check queue
// (services/uploadChecks.js, using scan); cover pictures and profile pictures are checked here (assertAllowed) and
// refused at level 75 or more (suggestive, near-nude, nude or explicit): they aren't kept, so staff couldn't look at them
// as they do for album photos. From level 25 they're refused if someone in it may be under 18. Photo competition entries (services/contestService.js) are checked here too.
// NSFW_CHECK=off turns the check off. Tests pass a stand-in for Rekognition (rekognition.useDetector).

const enabled = process.env.NSFW_CHECK !== 'off';
const testing = process.env.NODE_ENV === 'test';
// Covers, profile pictures and competition entries: refused at this level or more
export const REFUSE_LEVEL = 75;
export const MODEL_NAME = rekognition.MODEL_NAME;
export const threshold = () => REFUSE_LEVEL;

// The check is switched off (NSFW_CHECK=off), or this is a test with no stand-in: every picture passes
export const checkIsOff = () => !enabled || (testing && !rekognition.hasDetector());

// The scores for one photo, or null when the check is switched off. When the check can't answer, this throws: a photo
// nobody could check is never let through (security audit H1)
export async function scan(buffer) {
  if (checkIsOff()) return null;
  try {
    return await rekognition.detect(buffer);
  } catch (err) { throw unavailable(err); }
}
function unavailable(err) {
  console.error(`Photo check unavailable: ${err.message}`);
  return new HttpError(503, 'We couldn’t check this photo just now. Try again in a few minutes.', 'check-unavailable');
}
// Whether someone in a photo may be under 18, asked from the same level as for album photos (uploadChecks.minorsCheck).
// Throws when the check can't answer, like scan
async function mayBeMinor(buffer, level) {
  if (checkIsOff() || level < rekognition.MINORS_CHECK_FROM) return false;
  try { return (await rekognition.checkAges(buffer)).minor; } catch (err) { throw unavailable(err); }
}

const isRefused = (scores) => scores?.engine === 'rekognition' && scores.level >= REFUSE_LEVEL;

// ---- Automatic decisions are recorded (models/ModerationDecision.js) ----
// Which model and level refused what, with its scores. An album photo staff looked at and allowed passes next time, in
// albums only (uploadChecks.js): it's still refused as a cover, profile picture or competition entry, as the Terms say.
export async function isAllowedFile(hash) {
  const { ModerationDecision } = await import('../models/ModerationDecision.js');
  return Boolean(await ModerationDecision.exists({ hash, kind: 'photo', status: 'allowed' }));
}
// Which of these files staff refused because someone in it may be under 18. That holds for the file, whoever uploads it and
// wherever: nobody can approve it any more, and it's never published
export async function staffSawMinor(...hashes) {
  const { ModerationDecision } = await import('../models/ModerationDecision.js');
  return new Set(await ModerationDecision.distinct('hash', { hash: { $in: hashes }, reasons: { $in: MUST_STAY_PRIVATE } }));
}
/**
 * Checks one upload: { blocked: false, level } or { blocked: true, level, minor } (the refusal is recorded).
 * ctx: { user, album?, kind: 'photo' | 'cover' | 'avatar' | 'contest', hash? }
 * ctx.hash: the uploaded file's fingerprint, when `buffer` is a smaller copy of it
 */
export async function judge(buffer, ctx) {
  const scores = await scan(buffer);
  const level = scores?.level ?? 0;
  const hash = ctx.hash || sha256(buffer);
  // A file staff refused because someone in it may be under 18 stays refused here too, whatever the check says this time
  const staffSaid = !isRefused(scores) && (await staffSawMinor(hash)).size > 0;
  const minor = staffSaid || (!isRefused(scores) && await mayBeMinor(buffer, level));
  if (!isRefused(scores) && !minor) return { blocked: false, level };
  const { ModerationDecision } = await import('../models/ModerationDecision.js');
  await ModerationDecision.create({ user: ctx.user, album: ctx.album, kind: ctx.kind, hash, model: MODEL_NAME, threshold: threshold(), scores,
    autoLevel: level, ...(minor ? { minor, reason: staffSaid ? 'Staff said someone in it may be under 18' : `Level ${level}: someone in it may be under 18` } : level === 75 && { reason: 'Level 75: suggestive' }) });
  return { blocked: true, level, minor };
}

// The photo's level. Throws a friendly 422 when it's suggestive, nude or explicit, or shows a lot of skin and someone in
// it may be under 18. No review of any of them: the picture isn't kept, so staff would have nothing to look at
export async function assertAllowed(buffer, what, ctx) {
  const r = await judge(buffer, ctx);
  if (r.minor) throw new HttpError(422, `${what} can’t be added: it shows a lot of skin, and someone in it may be under 18.`, 'may-be-minor');
  if (r.blocked && r.level === 75) throw new HttpError(422, `${what} can’t be added: it looks sexually suggestive, which isn’t allowed for covers, profile photos or competition entries.`, 'too-suggestive');
  if (r.blocked) {
    throw new HttpError(422, `${what} can’t be added: it looks like it contains nudity, which isn’t allowed on Momento.`, 'nsfw');
  }
  return r.level;
}
