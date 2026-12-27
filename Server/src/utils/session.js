import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { User } from '../models/User.js';
import { config } from '../config/env.js';
import { HttpError } from './httpError.js';
import { ADMIN_PLANS } from './plans.js';

// Logins live in an httpOnly cookie holding a signed JWT, so page scripts never touch the token.
// Every login also has a record on the account (sessions[]), checked on every request, so logging
// out, resetting the password or "sign everyone out" ends it at once on the server.
//
// Rotation: while someone uses the site, their token is swapped for a fresh one every 12 hours (same
// login, new id); a token lives TOKEN_DAYS (7 unless set) from its last swap, so a login that isn't
// used for a week ends. The previous token keeps working for 2 minutes (requests already on their way),
// after which presenting it again means it was copied: that login is ended and staff are alerted.
//
// Over https the cookie's name starts with __Host- (W-12): browsers then only take it from this very address, over https and
// for the whole site, so nothing else under hexarch.org can put a login of its own in someone's browser. Until 27 Dec 2026 it
// was plain "momento_session" (as it still is on http, where __Host- isn't allowed). Those logins carry on: the first request
// moves them to the new name (moveSession). Every login made since says so in its token (h), and is refused under the old
// name; the last older one runs out TOKEN_DAYS after the update.
// The phone app looks for "momento_session" by name (Momento-Mobile: src/auth/accountList.ts, which allows an upload only when
// it finds exactly one), so it keeps that name: its logins say "a" in the token, and are refused when a real browser sends
// them. Those say where a request comes from (Sec-Fetch-Site); the app doesn't, nor does its web view count (wv: Terms, Privacy).
const OLD_COOKIE = 'momento_session';
export const SESSION_COOKIE = config.secureCookies ? '__Host-momento_session' : OLD_COOKIE;
const fromBrowser = (req) => Boolean(req?.headers['sec-fetch-site']) && !/; app\)$|; wv\)/.test(req.headers['user-agent'] || '');
export const MAX_SESSIONS = 3;
// Accounts on the 'admin' and 'staff' plans have no device limit; every new account starts as 'free' (plans.js), with it. Unused logins
// still end after TOKEN_DAYS, and "sign everyone out" / a password reset ends them all.
// Neither have the staff team, whatever their plan: the shared staff account (many people use it at once) and each team
// member's own account.
export async function deviceLimitOf(user) {
  if (ADMIN_PLANS.includes(user.plan)) return Infinity;
  const { staffForUser } = await import('../services/adminStaffService.js');
  return await staffForUser(user) ? Infinity : MAX_SESSIONS;
}
const ISSUER = 'momento-api', AUDIENCE = 'momento-session';
export const ROTATE_MS = 12 * 3600000;
export const GRACE_MS = 2 * 60000;
const tokenMs = () => config.tokenDays * 86400000;

const cookieOptions = () => ({
  httpOnly: true,
  secure: config.secureCookies,
  // Lax, not Strict: email links (confirm your email, approve an email change) open a page on this
  // server from the mail app, and need the login to come along. Writes from other sites are refused
  // anyway (sameOriginWrites checks the Origin of every change).
  sameSite: 'lax',
  path: '/',
});

// "iPhone • Safari", "Windows • Chrome": what the device list shows
export function describeDevice(agent = '') {
  const browser = /Edg/i.test(agent) ? 'Edge' : /Firefox|FxiOS/i.test(agent) ? 'Firefox'
    : /Chrome|CriOS/i.test(agent) ? 'Chrome' : /Safari/i.test(agent) ? 'Safari' : 'Browser';
  const platform = ['iPad', 'iPhone', 'Android', 'Windows', 'Mac', 'Linux'].find(name => agent.includes(name));
  return platform ? platform + ' • ' + browser : browser;
}
// Only the start of the IP address is kept with a login ("203.0.113.x"), to help tell devices apart
export function ipPrefix(ip) {
  const s = String(ip || '').replace(/^::ffff:/, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(s)) return s.split('.').slice(0, 3).join('.') + '.x';
  if (s.includes(':')) return s.split(':').slice(0, 3).join(':') + '::x';
  return undefined;
}
// "Last active" is saved at most every 5 minutes per login (loadUser), so busy pages don't write on every request
export const ACTIVE_EVERY_MS = 5 * 60000;
// One login as the device list shows it (never the token)
export const deviceView = (s, currentId) => ({
  id: s.id, name: s.deviceName || 'Previously signed-in device', ipPrefix: s.ipPrefix || null,
  loggedInAt: s.loggedInAt || null, lastActiveAt: s.lastActiveAt || s.loggedInAt || null, expiresAt: s.expiresAt,
  current: !!currentId && (s.id === currentId || s.prev === currentId),
});

