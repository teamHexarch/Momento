import { config } from '../config/env.js';
import { Album } from '../models/Album.js';
import { Photo } from '../models/Photo.js';
import { User } from '../models/User.js';
import { LegalHold } from '../models/LegalHold.js';
import { sendEmail } from './emailService.js';
import { retentionHtml } from './emailTemplates.js';
import { audit } from './auditService.js';

// Old, unused data is removed (APP 11.2, audit "retention"). Once a day, from services/jobs.js:
//   albums nobody has opened or added to for 24 months, and accounts nobody has used for 36 months.
// Each gets two emails first (a month and two weeks before) and is deleted only if both were actually sent, at least
// 28 and 14 days ago. Any use after a warning starts the clock again. Never deleted: anything under a legal hold,
// staff accounts, suspended accounts, accounts whose albums are still in use, and accounts with no confirmed email
// (they can't be warned). RETENTION=off turns it all off.
const DAY = 86400000;
const MONTH = 30.44 * DAY;
export const RULES = {
  album: { warn1: 23 * MONTH, warn2: 23.5 * MONTH, remove: 24 * MONTH },
  account: { warn1: 35 * MONTH, warn2: 35.5 * MONTH, remove: 36 * MONTH },
};
// Visits weren't recorded before this, so nothing counts as unused from earlier than this date
export const TRACKING_FROM = new Date('2026-12-03T00:00:00Z');
const MAX_REMOVALS = 20, MAX_LOOKED_AT = 200;

const latest = (...dates) => new Date(Math.max(TRACKING_FROM.getTime(), ...dates.filter(Boolean).map((d) => new Date(d).getTime())));

async function albumActivity(album) {
  const photo = await Photo.findOne({ album: album._id }, 'createdAt').sort({ createdAt: -1 }).lean();
  return latest(album.createdAt, album.endsAt, album.lastVisitedAt, photo?.createdAt);
}
const accountActivity = (u) => latest(u.createdAt, u.lastLoginAt, ...(u.sessions || []).map((s) => s.lastActiveAt || s.loggedInAt));

// What to do with one item: 'reset' (used again since a warning), 'warn1', 'warn2', 'remove' or null
export function nextStep(rule, now, active, warned1, warned2) {
  if (warned1 && active > warned1) return 'reset';
  const idle = now - active;
  if (idle < rule.warn1) return null;
  if (!warned1) return 'warn1';
  if (!warned2) return idle >= rule.warn2 && now - warned1 >= 14 * DAY ? 'warn2' : null;
  return idle >= rule.remove && now - warned1 >= 28 * DAY && now - warned2 >= 14 * DAY ? 'remove' : null;
}

const dateIn = (d) => d.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Australia/Sydney' });

async function step(Model, doc, action, now, mail, remove) {
  if (action === 'reset') {
    await Model.updateOne({ _id: doc._id }, { $unset: { retentionWarned1: 1, retentionWarned2: 1 } }, { timestamps: false });
  } else if (action === 'warn1' || action === 'warn2') {
    // Recorded only once the email has gone: an unsent warning never counts towards deleting
    await mail();
    await Model.updateOne({ _id: doc._id }, { $set: { [action === 'warn1' ? 'retentionWarned1' : 'retentionWarned2']: now } }, { timestamps: false });
  } else if (action === 'remove') {
    await remove();
  }
}

export async function retention(now = new Date(), { send = sendEmail } = {}) {
  if (!config.retention) return null;
  const done = { albumsWarned: 0, albumsRemoved: 0, accountsWarned: 0, accountsRemoved: 0 };
  const held = await LegalHold.find({ releasedAt: null }, 'album uploader').lean();
  const heldAlbums = new Set(held.map((h) => String(h.album)));
  const heldPeople = new Set(held.map((h) => String(h.uploader)));

  // ---- Albums ----
  const albumCut = new Date(now - RULES.album.warn1);
  const albums = await Album.find({ createdAt: { $lt: albumCut }, $or: [{ lastVisitedAt: null }, { lastVisitedAt: { $lt: albumCut } }, { retentionWarned1: { $ne: null } }] })
    .sort({ lastVisitedAt: 1, createdAt: 1 }).limit(MAX_LOOKED_AT);
  for (const album of albums) {
    if (heldAlbums.has(String(album._id))) continue;
    const active = await albumActivity(album);
    const action = nextStep(RULES.album, now, active, album.retentionWarned1, album.retentionWarned2);
    if (!action || (action === 'remove' && done.albumsRemoved >= MAX_REMOVALS)) continue;
    const host = await User.findById(album.host, 'name email emailVerified');
    if (action !== 'reset' && !host?.emailVerified) continue;
    try {
      await step(Album, album, action, now, () => send({
        to: host.email, subject: `${album.name} will be deleted if it stays unused`,
        html: retentionHtml(host, { what: `your album “${album.name}”`, when: dateIn(new Date(active.getTime() + RULES.album.remove)), keep: 'Open the album once and it stays.', link: `${config.frontendUrl}/albums?album=${album._id}` }),
      }), async () => {
        const { destroyAlbum } = await import('../controllers/albumController.js');
        await destroyAlbum(album);
        await audit('retention.album', { target: album._id }).catch(() => {});
      });
      if (action.startsWith('warn')) done.albumsWarned++;
      if (action === 'remove') done.albumsRemoved++;
    } catch (err) { console.error(`Retention (album ${album.id}): ${err.message}`); }
  }

  // ---- Accounts ----
  const userCut = new Date(now - RULES.account.warn1);
  const users = await User.find({
    createdAt: { $lt: userCut }, emailVerified: true, plan: { $ne: 'staff' }, suspendedAt: null,
    $or: [{ lastLoginAt: null }, { lastLoginAt: { $lt: userCut } }, { retentionWarned1: { $ne: null } }],
  }).select('+sessions').sort({ lastLoginAt: 1 }).limit(MAX_LOOKED_AT);
  for (const user of users) {
    if (heldPeople.has(String(user._id))) continue;
    // Their albums still being used (by anyone) keep the account: deleting it would take those albums too
    const hosted = await Album.find({ host: user._id });
    let inUse = hosted.some((a) => heldAlbums.has(String(a._id)));
    for (const a of hosted) if (!inUse && now - await albumActivity(a) < RULES.album.remove) inUse = true;
    if (inUse) continue;
    const active = accountActivity(user);
    const action = nextStep(RULES.account, now, active, user.retentionWarned1, user.retentionWarned2);
    if (!action || (action === 'remove' && done.accountsRemoved >= MAX_REMOVALS)) continue;
    try {
      await step(User, user, action, now, () => send({
        to: user.email, subject: 'Your Momento account will be deleted if it stays unused',
        html: retentionHtml(user, { what: 'your Momento account, with its albums and photos', when: dateIn(new Date(active.getTime() + RULES.account.remove)), keep: 'Log in once and it stays.', link: `${config.frontendUrl}/?login` }),
      }), async () => {
        const { deleteAccount } = await import('./accountService.js');
        await deleteAccount(user);
        await audit('retention.account', { target: user._id }).catch(() => {});
      });
      if (action.startsWith('warn')) done.accountsWarned++;
      if (action === 'remove') done.accountsRemoved++;
    } catch (err) { console.error(`Retention (account ${user.id}): ${err.message}`); }
  }
  return done;
}
