// Wrong passwords (audit L1, L2). Five in 15 minutes from one address (IP) stop that address for that account until the
// 15 minutes are up; other addresses aren't affected, so a stranger can't lock the owner out. Thirty from everywhere
// together stop all of them, so a password can't be guessed by spreading tries over many addresses. (One address adds
// at most five to that, so it takes at least six.) An address that logged in to the account in the last 30 days isn't
// stopped by the thirty, only by its own five: strangers can't keep the owner out of where they normally log in (BE-09).
// Counted by email, whether or not it has an account, so the answers don't tell which emails do. A right password
// starts the count again for that address; resetting the password clears everything.
import { ipKeyGenerator } from 'express-rate-limit';
import { RateCount } from '../models/RateCount.js';
import { HttpError } from '../utils/httpError.js';
import { countHit, uncountHit, hashKey } from '../utils/dbLimit.js';

const WINDOW_MS = 15 * 60000, PER_ADDRESS = 5, EVERYWHERE = 30, KNOWN_MS = 30 * 86400000;
// Password checks by someone already signed in (deleting the account, say) are counted under this instead of the email
export const signedInKey = (user) => `signed-in:${user.id}`;
const locked = (until) => new HttpError(429,
  `Too many wrong passwords. Try again in ${Math.max(1, Math.ceil((until - Date.now()) / 60000))} minutes, or reset your password.`, 'locked');

// Counts this try before the password is looked at; refuses (429) when there have been too many
export async function countTry(email, ip) {
  const account = hashKey(email), here = `login:${account}:${hashKey(ipKeyGenerator(ip))}`, all = `login-all:${account}`,
    known = `login-known:${account}:${hashKey(ipKeyGenerator(ip))}`;
  const mine = await countHit(here, WINDOW_MS);
  if (mine.hits > PER_ADDRESS) throw locked(mine.resetAt);
  const total = await countHit(all, WINDOW_MS);
  const stopped = total.hits >= EVERYWHERE && !await RateCount.exists({ _id: known, resetAt: { $gt: new Date() } });
  if (stopped && total.hits > EVERYWHERE) throw locked(total.resetAt);
  return {
    // The error when this wrong password was the last one allowed, otherwise null
    lastTry: () => (mine.hits >= PER_ADDRESS ? locked(mine.resetAt) : stopped ? locked(total.resetAt) : null),
    right: () => Promise.all([RateCount.deleteOne({ _id: here }), uncountHit(all),
      RateCount.updateOne({ _id: known }, { $set: { hits: 1, resetAt: new Date(Date.now() + KNOWN_MS) } }, { upsert: true })]),
  };
}

export async function clearTries(email) {
  const account = hashKey(email);
  await RateCount.deleteMany({ $or: [{ _id: `login-all:${account}` }, { _id: { $regex: `^login:${account}:` } }] });
}
