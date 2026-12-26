import sharp from 'sharp';
import { config } from '../config/env.js';

// ---- AWS Rekognition (DetectModerationLabels): the nudity check, on AWS instead of this server's CPU ----
// Each photo's preview is sent to Rekognition, which answers with moderation labels and how sure it is of each (0-100).
// Those labels decide Momento's content level (the 7-level rubric):
//    0  General              everyday photos, non-sexual affection                   → published
//   25  Contextual exposure  swimwear, bare male chest, bare back, a kiss             → published
//   50  Mildly sexy          underwear or sexy clothing, no clear sexual intent       → published
//   75  Clearly suggestive   covered, but sexual intent; part of a breast showing     → published (since 2026-11-25)
//   85  Near-nude            covered only by hands/hair/objects; thong-bare buttocks  → private (uploader may ask for a review)
//   95  Nude, key areas hid  nude, but nipples and genitals hidden                    → private (uploader may ask for a review)
//  100  Nudity / explicit    visible nipples or genitals, any sexual activity, toys    → private for good (never published)
// A label counts only when Rekognition is at least that label's threshold sure. The thresholds are fixed (below);
// they don't move with staff decisions any more.
// Access: the same IAM user as S3 and SES (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY) needs
// rekognition:DetectModerationLabels. No model runs on this server.

export const LEVELS = [0, 25, 50, 75, 85, 95, 100];
export const PUBLISH_MAX = 75;
export const SCORE_VERSION = 'rekognition-1';
export const MODEL_NAME = 'AWS Rekognition DetectModerationLabels';

// Label → level and threshold (%). Rekognition's current labels (taxonomy 7) and the older names (taxonomy 6) it may
// still answer with. Matched without regard to case.
const L = (level, threshold) => ({ level, threshold });
export const LABELS = {
  // 100: explicit (fixed)
  'explicit': L(100, 60), 'explicit nudity': L(100, 60), 'explicit sexual activity': L(100, 60),
  'exposed female genitalia': L(100, 60), 'exposed male genitalia': L(100, 60),
  'exposed buttocks or anus': L(100, 60), 'exposed female nipple': L(100, 60), 'sex toys': L(100, 60),
  'nudity': L(100, 60), 'graphic male nudity': L(100, 60), 'graphic female nudity': L(100, 60),
  'sexual activity': L(100, 60), 'illustrated explicit nudity': L(100, 60), 'adult toys': L(100, 60),
  // 95: nude, key areas hidden
  'implied nudity': L(95, 70),
  // 85: near-nude
  'obstructed intimate parts': L(85, 70), 'obstructed female nipple': L(85, 70), 'obstructed male genitalia': L(85, 70),
  'partially exposed buttocks': L(85, 70), 'partial nudity': L(85, 70),
  // 75: clearly suggestive
  'partially exposed female breast': L(75, 70), 'sexual situations': L(75, 70),
  // 50: mildly sexy
  'revealing clothes': L(50, 60),
  // 25: contextual exposure
  'non-explicit nudity': L(25, 60), 'non-explicit nudity of intimate parts and kissing': L(25, 60),
  'swimwear or underwear': L(25, 60), 'female swimwear or underwear': L(25, 60), 'male swimwear or underwear': L(25, 60),
  'barechested male': L(25, 60), 'exposed male nipple': L(25, 60),
  'bare back': L(25, 60), 'kissing on the lips': L(25, 60), 'suggestive': L(25, 60),
};
const key = (name) => String(name || '').trim().toLowerCase();

// What happens to a photo at each level: 'publish' (0-75) | 'private' (85, 95) | 'locked' (100).
// ('staff', holding a photo for the review page, isn't used since 75 publishes.)
export function actionOf(level) {
  if (level <= PUBLISH_MAX) return 'publish';
  if (level === 75) return 'staff';
  if (level >= 100) return 'locked';
  return 'private';
}

// ---- Thresholds ----
export const thresholdOf = (name) => LABELS[key(name)]?.threshold ?? null;
export function thresholds() {
  return Object.fromEntries(Object.entries(LABELS).map(([k, r]) => [k, { level: r.level, threshold: r.threshold }]));
}

// ---- Swimwear in context ----
// On an ordinary beach or pool photo Rekognition sees the swimwear, and often also "partially exposed" breast or
// buttocks: that's what a bikini or swimsuit shows. So when swimwear (or underwear) is clearly seen, those labels count
// as level 25 (published), not 75/85. Labels for real nudity (implied nudity, obstructed or exposed intimate parts,
// anything explicit) and sexual situations still count in full.
const SWIMWEAR = new Set(['swimwear or underwear', 'female swimwear or underwear', 'male swimwear or underwear']);
const SWIMWEAR_SURE = 70;
const EXPECTED_WITH_SWIMWEAR = new Set(['partially exposed female breast', 'partially exposed buttocks', 'partial nudity', 'bare back', 'exposed male nipple', 'barechested male']);

