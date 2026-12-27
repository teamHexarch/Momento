import crypto from 'node:crypto';
import sharp from 'sharp';
import { config } from '../config/env.js';
import { saveFile, removeFile } from './storageService.js';
import { HttpError } from '../utils/httpError.js';
import { assertAllowed } from './nsfwService.js';
import { assertNotBanned, sha256 } from './contentSafety.js';
import { readableImage } from './imageService.js';

// Profile photos. An uploaded photo is decoded and re-encoded as a 256 x 256 WebP (so nothing but
// the picture is kept: no location or camera data), stored under avatars/<userId>/, and served
// by GET /api/users/:id/avatar to people who are logged in.
// People who signed up with Google start with their Google photo (avatarUrl) until they upload one.

// The fields a populate() needs for avatarOf()
export const AVATAR_FIELDS = 'name avatarKey avatarUrl';

// The picture to show for a user ('' when there is none: the site shows their initials)
export function avatarOf(user) {
  if (!user) return '';
  if (user.avatarKey) {
    // The key changes with every upload, so the version makes browsers fetch the new picture
    const v = user.avatarKey.slice(-12, -5);
    return `${config.publicUrl}/api/users/${user._id}/avatar?v=${v}`;
  }
  // A Google photo address is never handed to the site: the browser would load it from Google (the site's security policy
  // refuses other hosts, and it would tell Google who looked). Google photos are copied into Momento's own storage instead
  // (adoptGoogleAvatar below); until that is done the site shows initials.
  return '';
}

const GOOGLE_PICTURE = /^https:\/\/[\w-]+\.googleusercontent\.com\//;
const adopting = new Set();
/** Copies a Google profile photo into Momento's own storage (once), then forgets Google's address */
export async function adoptGoogleAvatar(user) {
  if (!user || user.avatarKey || !user.avatarUrl || adopting.has(String(user._id))) return;
  const id = String(user._id);
  adopting.add(id);
  try {
    const { User } = await import('../models/User.js');
    if (!GOOGLE_PICTURE.test(user.avatarUrl)) { await User.updateOne({ _id: user._id }, { $set: { avatarUrl: '' } }); return; }
    const res = await fetch(user.avatarUrl.replace(/=s\d+(-c)?$/, '=s256-c'), { signal: AbortSignal.timeout(8000), redirect: 'error' });
    const bytes = res.ok ? Buffer.from(await res.arrayBuffer()) : null;
    if (!bytes || bytes.length > 2 * 1024 * 1024) return;   // tried again at the next visit
    // (a picture that isn't allowed is given up on, rather than checked again at every visit)
    await saveAvatar(user, bytes).catch((err) => { if (err.status !== 422) throw err; });
    await User.updateOne({ _id: user._id }, { $set: { avatarUrl: '' } });
  } finally { adopting.delete(id); }
}

export async function saveAvatar(user, upload) {
  // Files staff took down are known by the file as it was uploaded (W-25), or, before 27 Dec 2026, by the JPEG made from it
  await assertNotBanned(upload);
  // An iPhone HEIC is turned into a JPEG (sharp and the photo check can't read HEIC)
  const buffer = await readableImage(upload);
  if (buffer !== upload) await assertNotBanned(buffer);
  let webp;
  try {
    webp = await sharp(buffer, { limitInputPixels: 50_000_000, failOn: 'error' })
      .autoOrient()
      .resize(256, 256, { fit: 'cover', position: 'attention' })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new HttpError(400, 'That file isn’t a photo Momento can read. Try a JPEG, PNG, HEIC or WebP.');
  }
  await assertAllowed(buffer, 'This profile photo', { user: user._id, kind: 'avatar', hash: sha256(upload) });
  const key = `avatars/${user.id}/${crypto.randomUUID()}.webp`;
  await saveFile(key, webp, 'image/webp');
  const old = user.avatarKey;
  user.avatarKey = key;
  await user.save();
  if (old) await removeFile(old).catch(() => {});
}

export async function removeAvatar(user) {
  const old = user.avatarKey;
  user.avatarKey = undefined;
  user.avatarUrl = '';
  await user.save();
  if (old) await removeFile(old).catch(() => {});
}