function sign(res, userId, jti) {
  const token = jwt.sign({ sub: String(userId), jti, ...(fromBrowser(res.req) ? { h: 1 } : { a: 1 }) }, config.jwtSecret, { algorithm: 'HS256', expiresIn: Math.floor(tokenMs() / 1000), issuer: ISSUER, audience: AUDIENCE });
  return { token, expiresAt: new Date(jwt.decode(token).exp * 1000) };
}
const dropOldCookie = (res) => { if (SESSION_COOKIE !== OLD_COOKIE) res.clearCookie(OLD_COOKIE, cookieOptions()); };
const setCookie = (res, token) => {
  if (!fromBrowser(res.req)) return res.cookie(OLD_COOKIE, token, { ...cookieOptions(), maxAge: tokenMs() });
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: tokenMs() });
  if (res.req?.cookies?.[OLD_COOKIE]) dropOldCookie(res);
};
// The same login under the new name. (Its id stays, so if this answer is lost the old cookie simply works again)
export const moveSession = (res, userId, id) => setCookie(res, sign(res, userId, id).token);

export async function startSession(res, user, replacement) {
  const id = crypto.randomUUID();
  const { token, expiresAt } = sign(res, user.id, id);
  const now = new Date();
  const session = { id, deviceName: describeDevice(res.req?.headers['user-agent']), ipPrefix: ipPrefix(res.req?.ip),
    loggedInAt: now, lastActiveAt: now, expiresAt };
  if (replacement) {
    const result = await User.updateOne({
      ...replacement.filter, sessions: { $elemMatch: { id: replacement.deviceId, expiresAt: { $gt: new Date() } } },
    }, { $set: { 'sessions.$': session, lastLoginAt: session.loggedInAt }, $unset: { deviceVerification: 1 } });
    if (!result.modifiedCount) throw new HttpError(409, 'This device or verification has changed. Log in again.');
  } else {
    await User.updateOne({ _id: user.id }, { $pull: { sessions: { expiresAt: { $lte: new Date() } } } });
    // Check capacity and reserve a slot in the same atomic update, so concurrent
    // logins cannot both claim the final slot.
    const max = await deviceLimitOf(user);
    const result = await User.updateOne({
      _id: user.id,
      ...(Number.isFinite(max) && { [`sessions.${max - 1}`]: { $exists: false } }),
    }, {
      $push: { sessions: session },
    });
    if (!result.matchedCount) throw new HttpError(409, `This account already has ${max} active logins. Log out on another device or browser, then try again.`, 'session_limit');
  }
  setCookie(res, token);
}

// A fresh token for the same login (see "Rotation" above). Only one of several requests arriving
// together does the swap (the update only matches while the old id is still current).
export async function rotateSession(res, userId, oldId) {
  const id = crypto.randomUUID();
  const { token, expiresAt } = sign(res, userId, id);
  const done = await User.updateOne(
    { _id: userId, sessions: { $elemMatch: { id: oldId, expiresAt: { $gt: new Date() } } } },
    { $set: { 'sessions.$.id': id, 'sessions.$.prev': oldId, 'sessions.$.rotatedAt': new Date(), 'sessions.$.expiresAt': expiresAt } },
  );
  if (done.modifiedCount) setCookie(res, token);
  return done.modifiedCount === 1;
}

export async function endSession(req, res) {
  const payload = readSession(req);
  if (payload?.jti) await User.updateOne({ _id: payload.sub }, { $pull: { sessions: { $or: [{ id: payload.jti }, { prev: payload.jti }] } } });
  res.clearCookie(SESSION_COOKIE, cookieOptions());
  dropOldCookie(res);
}

// The cookie's signed payload ({ sub: user id, jti: login id, iat: issued-at seconds }), or null when
// there is no valid one. Only HS256, and only tokens made for logins here (issuer and audience).
// (Old-style tokens without an issuer and audience are no longer accepted: every one of them expired long ago.)
// old: true when it came under the old name (loadUser then moves it).
export function readSession(req) {
  const now = readToken(req.cookies?.[SESSION_COOKIE]);
  if (now || SESSION_COOKIE === OLD_COOKIE) return now;
  const before = readToken(req.cookies?.[OLD_COOKIE]);
  if (!before || before.h) return null;
  if (!fromBrowser(req)) return before;
  return before.a ? null : { ...before, old: true };
}
function readToken(token) {
  if (!token || typeof token !== 'string' || token.length > 2000) return null;
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE });
  } catch {
    return null;
  }
  return typeof payload.sub === 'string' && typeof payload.jti === 'string' ? payload : null;
}