// The level from Rekognition's labels: the highest level among labels at or over their threshold.
// drivers: the labels that set it (what staff decisions teach about). swimwear: the swimwear rule applied.
// Only an unsure 85 or 95 can go to staff: when the label that set the level is at least REVIEW_SURE_AT % sure
// (85 by default), the photo stays private with no review, like level 100. Below that (labels count from about 70%),
// the uploader can ask a person to look.
export const REVIEW_SURE_AT = Number(process.env.REVIEW_SURE_AT) || 85;
export function isSure(scores) {
  if (![85, 95].includes(Number(scores?.level))) return false;
  const drivers = new Set(scores.drivers || []);
  return (scores.labels || []).some((l) => drivers.has(key(l.name)) && Number(l.confidence) >= REVIEW_SURE_AT);
}

export function levelOf(labels) {
  const swimwear = (labels || []).some((l) => SWIMWEAR.has(key(l.name)) && Number(l.confidence) >= SWIMWEAR_SURE);
  let level = 0, drivers = [];
  for (const l of labels || []) {
    const rule = LABELS[key(l.name)];
    if (!rule || !(Number(l.confidence) >= thresholdOf(l.name))) continue;
    const ruleLevel = swimwear && EXPECTED_WITH_SWIMWEAR.has(key(l.name)) ? Math.min(rule.level, 25) : rule.level;
    if (ruleLevel > level) { level = ruleLevel; drivers = [key(l.name)]; }
    else if (ruleLevel === level && level > 0) drivers.push(key(l.name));
  }
  return { level, drivers, ...(swimwear && { swimwear: true }) };
}

// ---- Asking Rekognition ----
let client = null, detector = null;
// For tests: a stand-in for Rekognition (buffer → [{ name, parent, confidence }])
export function useDetector(fn) { detector = fn; }
export const hasDetector = () => Boolean(detector);

// At most 4 photos with Rekognition at once: a new AWS account's per-second limit is low, and bursts from a big
// upload were refused (throttled) and retried until the check gave up
const MAX_AT_ONCE = Number(process.env.REKOGNITION_AT_ONCE) || 4;
let running = 0; const waiting = [];
async function limited(fn) {
  if (running >= MAX_AT_ONCE) await new Promise((resolve) => waiting.push(resolve));
  running++;
  try { return await fn(); } finally { running--; waiting.shift()?.(); }
}

// Rekognition takes images up to 5 MB and from 80 to 10,000 pixels a side; anything else is made to fit first (an
// oversized cover used to be refused by Rekognition, so it was never checked: security audit H1)
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_EDGE = 4096, MIN_EDGE = 80;
// Rekognition reads only JPEG and PNG. Previews of screenshots, transparent PNGs, GIFs and WebP photos are WebP, which
// it refused ("InvalidImageFormatException"), so those photos were never checked and never appeared. Anything that
// isn't a JPEG or PNG is turned into a JPEG (transparency on white) first.
const isJpeg = (b) => b.length > 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF;
const isPng = (b) => b.length > 8 && b.readUInt32BE(0) === 0x89504E47;
async function fit(buffer) {
  const { width, height } = await sharp(buffer).metadata();
  const small = Math.min(width, height) < MIN_EDGE;
  if (buffer.length <= MAX_BYTES && (isJpeg(buffer) || isPng(buffer)) && Math.max(width, height) <= MAX_EDGE && !small) return buffer;
  const { data, info } = await sharp(buffer, { limitInputPixels: 100_000_000 }).rotate().resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' }).jpeg({ quality: 85 }).toBuffer({ resolveWithObject: true });
  if (Math.min(info.width, info.height) >= MIN_EDGE) return data;
  // Tiny, or very long and thin: enlarged to fill the smallest size allowed, with white beside it if the shape needs it
  return sharp(data).resize(Math.max(info.width, MIN_EDGE), Math.max(info.height, MIN_EDGE), { fit: 'contain', background: '#ffffff' }).jpeg({ quality: 85 }).toBuffer();
}

async function ask(buffer) {
  if (detector) return detector(buffer);
  if (!client) {
    const { RekognitionClient } = await import('@aws-sdk/client-rekognition');
    client = new RekognitionClient({ region: process.env.REKOGNITION_REGION || config.aws.region, maxAttempts: 1,
      requestHandler: { connectionTimeout: 5000, requestTimeout: 20000 } });
  }
  const { DetectModerationLabelsCommand } = await import('@aws-sdk/client-rekognition');
  const out = await client.send(new DetectModerationLabelsCommand({ Image: { Bytes: await fit(buffer) }, MinConfidence: 40 }));
  return (out.ModerationLabels || []).map((l) => ({ name: l.Name, parent: l.ParentName || '', confidence: l.Confidence }));
}

