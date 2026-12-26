import crypto from 'node:crypto';
import { verifySignupCaptcha } from '../services/captchaService.js';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { config } from '../config/env.js';
import { User } from '../models/User.js';
import { GoogleAppTicket } from '../models/GoogleAppTicket.js';
import { HttpError } from '../utils/httpError.js';
import { startSession, endSession } from '../utils/session.js';
import { adoptGoogleAvatar } from '../services/avatarService.js';
import { peekTokenRow } from '../services/emailTokenService.js';
import { cleanText, cleanName, cleanProviderName, tidy, lengthOf, LIMITS } from '../utils/text.js';
import { startSignup, resendSignup, confirmSignup, waitingSignup } from '../services/signupService.js';
import { sendVerificationEmail, confirmEmail } from '../services/verificationService.js';
import { sendResetEmail, resetPassword as applyNewPassword } from '../services/passwordResetService.js';
import { startEmailChange, peekEmailApproval, approveEmailChange, cancelEmailChange, finishEmailChange, dropEmailChange, deleteAccount } from '../services/accountService.js';
import { normaliseCode } from '../utils/albumCodes.js';
import { audit } from '../services/auditService.js';
import { countTry, signedInKey } from '../services/loginGuard.js';
import { readNewPassword } from '../utils/password.js';
import { switches } from '../services/switches.js';
import { recordConsent } from './privacyController.js';
import { currentPolicies, hasAccepted } from '../middleware/authMiddleware.js';
import { ADMIN_COOKIE, cookieOptions as adminCookieOptions } from '../services/adminStaffService.js';

// ---- Age check (before anything about the person is stored) ----
// birthDate 'YYYY-MM-DD'. Under 16: refused, and nothing is kept (not the email, not the IP). 16 and 17:
// the account is marked as a minor. Only that and the time of the check are stored, never the date.
// The date is required when REQUIRE_AGE is on; otherwise it's checked when the form sends one.
export function checkAge(body) {
  const raw = body?.birthDate;
  if (raw == null || raw === '') {
    if (config.age.required) throw new HttpError(400, 'Enter your date of birth.', 'age-required');
    return null;
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(raw));
  const born = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!born || born.getUTCMonth() !== +m[2] - 1 || born > new Date() || +m[1] < 1900) throw new HttpError(400, 'Enter a real date of birth.', 'age-invalid');
  const now = new Date();
  let age = now.getUTCFullYear() - born.getUTCFullYear();
  if (now.getUTCMonth() < born.getUTCMonth() || (now.getUTCMonth() === born.getUTCMonth() && now.getUTCDate() < born.getUTCDate())) age--;
  if (age < config.age.minimum) throw new HttpError(403, `You need to be at least ${config.age.minimum} to use Momento.`, 'too-young');
  // 16 and 17: a parent or guardian must know and agree (the box on the sign-up form); when they confirmed is kept
  if (age < config.age.adult && body?.guardianOk !== true) {
    throw new HttpError(400, 'You’re under 18: ask a parent or guardian, then tick the box to say they agree.', 'guardian-required');
  }
  return { isMinor: age < config.age.adult, ageConfirmedAt: now, ...(age < config.age.adult && { guardianConfirmedAt: now }) };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Compared against when the email is unknown, so a miss takes as long as a wrong password
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

function readCredentials(body, { needName }) {
  if (needName && !tidy(body?.name)) throw new HttpError(400, 'Enter your name so guests know who added each photo.');
  const name = needName ? cleanName(body?.name, { required: true }) : tidy(body?.name);
  const email = String(body?.email ?? '').trim().toLowerCase();
  const password = String(body?.password ?? '');
  if (!EMAIL_RE.test(email) || email.length > 254) throw new HttpError(400, 'Enter an email address like name@example.com.');
  if (needName) return { name, email, password: readNewPassword(body?.password) };
  // (logging in: passwords from before today's rules still work)
  if (password.length < 8) throw new HttpError(400, 'Use at least 8 characters for your password.');
  if (password.length > 128) throw new HttpError(400, 'Keep your password under 128 characters.');
  return { name, email, password };
}

function providerNames(user) {
  return user.googleId ? 'Google' : '';
}

