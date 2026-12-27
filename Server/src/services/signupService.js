// Signing up with an email and password, without telling anyone which emails have an account (audit L2).
//   1. POST /api/auth/signup          always the same answer: "we sent you an email". A new address gets a 6-digit code;
//                                     one that has an account gets "you already have an account" instead
//   2. POST /api/auth/signup/confirm  { signupToken, code }: makes the account, confirmed, and logs in
//      POST /api/auth/signup/resend   { signupToken }: another email
// A code typed into the page that signed up, not a link: a link would let a stranger who signs up with your address have
// you confirm an account with their password in it.
import crypto from 'node:crypto';
import { ipKeyGenerator } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { config } from '../config/env.js';
import { User } from '../models/User.js';
import { PendingSignup } from '../models/PendingSignup.js';
import { HttpError } from '../utils/httpError.js';
import { countHit, hashKey } from '../utils/dbLimit.js';
import { sendEmail, isEmailConfigured } from './emailService.js';
import { suppressedFor } from './emailSuppression.js';
import { signupCodeHtml, alreadyRegisteredHtml } from './emailTemplates.js';

const CODE_MINUTES = 30, MAX_TRIES = 5, KEEP_MS = 86400000, RESEND_MS = 60000;
const PER_HOUR = 5, PER_DAY = 10;   // emails to one address, from anywhere
const MINE_PER_HOUR = 3, MINE_PER_DAY = 6;   // ...and from one place, so a stranger can't use them all up (audit BE-09)
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const newToken = () => crypto.randomBytes(32).toString('base64url');
const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const hashCode = (id, code) => sha256(`${id}:${code}`);
const started = () => new HttpError(400, 'This sign-up has expired. Start again.', 'signup-expired');

// Each of these is a real email, so one address only gets so many (whether or not it has an account)
async function countEmail(email, ip) {
  const who = hashKey(email);
  const tooMany = () => new HttpError(429, 'We’ve sent several emails to this address already. Look in your inbox and spam folder, or try again later.', 'signup-emails');
  if (ip) {
    const here = `${who}:${hashKey(ipKeyGenerator(ip))}`;
    if ((await countHit(`signup-hour-here:${here}`, 3600000)).hits > MINE_PER_HOUR) throw tooMany();
    if ((await countHit(`signup-day-here:${here}`, 86400000)).hits > MINE_PER_DAY) throw tooMany();
  }
  const hour = await countHit(`signup-hour:${who}`, 3600000);
  const day = await countHit(`signup-day:${who}`, 86400000);
  if (hour.hits > PER_HOUR || day.hits > PER_DAY) throw tooMany();
}

// Sent after the response, so neither a slow mail server nor how long it takes says anything about the address
function sendMail(row, code) {
  (async () => {
    if (await User.exists({ email: row.email })) return sendTakenEmail(row.email);
    if (!isEmailConfigured() && !config.isProduction) return console.log(`[email not set up] Sign-up code for ${row.email}: ${code}`);
    await sendEmail({ to: row.email, subject: 'Your Momento sign-up code', html: signupCodeHtml(row, code, CODE_MINUTES) });
  })().catch((err) => console.error(`Sign-up email to ${row.email} failed: ${err.message}`));
}

// "You already have an account": instead of a code, or when another account asks to move to this address
export async function sendTakenEmail(email) {
  const user = await User.findOne({ email }, 'name');
  await sendEmail({ to: email, subject: 'You already have a Momento account', html: alreadyRegisteredHtml(user, `${config.frontendUrl}/?login=1`) });
}

const answer = (row, token) => ({ pending: true, signupToken: token, email: row.email, minutes: CODE_MINUTES });

