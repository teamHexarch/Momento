// Addresses Momento doesn't email any more (W-09): Amazon SES said an email to them bounced for good (the mailbox doesn't
// exist), or its reader marked one as spam. Sending to them again would hurt how all of Momento's email is delivered.
// services/emailService.js looks here before every email; routes/emailEventRoutes.js adds to it.
// Only a fingerprint of the address is kept, never the address. Taking one off: scripts/unsuppressEmail.js
import crypto from 'node:crypto';
import mongoose from 'mongoose';

const BOUNCE_DAYS = 365;   // (the mailbox may exist again one day; a complaint has no end)

const schema = new mongoose.Schema({
  _id: String,   // addressId() of the address
  reason: { type: String, enum: ['bounce', 'complaint'], required: true },
  at: { type: Date, default: Date.now },
  expiresAt: Date,
}, { versionKey: false });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const EmailSuppression = mongoose.models.EmailSuppression || mongoose.model('EmailSuppression', schema);

// "Ann <Ann@Example.com>" and " ann@example.com " are the same address. null when it isn't one
const plain = (value) => {
  const s = String(value ?? '').trim(), address = (/<([^<>]+)>$/.exec(s)?.[1] ?? s).trim().toLowerCase();
  return address.length <= 320 && /^[^\s@<>]+@[^\s@<>]+$/.test(address) ? address : null;
};
export const addressId = (value) => {
  const address = plain(value);
  return address && crypto.createHash('sha256').update(`momento-email:${address}`).digest('hex');
};

export async function suppress(value, reason, now = new Date()) {
  const _id = addressId(value);
  if (!_id) return false;
  if (reason === 'complaint') {
    await EmailSuppression.updateOne({ _id }, { $set: { reason, at: now }, $unset: { expiresAt: 1 } }, { upsert: true });
    return true;
  }
  // (a complaint already there stays: the second row with this _id is refused by the database)
  try {
    await EmailSuppression.updateOne({ _id, reason: 'bounce' }, { $set: { at: now, expiresAt: new Date(now.getTime() + BOUNCE_DAYS * 86400000) } }, { upsert: true });
  } catch (err) { if (err.code !== 11000) throw err; }
  return true;
}

export async function unsuppress(value) {
  const _id = addressId(value);
  return !!_id && (await EmailSuppression.deleteOne({ _id })).deletedCount === 1;
}

// Why this address isn't emailed: 'bounce', 'complaint' or null
export async function suppressedFor(value) {
  const _id = addressId(value);
  if (!_id) return null;
  return (await EmailSuppression.findOne({ _id, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }, 'reason').lean())?.reason ?? null;
}

// The addresses that may be emailed. When the database can't answer, all of them: the emails that say so to the team must
// still go out, and SES keeps a list of its own
export async function deliverable(addresses) {
  if (mongoose.connection.readyState !== 1) return addresses;
  try {
    const why = await Promise.all(addresses.map(suppressedFor));
    return addresses.filter((_, i) => !why[i]);
  } catch (err) {
    console.error(`Do-not-email list not read: ${err.message}`);
    return addresses;
  }
}

// What an SES message says (sent through SNS): adds the addresses it names, and returns how many. Temporary bounces (a full
// mailbox) and "not spam" don't count. Both ways SES can be set up to say it are read (notificationType, eventType)
const MAX_RECIPIENTS = 100;
export async function takeSesEvent(message) {
  let e;
  try { e = JSON.parse(message); } catch { return 0; }
  const type = e?.notificationType ?? e?.eventType;
  const [reason, list] = type === 'Bounce' && e.bounce?.bounceType === 'Permanent' ? ['bounce', e.bounce.bouncedRecipients]
    : type === 'Complaint' && e.complaint?.complaintFeedbackType !== 'not-spam' ? ['complaint', e.complaint?.complainedRecipients] : [];
  if (!Array.isArray(list)) return 0;
  let added = 0;
  for (const r of list.slice(0, MAX_RECIPIENTS)) if (typeof r?.emailAddress === 'string' && await suppress(r.emailAddress, reason)) added++;
  if (added) console.log(`Email: ${added} address${added === 1 ? '' : 'es'} won't be emailed again (${reason})`);
  return added;
}