async function signedIn(res, user, status = 200, extra = {}) {
  user.lastLoginAt = new Date();
  await user.save();
  try {
    await startSession(res, user);
  } catch (error) {
    if (error.code !== 'session_limit') throw error;
    // No dead end: the devices already logged in, and a one-tap way to sign one out (services/deviceLogin.js)
    const { sessionLimitReached } = await import('../services/deviceLogin.js');
    return res.status(409).json(await sessionLimitReached(user));
  }
  res.status(status).json({ user: user.toPublic(), ...extra });
}

// ---- Email and password ----

export async function signup(req, res) {
  // The age first: someone too young is turned away before anything else is looked at or kept
  const age = checkAge(req.body);
  // Agreeing to the Terms and Privacy Policy is required; a consent record is written below
  if (req.body?.acceptTerms !== true) throw new HttpError(400, 'Agree to the Terms and Privacy Policy to create an account.', 'terms-required');
  // A page or phone app from before the emailed code can't ask for it: it shows this message instead
  if (req.body?.codeStep !== true) throw new HttpError(409, 'Signing up now needs a code we send to your email. Refresh this page (or update the app), then sign up again.', 'update-needed');
  await verifySignupCaptcha(req.body?.captchaToken, config.captcha);
  const { name, email, password } = readCredentials(req.body, { needName: true });
  // Signed up through an invite link: the answer to the code says which album to open
  const joinCode = normaliseCode(req.body?.joinCode);
  // The same answer whether or not this address has an account (audit L2): services/signupService.js
  res.status(202).json(await startSignup({ email, name, password, age, joinCode: joinCode.length === 7 ? joinCode : undefined, accepted: currentPolicies(), ip: req.ip }));
}

// The 6-digit code from the email: only now is there an account, with its email confirmed
export async function confirmSignupCode(req, res) {
  const { user, joinCode, accepted } = await confirmSignup(req.body?.signupToken, req.body?.code);
  // The consent record (who, which Terms/Privacy versions, when)
  await recordConsent(user, req, 'signup', accepted);
  await audit('account.created', { req, actor: user._id, target: user._id, meta: { via: 'email' } });
  await signedIn(res, user, 201, joinCode && { joinCode });
}

export async function resendSignupCode(req, res) {
  res.json(await resendSignup(req.body?.signupToken, req.ip));
}

// Too many wrong passwords: services/loginGuard.js. The answer is the same whether the email has no account, has one, or
// has one that uses Google (audit L2).
export async function login(req, res) {
  const { email, password } = readCredentials(req.body, { needName: false });
  const tries = await countTry(email, req.ip);
  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
  if (!user?.passwordHash || !ok) {
    // Signed up but never typed the code: on to the code. (This doesn't clear the count of wrong passwords: anyone can
    // start a sign-up with someone else's address and a password of their own.)
    const waiting = await waitingSignup(email, password);
    if (waiting) throw new HttpError(403, 'Finish signing up: enter the code we sent to your email.', 'confirm-email', waiting);
    const stop = tries.lastTry();
    if (stop) {
      if (user) await audit('login.locked', { req, actor: null, target: user._id });
      throw stop;
    }
    throw new HttpError(401, 'That email and password don’t match an account. If you signed up with Google, use that button above.');
  }
  await tries.right();
  await signedIn(res, user);
}

export async function logout(req, res) {
  await endSession(req, res);
  // Logging out also ends this browser's admin pass (the 6-character code is needed again)
  if (req.cookies?.[ADMIN_COOKIE]) res.clearCookie(ADMIN_COOKIE, { ...adminCookieOptions(), maxAge: undefined });
  res.json({ ok: true });
}

export function me(req, res) {
  const u = req.user;
  // People who signed up with Google: their photo is copied into Momento's own storage the first time they are seen
  if (u?.avatarUrl && !u.avatarKey) adoptGoogleAvatar(u).catch((err) => console.error(`Google photo not copied: ${err.message}`));
  res.json({ user: u ? { ...u.toPublic(), ...(u.suspendedAt && { suspended: true }) } : null,
    // Which Terms and Privacy Policy are current, and whether this person has accepted them
    ...(u && { policies: { current: currentPolicies(), upToDate: hasAccepted(u), required: config.policies.enforce } }) });
}