const RETRYABLE = new Set(['ThrottlingException', 'ProvisionedThroughputExceededException', 'InternalServerError', 'ServiceUnavailableException', 'TimeoutError']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Up to 6 tries, waiting about 0.5, 1, 2, 4, 8 s between them (throttling and AWS-side errors only; a little
// randomness so photos refused together don't all try again at the same moment)
export async function detect(buffer, tries = 6) {
  return limited(async () => {
    for (let i = 0; ; i++) {
      try {
        const labels = await ask(buffer);
        return { engine: 'rekognition', version: SCORE_VERSION, labels, ...levelOf(labels) };
      } catch (error) {
        const retry = RETRYABLE.has(error.name) || error.$retryable || error.code === 'ECONNRESET';
        if (!retry || i >= tries - 1) throw error;
        await sleep(500 * 2 ** i * (0.75 + Math.random() / 2));
      }
    }
  });
}

// ---- Describing a photo for competition shortlists (services/contestService.js) ----
// DetectLabels (what's in it) and DetectFaces (smiles, open eyes, sharpness). Needs rekognition:DetectLabels and
// rekognition:DetectFaces on the server's IAM user. { labels: [{ name, parents, confidence }], faces: [{ smile, eyesOpen,
// sharpness, brightness }] }. Tests pass a stand-in with useDescriber.
let describer = null;
export function useDescriber(fn) { describer = fn; }
export async function describe(buffer) {
  if (describer) return describer(buffer);
  if (!client) {
    const { RekognitionClient } = await import('@aws-sdk/client-rekognition');
    client = new RekognitionClient({ region: process.env.REKOGNITION_REGION || config.aws.region, maxAttempts: 1,
      requestHandler: { connectionTimeout: 5000, requestTimeout: 20000 } });
  }
  const { DetectLabelsCommand, DetectFacesCommand } = await import('@aws-sdk/client-rekognition');
  const Image = { Bytes: await fit(buffer) };
  const [l, f] = await Promise.all([
    client.send(new DetectLabelsCommand({ Image, MaxLabels: 30, MinConfidence: 60 })),
    client.send(new DetectFacesCommand({ Image, Attributes: ['ALL'] })),
  ]);
  return {
    labels: (l.Labels || []).map((x) => ({ name: x.Name, parents: (x.Parents || []).map((p) => p.Name), confidence: x.Confidence })),
    faces: (f.FaceDetails || []).map((x) => ({ smile: !!x.Smile?.Value && x.Smile.Confidence > 70, eyesOpen: !!x.EyesOpen?.Value,
      sharpness: x.Quality?.Sharpness ?? null, brightness: x.Quality?.Brightness ?? null })),
  };
}

// ---- Minors check (audit H3) ----
// A photo the level check would publish at level 25 or more (swimwear, bare skin, suggestive) is also asked about the
// ages of the faces in it (DetectFaces with AGE_RANGE). If anyone in it may be under 18 (the low end of Rekognition's
// age range for a face is under MINOR_AGE_BELOW, 18 by default), the photo goes to staff instead of being published.
// Album photos refused at level 85 or 95 are asked too, so that staff can't approve a possible minor (W-27).
// Level 0 photos (everyday) aren't asked. Needs rekognition:DetectFaces on the server's IAM user (contests use it too).
// Tests pass a stand-in with useAgeDetector (buffer → [{ low, high }]).
export const MINORS_CHECK_FROM = 25;
export const MINOR_AGE_BELOW = Number(process.env.MINOR_AGE_BELOW) || 18;
let ageDetector = null;
export function useAgeDetector(fn) { ageDetector = fn; }
async function askAges(buffer) {
  if (ageDetector) return ageDetector(buffer);
  if (detector) return [];   // a test with a stand-in for the level check and none for ages: no faces
  if (!client) {
    const { RekognitionClient } = await import('@aws-sdk/client-rekognition');
    client = new RekognitionClient({ region: process.env.REKOGNITION_REGION || config.aws.region, maxAttempts: 1,
      requestHandler: { connectionTimeout: 5000, requestTimeout: 20000 } });
  }
  const { DetectFacesCommand } = await import('@aws-sdk/client-rekognition');
  const out = await client.send(new DetectFacesCommand({ Image: { Bytes: await fit(buffer) }, Attributes: ['AGE_RANGE'] }));
  return out.FaceDetails?.map((f) => ({ low: f.AgeRange?.Low ?? null, high: f.AgeRange?.High ?? null }));
}
// { ages: [{ low, high }], minor: boolean }. Retried like detect (throttling and AWS-side errors only). An answer with no
// list of faces, or a face with no age, is an error too: never taken as "nobody under 18" (W-27).
export async function checkAges(buffer, tries = 6) {
  return limited(async () => {
    for (let i = 0; ; i++) {
      try {
        const ages = await askAges(buffer);
        if (!Array.isArray(ages) || !ages.every((a) => Number.isFinite(a?.low))) throw new Error('The age check gave an unexpected answer');
        return { ages, minor: ages.some((a) => a.low < MINOR_AGE_BELOW) };
      } catch (error) {
        const retry = RETRYABLE.has(error.name) || error.$retryable || error.code === 'ECONNRESET';
        if (!retry || i >= tries - 1) throw error;
        await sleep(500 * 2 ** i * (0.75 + Math.random() / 2));
      }
    }
  });
}