export async function startSignup({ email, name, password, age, joinCode, accepted, ip }) {
  await countEmail(email, ip);
  // (a spam complaint isn't mentioned: it would tell a stranger that someone here uses Momento)
  if (await suppressedFor(email) === 'bounce') throw new HttpError(422, 'Emails to this address come back to us. Check how it’s written, or use another one.', 'email-bounced');
  const passwordHash = await bcrypt.hash(password, 12);
  const token = newToken(), code = newCode(), now = Date.now();
  const row = new PendingSignup({ tokenHash: sha256(token), email, name, passwordHash, age, joinCode, accepted,
    codeExpiresAt: new Date(now + CODE_MINUTES * 60000), sentAt: new Date(now), expiresAt: new Date(now + KEEP_MS) });
  row.codeHash = hashCode(row.id, code);
  await row.save();
  sendMail(row, code);
  return answer(row, token);
}

const byToken = (token) => (typeof token === 'string' && token.length >= 20 && token.length <= 100
  ? { tokenHash: sha256(token), expiresAt: { $gt: new Date() } } : null);

export async function resendSignup(token, ip) {
  const filter = byToken(token), now = Date.now();
  const row = filter && await PendingSignup.findOne(filter);
  if (!row) throw started();
  if (now - row.sentAt < RESEND_MS) throw new HttpError(429, 'Wait a minute before asking for another email.', 'signup-wait', { retryAt: new Date(row.sentAt.getTime() + RESEND_MS) });
  await countEmail(row.email, ip);
  const code = newCode();
  // (only if nobody asked at the same moment)
  const claimed = await PendingSignup.updateOne({ _id: row._id, sentAt: row.sentAt }, { $set: {
    codeHash: hashCode(row.id, code), codeExpiresAt: new Date(now + CODE_MINUTES * 60000), sentAt: new Date(now), tries: 0 } });
  if (claimed.modifiedCount) sendMail(row, code);
  return { ok: true, email: row.email, minutes: CODE_MINUTES };
}

// The right code: { user, joinCode, accepted }. An address that has an account can't get here: it was never sent a code,
// and a lucky guess ends as "wrong code" like any other.
export async function confirmSignup(token, typed) {
  const filter = byToken(token), code = String(typed ?? '').replace(/\D/g, '');
  if (!filter) throw started();
  if (code.length !== 6) throw new HttpError(400, 'Enter the 6-digit code from the email.', 'bad-code');
  // Counted before comparing, in one step, so many guesses sent at the same moment can't get past the limit
  const row = await PendingSignup.findOneAndUpdate({ ...filter, codeExpiresAt: { $gt: new Date() }, tries: { $lt: MAX_TRIES } },
    { $inc: { tries: 1 } }, { returnDocument: 'after' });
  if (!row) {
    if (!await PendingSignup.exists(filter)) throw started();
    throw new HttpError(400, 'This code has expired. Send a new one.', 'code-expired');
  }
  const wrong = () => (row.tries < MAX_TRIES ? new HttpError(400, 'That code isn’t right. Check the email and try again.', 'bad-code')
    : new HttpError(400, 'Too many wrong codes. Send a new one.', 'code-expired'));
  if (!crypto.timingSafeEqual(Buffer.from(hashCode(row.id, code)), Buffer.from(row.codeHash))) throw wrong();
  // Used up in one step, so two requests at once can't both make the account
  if (!await PendingSignup.findOneAndDelete({ _id: row._id, codeHash: row.codeHash })) throw started();
  let user;
  try { user = await User.create({ name: row.name, email: row.email, passwordHash: row.passwordHash, emailVerified: true, ...row.age }); }
  catch (err) { if (err.code === 11000) throw wrong(); throw err; }
  await PendingSignup.deleteMany({ email: row.email });
  return { user, joinCode: row.joinCode, accepted: row.accepted };
}

// Logging in before the code was typed (the page was closed, say): with the password from a waiting sign-up, a fresh
// token to finish it with; otherwise null. Rows exist for addresses with an account too, so this gives nothing away.
export async function waitingSignup(email, password) {
  const rows = await PendingSignup.find({ email, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).limit(3);
  for (const row of rows) {
    if (!await bcrypt.compare(password, row.passwordHash)) continue;
    const token = newToken();
    await PendingSignup.updateOne({ _id: row._id }, { $set: { tokenHash: sha256(token) } });
    return answer(row, token);
  }
  return null;
}