export async function updateMe(req, res) {
  const name = req.body?.name;
  if (name !== undefined) {
    // (checked only when it changes: someone saved before the rule keeps their name and can still save other settings)
    if (typeof name !== 'string' || tidy(name).normalize('NFC') !== req.user.name) req.user.name = cleanName(name, { what: 'Your name', required: true });
  }
  // Notification choices: only the known switches, only true/false
  const notify = req.body?.notify;
  if (notify && typeof notify === 'object') {
    for (const key of ['photos', 'closing', 'recap', 'activity', 'feedback']) {
      if (typeof notify[key] === 'boolean') req.user.set(`notify.${key}`, notify[key]);
    }
  }
  await req.user.save();
  res.json({ user: req.user.toPublic() });
}

// Accounts with a password confirm it before big changes, so a borrowed, logged-in browser
// can't take the account away. Google-only accounts have no password to give.
// Wrong ones are counted for the account like at the log in window, but apart from it (audit BE-08): five from one
// address and that's it for 15 minutes.
async function checkPassword(req, password) {
  const user = req.user;
  if (!user.passwordHash) return;
  if (!password) throw new HttpError(401, 'That password isn’t right.');
  const tries = await countTry(signedInKey(user), req.ip);
  if (!(await bcrypt.compare(String(password), user.passwordHash))) throw new HttpError(401, 'That password isn’t right.');
  await tries.right();
}

// ---- Changing the password from Settings, in three steps ----
// 1. POST /password/code     { currentPassword }        → a 6-digit code is emailed
// 2. POST /password/code/verify { code }                → a ticket (the code is used up)
// 3. POST /password          { ticket, newPassword, newPasswordAgain } → the password changes
// Every other login is then ended and this browser gets a fresh one.
// Google-only accounts have no password to change; the email must be confirmed first, so the code
// (and the "password changed" warning) reach the real owner.
const CODE_MINUTES = 10;
const TICKET_MINUTES = 10;
const MAX_CODE_TRIES = 5;
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const sameHash = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length
  && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

function canChangePassword(user) {
  if (!user.passwordHash) {
    throw new HttpError(400, `This account signs in with ${providerNames(user) || 'Google'}, so it has no password to change.`, 'no-password');
  }
  if (!user.emailVerified) {
    throw new HttpError(403, `Confirm your email first. We sent a link to ${user.email}; open it, then change your password.`, 'unverified');
  }
}

// Step 1: the current password, then a 6-digit code by email (a new one replaces any older one)
export async function startPasswordChange(req, res) {
  const user = req.user;
  canChangePassword(user);
  await checkPassword(req, req.body?.currentPassword);
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await User.updateOne({ _id: user._id }, { $set: { passwordChange: {
    codeHash: sha256(`${user.id}:${code}`), codeExpiresAt: new Date(Date.now() + CODE_MINUTES * 60000), tries: 0,
  } } });
  const { sendEmail, isEmailConfigured } = await import('../services/emailService.js');
  const { passwordCodeHtml } = await import('../services/emailTemplates.js');
  if (!isEmailConfigured() && !config.isProduction) {
    console.log(`[email not set up] Password change code for ${user.email}: ${code}`);
  } else {
    await sendEmail({ to: user.email, subject: 'Your Momento code to change your password', html: passwordCodeHtml(user, code, CODE_MINUTES) });
  }
  res.json({ ok: true, sentTo: maskEmail(user.email), minutes: CODE_MINUTES });
}

