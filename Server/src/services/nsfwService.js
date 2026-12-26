import { HttpError } from '../utils/httpError.js';
import { sha256 } from './contentSafety.js';
import * as rekognition from './rekognitionService.js';

// The nudity check, for everything people upload: AWS Rekognition on AWS's computers (services/rekognitionService.js,
// the 7 levels). Nothing heavy runs on this server. Album photos go through the private check queue
// (services/uploadChecks.js, using scan); cover pictures and profile pictures are checked here (assertAllowed) and
// refused at level 85 or more (near-nude, nude or explicit), or from level 25 if someone in it may be under 18, as album
// photos are. Photo competition entries (services/contestService.js) are checked here too.
// NSFW_CHECK=off turns the check off. Tests pass a stand-in for Rekognition (rekognition.useDetector).

const enabled = process.env.NSFW_CHECK !== 'off';
const testing = process.env.NODE_ENV === 'test';
// Covers and profile pictures: refused at this level or more
export const REFUSE_LEVEL = 85;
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

export const isExplicit = (scores) => scores?.engine === 'rekognition' && scores.level >= REFUSE_LEVEL;

// ---- Automatic decisions are recorded (models/ModerationDecision.js) ----
// Which model and level refused what, with its scores; the person can ask a human to review it,
// and a file staff allowed passes next time.
export async function isAllowedFile(hash) {
  const { ModerationDecision } = await import('../models/ModerationDecision.js');
  return Boolean(await ModerationDecision.exists({ hash, status: 'allowed' }));
}
/**
 * Checks one upload: { blocked: false, level } or { blocked: true, minor, decisionId } (the refusal is recorded).
 * ctx: { user, album?, kind: 'photo' | 'cover' | 'avatar' | 'contest', hash? }
 * ctx.hash: the uploaded file's fingerprint, when `buffer` is a smaller copy of it
 */
export async function judge(buffer, ctx) {
  const scores = await scan(buffer);
  const level = scores?.level ?? 0;
  const minor = !isExplicit(scores) && await mayBeMinor(buffer, level);
  if (!isExplicit(scores) && !minor) return { blocked: false, level };
  const hash = ctx.hash || sha256(buffer);
  if (await isAllowedFile(hash)) return { blocked: false, level };
  const { ModerationDecision } = await import('../models/ModerationDecision.js');
  const d = await ModerationDecision.create({ user: ctx.user, album: ctx.album, kind: ctx.kind, hash, model: MODEL_NAME, threshold: threshold(), scores,
    autoLevel: level, ...(minor && { minor, reason: `Level ${level}: someone in it may be under 18` }) });
  return { blocked: true, minor, decisionId: d.id };
}

// The photo's level. Throws a friendly 422 when it's explicit (with the decision's id, to ask for a review), or shows a
// lot of skin and someone in it may be under 18 (no review: the picture isn't kept, so staff would have nothing to look at)
export async function assertAllowed(buffer, what, ctx) {
  const r = await judge(buffer, ctx);
  if (r.minor) throw new HttpError(422, `${what} can’t be added: it shows a lot of skin, and someone in it may be under 18.`, 'may-be-minor');
  if (r.blocked) {
    throw new HttpError(422, `${what} can’t be added: it looks like it contains nudity, which isn’t allowed on Momento.`, 'nsfw', { decisionId: r.decisionId, review: `/api/auth/moderation/${r.decisionId}/review` });
  }
  return r.level;
}