// Step 2: the code from the email. Five wrong tries and a new code is needed.
export async function verifyPasswordCode(req, res) {
  const user = req.user;
  canChangePassword(user);
  const code = String(req.body?.code ?? '').replace(/\D/g, '');
  if (code.length !== 6) throw new HttpError(400, 'Enter the 6-digit code from the email.', 'bad-code');
  // Count this try BEFORE comparing, in one atomic step: it only succeeds while the code is live and
  // has tries left, so many guesses sent at the same moment can't get past the limit
  const now = new Date();
  const counted = await User.findOneAndUpdate(
    { _id: user._id, 'passwordChange.codeHash': { $exists: true }, 'passwordChange.codeExpiresAt': { $gt: now }, 'passwordChange.tries': { $lt: MAX_CODE_TRIES } },
    { $inc: { 'passwordChange.tries': 1 } },
    { returnDocument: 'after' },
  ).select('+passwordChange');
  if (!counted) {
    const pc = (await User.findById(user._id).select('+passwordChange'))?.passwordChange;
    if (pc?.codeHash && pc.codeExpiresAt > now) throw new HttpError(429, 'Too many wrong codes. Send a new one.', 'code-expired');
    throw new HttpError(400, 'This code has expired. Send a new one.', 'code-expired');
  }
  const pc = counted.passwordChange;
  if (!sameHash(sha256(`${user.id}:${code}`), pc.codeHash)) {
    const left = MAX_CODE_TRIES - pc.tries;
    throw new HttpError(400, left > 0 ? `That code isn’t right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong codes. Send a new one.', left > 0 ? 'bad-code' : 'code-expired');
  }
  // Right code: use it up atomically (only if it's still this code), so two requests at the same
  // moment can't both get a ticket. The ticket lets the new password be set for a few minutes.
  const ticket = crypto.randomBytes(24).toString('base64url');
  const used = await User.updateOne({ _id: user._id, 'passwordChange.codeHash': pc.codeHash }, { $set: { passwordChange: {
    ticketHash: sha256(ticket), ticketExpiresAt: new Date(Date.now() + TICKET_MINUTES * 60000), tries: 0,
  } } });
  if (!used.modifiedCount) throw new HttpError(400, 'This code has already been used. Send a new one.', 'code-expired');
  res.json({ ticket, minutes: TICKET_MINUTES });
}

// Step 3: the new password, typed twice, different from the current one
export async function changePassword(req, res) {
  const user = req.user;
  canChangePassword(user);
  const ticket = String(req.body?.ticket ?? '');
  const pc = (await User.findById(user._id).select('+passwordChange'))?.passwordChange;
  if (!ticket || !pc?.ticketHash || !pc.ticketExpiresAt || pc.ticketExpiresAt < new Date() || !sameHash(sha256(ticket), pc.ticketHash)) {
    throw new HttpError(403, 'Confirm the code from your email first. If it’s been more than 10 minutes, start again.', 'code-needed');
  }
  const next = String(req.body?.newPassword ?? '');
  if (next !== String(req.body?.newPasswordAgain ?? '')) throw new HttpError(400, 'The two new passwords don’t match.', 'mismatch');
  readNewPassword(next, 'your new password');
  if (await bcrypt.compare(next, user.passwordHash)) throw new HttpError(400, 'Your new password must be different from your current one.', 'same-password');
  const passwordHash = await bcrypt.hash(next, 12);
  // The ticket is used up first, in one step, so two requests at the same moment can't both change it (audit BE-11)
  const used = await User.updateOne({ _id: user._id, 'passwordChange.ticketHash': pc.ticketHash }, { $unset: { passwordChange: 1 } });
  if (!used.modifiedCount) throw new HttpError(403, 'This code has already been used. Start again.', 'code-needed');
  user.passwordHash = passwordHash;
  user.passwordChangedAt = new Date();
  user.sessions = [];
  await user.save();
  await audit('password.changed', { req });
  // A pending email change can't outlive a password change
  await dropEmailChange(user);
  await startSession(res, user);
  const { sendEmail, isEmailConfigured } = await import('../services/emailService.js');
  const { passwordChangedHtml } = await import('../services/emailTemplates.js');
  if (isEmailConfigured()) {
    sendEmail({ to: user.email, subject: 'Your Momento password was changed', html: passwordChangedHtml(user) })
      .catch((err) => console.error(`Password-changed email to ${user.email} failed: ${err.message}`));
  }
  res.json({ user: user.toPublic() });
}

export async function requestEmailChange(req, res) {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) throw new HttpError(400, 'Enter an email address like name@example.com.');
  if (email === req.user.email) throw new HttpError(400, 'That’s already your email.');
  // The current address has to approve the move, so it must be one the person really receives
  if (!req.user.emailVerified) throw new HttpError(403, 'Confirm your current email first.', 'unverified');
  await checkPassword(req, req.body?.password);
  // (an address that has an account gets the same answer, and hears about it once this is approved: audit L2)
  await startEmailChange(req.user, email);
  await audit('email.change-requested', { req });
  res.json({ ok: true, pendingEmail: email, approveFrom: req.user.email });
}

// p***@example.com: enough to recognise your own address on the approval page
const maskEmail = (email) => { const [name, domain] = String(email).split('@'); return `${name.slice(0, 1)}***@${domain}`; };

// The approval page asks what the link is for before anyone presses a button
export async function emailApproveInfo(req, res) {
  const info = await peekEmailApproval(req.query.token);
  if (!info) throw new HttpError(400, 'This link has expired or was already used.', 'invalid');
  res.json({ newEmail: info.newEmail, email: maskEmail(info.email) });
}

// Approve (from the current inbox): the new address gets its confirm link
export async function approveEmail(req, res) {
  res.json({ result: await approveEmailChange(req.body?.token) });
}

// Not me: the change is dropped and every device is logged out
export async function cancelEmail(req, res) {
  res.json({ result: await cancelEmailChange(req.body?.token) });
}

// The link in the new address's email lands here. Like verifyEmail below, it only works from a browser signed in to the
// account that asked: otherwise a stranger could move their own account onto this address by having its owner, or a mail
// scanner, open the link (audit BE-01). The move logs every device out, so it goes on to the home page's log in window,
// which says how it went.
export async function confirmEmailChange(req, res) {
  const token = String(req.query.token || '');
  const found = await peekTokenRow(token, 'email');
  // Nothing is changed and the link isn't used up in either of these two cases. (After logging in, the website follows
  // the link again through /verify-email, which hands it back here)
  if (found && !req.user) return res.redirect(303, `${config.frontendUrl}/?login=1&verify=${encodeURIComponent(token)}`);
  if (found && String(req.user._id) !== String(found.user._id)) return res.redirect(303, `${config.frontendUrl}/?verified=other`);
  const result = await finishEmailChange(token);
  res.redirect(303, `${config.frontendUrl}/?login=1&email=${result}`);
}

// ---- Profile photo ----

export async function uploadAvatar(req, res) {
  if (!req.file) throw new HttpError(400, 'Choose a photo first.');
  const { saveAvatar } = await import('../services/avatarService.js');
  await saveAvatar(req.user, req.file.buffer);
  await req.settleQuota?.(req.file.size);   // counts towards the day's uploads
  res.json({ user: req.user.toPublic() });
}

export async function deleteAvatar(req, res) {
  const { removeAvatar } = await import('../services/avatarService.js');
  await removeAvatar(req.user);
  res.json({ user: req.user.toPublic() });
}

// ---- Deleting an account that has no password (QA MOM-050) ----
// POST /api/auth/me/delete-code emails a 6-digit code; DELETE /api/auth/me { code } checks it (five tries, ten minutes)
export async function startAccountDelete(req, res) {
  const user = req.user;
  if (user.passwordHash) throw new HttpError(400, 'Type your password to delete your account.', 'has-password');
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await User.updateOne({ _id: user._id }, { $set: { deleteCode: { codeHash: sha256(`delete:${user.id}:${code}`), codeExpiresAt: new Date(Date.now() + CODE_MINUTES * 60000), tries: 0 } } });
  const { sendEmail, isEmailConfigured } = await import('../services/emailService.js');
  const { deleteCodeHtml } = await import('../services/emailTemplates.js');
  if (!isEmailConfigured() && !config.isProduction) console.log(`[email not set up] Delete account code for ${user.email}: ${code}`);
  else await sendEmail({ to: user.email, subject: 'Your Momento code to delete your account', html: deleteCodeHtml(user, code, CODE_MINUTES) });
  res.json({ ok: true, sentTo: maskEmail(user.email), minutes: CODE_MINUTES });
}
async function checkDeleteCode(user, given) {
  const code = String(given ?? '').replace(/\D/g, '');
  if (code.length !== 6) throw new HttpError(400, 'Enter the 6-digit code from the email.', 'code-required');
  const now = new Date();
  // the try is counted before comparing, in one step, so many guesses at once can't get past the limit
  const counted = await User.findOneAndUpdate(
    { _id: user._id, 'deleteCode.codeHash': { $exists: true }, 'deleteCode.codeExpiresAt': { $gt: now }, 'deleteCode.tries': { $lt: MAX_CODE_TRIES } },
    { $inc: { 'deleteCode.tries': 1 } }, { returnDocument: 'after' },
  ).select('+deleteCode');
  if (!counted) throw new HttpError(400, 'This code has expired. Send a new one.', 'code-expired');
  if (!sameHash(sha256(`delete:${user.id}:${code}`), counted.deleteCode.codeHash)) throw new HttpError(400, 'That code isn’t right.', 'bad-code');
}

export async function deleteMe(req, res) {
  // With a password: that. Without one (signed up with Google): the code emailed by startAccountDelete
  if (req.user.passwordHash) await checkPassword(req, req.body?.password);
  else await checkDeleteCode(req.user, req.body?.code);
  await audit('account.deleted', { req, target: req.user._id });
  await deleteAccount(req.user);
  await endSession(req, res);
  res.json({ ok: true });
}

// ---- Confirming the email address ----

// The link in the "confirm your email" message. It confirms only from a browser already signed in to that same
// account, and never signs anyone in by itself: otherwise someone could sign up with another person's email, and that
// person's click would confirm (and open) an account whose password the stranger chose (audit H2). Someone who did sign
// up knows the password: signed out, they're sent to log in, and the website then follows the link again.
export async function verifyEmail(req, res) {
  const token = String(req.query.token || '');
  const found = await peekTokenRow(token, 'verify');
  if (!found && await peekTokenRow(token, 'email')) return confirmEmailChange(req, res);
  if (!found) return res.redirect(303, `${config.frontendUrl}/?verified=invalid`);
  // Nothing is confirmed and the link isn't used up in either of these two cases
  if (!req.user) return res.redirect(303, `${config.frontendUrl}/?login=1&verify=${encodeURIComponent(token)}`);
  if (String(req.user._id) !== String(found.user._id)) return res.redirect(303, `${config.frontendUrl}/?verified=other`);
  const confirmed = await confirmEmail(token);
  if (!confirmed) return res.redirect(303, `${config.frontendUrl}/?verified=invalid`);
  const { user } = confirmed;
  await audit('email.verified', { req, actor: user._id, target: user._id });
  // Signed up through an invite link: join that album now and open it
  const pending = await User.findById(user._id).select('+pendingJoin');
  if (pending?.pendingJoin) {
    await User.updateOne({ _id: user._id }, { $unset: { pendingJoin: 1 } });
    return res.redirect(303, config.frontendUrl + '/events?join=' + encodeURIComponent(pending.pendingJoin));
  }
  res.redirect(303, config.frontendUrl + '/albums?verified=1');
}

export async function resendVerification(req, res) {
  if (req.user.emailVerified) throw new HttpError(400, 'Your email is already confirmed.');
  const now = new Date();
  const retryAt = new Date(now.getTime() + 120000);
  const claimed = await User.findOneAndUpdate({
    _id: req.user._id,
    $or: [{ verificationResendAt: null }, { verificationResendAt: { $lte: now } }],
  }, { $set: { verificationResendAt: retryAt } }, { returnDocument: 'after' });
  if (!claimed) {
    const current = await User.findById(req.user._id);
    const retryAfter = Math.max(1, Math.ceil((current.verificationResendAt - now) / 1000));
    return res.status(429).set('Retry-After', String(retryAfter)).json({
      error: 'Please wait before requesting another verification email.', retryAt: current.verificationResendAt,
    });
  }
  try {
    const { sent } = await sendVerificationEmail(req.user);
    res.json({ ok: true, sent, retryAt });
  } catch (error) {
    await User.updateOne({ _id: req.user._id, verificationResendAt: retryAt }, { $unset: { verificationResendAt: 1 } });
    throw error;
  }
}

// ---- Forgotten password ----

// Always the same answer, whether or not the address has an account, so this can't be used
// to find out who uses Momento. Accounts that only use Google get a link too: it
// lets them add a password.
export async function forgotPassword(req, res) {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) throw new HttpError(400, 'Enter an email address like name@example.com.');
  const user = await User.findOne({ email });
  if (user) {
    // After the response, so a slow mail server can't reveal (by timing) that the account exists
    setImmediate(() => sendResetEmail(user).catch((err) => console.error(`Reset email to ${email} failed: ${err.message}`)));
  }
  res.json({ ok: true });
}

export async function resetPassword(req, res) {
  const password = readNewPassword(req.body?.password);
  const user = await applyNewPassword(req.body?.token, password);
  if (!user) throw new HttpError(400, 'This reset link has expired or was already used. Ask for a new one.');
  // Taking the account back with a reset also stops any email change someone else started
  await dropEmailChange(user);
  await audit('password.reset', { req, actor: user._id, target: user._id });
  // Logged in here; every older login, on any device, has just stopped working
  await signedIn(res, user);
}

// ---- Google ----

// One account per email: a verified Google email signs into (and links to) an
// existing account with that address instead of creating a second one.
async function socialSignIn(res, { provider, providerId, email, emailVerified, name, avatarUrl, req }) {
  const idField = { google: 'googleId' }[provider];
  let user = await User.findOne({ [idField]: providerId });

  if (!user) {
    if (!email) throw new HttpError(400, 'We need an email address from your account to sign you in.');
    if (!emailVerified) throw new HttpError(400, 'Verify your email with your account provider first, then try again.');
    user = await User.findOne({ email }).select('+passwordHash');
    if (user) {
      // Someone could have signed up with this address and a password before its real owner
      // arrived. The provider just proved ownership, so a password nobody confirmed is dropped.
      // Whoever was logged in to it with that password is logged out too.
      if (!user.emailVerified) {
        user.passwordHash = undefined;
        user.passwordChangedAt = new Date();
      }
      user[idField] = providerId;
      user.emailVerified = true;
    } else {
      // A brand-new account: the same rules as signing up with email, including agreeing to the Terms
      if ((await switches()).signupsPaused) throw new HttpError(503, 'New sign-ups are paused for a little while. Please try again later.', 'paused');
      if (req.body?.acceptTerms !== true) throw new HttpError(400, 'Agree to the Terms and Privacy Policy to create an account.', 'terms-required');
      user = new User({ email, emailVerified: true, [idField]: providerId, ...checkAge(req.body) });
    }
  }
  if (!user.name && name) user.name = name;
  if (!user.avatarUrl && avatarUrl) user.avatarUrl = avatarUrl;
  const isNew = user.isNew;
  await signedIn(res, user, isNew ? 201 : 200);
  if (isNew) await recordConsent(user, req, 'google');
  if (isNew) await audit('account.created', { req, actor: user._id, target: user._id, meta: { via: provider } });
}

// The browser opens Google's popup with a custom button and gets back a one-time code;
// the server swaps it (with the client secret) for an ID token and checks it
const googleClient = config.google.clientId && config.google.clientSecret
  ? new OAuth2Client(config.google.clientId, config.google.clientSecret, 'postmessage')
  : null;

export async function google(req, res) {
  if (!googleClient) throw new HttpError(503, 'Google sign-in isn’t set up on this server yet.');
  const code = String(req.body?.code || '');
  if (!code) throw new HttpError(400, 'Missing Google sign-in code.');
  let payload;
  try {
    const { tokens } = await googleClient.getToken(code);
    const ticket = await googleClient.verifyIdToken({ idToken: tokens.id_token, audience: config.google.clientId });
    payload = ticket.getPayload();
  } catch {
    throw new HttpError(401, 'Google sign-in didn’t go through. Try again.');
  }
  await socialSignIn(res, {
    provider: 'google',
    providerId: payload.sub,
    email: payload.email?.toLowerCase(),
    emailVerified: payload.email_verified === true,
    // Google names can be long: kept to the display-name limit
    name: cleanProviderName(payload.name),
    avatarUrl: payload.picture,
    req,
  });
}

// ---- Google in the phone app ----
//
// Google won't sign in inside an app's own web view, so the app opens this server in the phone's browser:
//   1. GET  /api/auth/google/app/start?challenge=…  The app made a random secret and sends its SHA-256 (base64url).
//      This sends the browser to Google, carrying the challenge in a signed `state`.
//   2. GET  /api/auth/google/app/callback           Google comes back here with a one-time code. The server swaps it
//      for the person's details, keeps them under a one-time ticket, and opens momento://google?ticket=… in the app.
//   3. POST /api/auth/google/app { ticket, verifier } The app proves it made the challenge (SHA-256 of verifier) and is
//      signed in, as with the site's Google sign-in (a new account needs the date of birth: age-required, then the
//      app asks for it and sends the same ticket again).
// The redirect address must be listed in Google Cloud (the OAuth client's Authorized redirect URIs).

const APP_RETURN = 'momento://google';
const APP_TICKET_MINUTES = 10;
const googleAppRedirect = `${config.publicUrl}/api/auth/google/app/callback`;
const googleAppClient = config.google.clientId && config.google.clientSecret
  ? new OAuth2Client(config.google.clientId, config.google.clientSecret, googleAppRedirect)
  : null;
const b64url = (buf) => Buffer.from(buf).toString('base64url');
const digest = (text) => crypto.createHash('sha256').update(text).digest();
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
// What a new account can still be missing, which the app asks for and then sends with the same ticket
const APP_RETRY = new Set(['age-required', 'age-invalid', 'too-young', 'guardian-required', 'terms-required']);
const signState = (body) => b64url(crypto.createHmac('sha256', config.jwtSecret).update('google-app:' + body).digest());
const backToApp = (res, params) => res.redirect(302, `${APP_RETURN}?${new URLSearchParams(params)}`);

export function googleAppStart(req, res) {
  if (!googleAppClient) throw new HttpError(503, 'Google sign-in isn’t set up on this server yet.');
  const challenge = String(req.query?.challenge || '');
  if (!CHALLENGE.test(challenge)) throw new HttpError(400, 'Open Google sign-in from the Momento app.');
  const body = `${challenge}.${Date.now() + APP_TICKET_MINUTES * 60000}`;
  const url = googleAppClient.generateAuthUrl({
    scope: ['openid', 'email', 'profile'], state: `${body}.${signState(body)}`, prompt: 'select_account', access_type: 'online',
  });
  res.set('Cache-Control', 'no-store').redirect(302, url);
}

export async function googleAppCallback(req, res) {
  res.set('Cache-Control', 'no-store');
  const [challenge, until, mac] = String(req.query?.state || '').split('.');
  const body = `${challenge}.${until}`;
  const good = CHALLENGE.test(challenge || '') && mac && mac.length === 43
    && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(signState(body))) && Number(until) > Date.now();
  if (!good || !googleAppClient) return backToApp(res, { error: 'failed' });
  if (req.query?.error || !req.query?.code) return backToApp(res, { error: 'cancelled' });
  let payload;
  try {
    const { tokens } = await googleAppClient.getToken(String(req.query.code));
    payload = (await googleAppClient.verifyIdToken({ idToken: tokens.id_token, audience: config.google.clientId })).getPayload();
  } catch {
    return backToApp(res, { error: 'failed' });
  }
  const ticket = b64url(crypto.randomBytes(32));
  await GoogleAppTicket.create({
    ticketHash: digest(ticket).toString('hex'), challenge, sub: payload.sub,
    email: payload.email?.toLowerCase(), emailVerified: payload.email_verified === true, name: payload.name, picture: payload.picture,
    expiresAt: new Date(Date.now() + APP_TICKET_MINUTES * 60000),
  });
  backToApp(res, { ticket });
}

export async function googleApp(req, res) {
  const ticket = String(req.body?.ticket || '');
  const verifier = String(req.body?.verifier || '');
  const gone = () => new HttpError(401, 'Google sign-in timed out. Try again.', 'google-expired');
  if (!ticket || !verifier) throw gone();
  const row = await GoogleAppTicket.findOne({ ticketHash: digest(ticket).toString('hex') });
  if (!row || row.expiresAt < new Date()) throw gone();
  if (!crypto.timingSafeEqual(digest(b64url(digest(verifier))), digest(row.challenge))) {
    row.misses += 1;
    if (row.misses >= 5) await row.deleteOne(); else await row.save();
    throw gone();
  }
  // Claimed in one step, so a ticket can't be used twice at once. When a new account still needs something the app
  // can ask for (the date of birth, a guardian's OK), the ticket is put back so it can send it and try again.
  const claimed = await GoogleAppTicket.findOneAndDelete({ _id: row._id });
  if (!claimed) throw gone();
  try {
    await socialSignIn(res, {
      provider: 'google',
      providerId: row.sub,
      email: row.email,
      emailVerified: row.emailVerified === true,
      name: cleanProviderName(row.name),
      avatarUrl: row.picture,
      req,
    });
  } catch (error) {
    if (APP_RETRY.has(error?.code)) await GoogleAppTicket.create(claimed.toObject());
    throw error;
  }
}
