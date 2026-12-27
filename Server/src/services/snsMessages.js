// Messages Amazon SNS posts to this server (routes/emailEventRoutes.js), and proof that they really come from Amazon (W-09).
// A message counts only when all of this is true:
//   - it's for one of our own topics, by its full name (SES_SNS_TOPIC_ARNS), which includes our AWS account number
//   - its certificate is at https://sns.<that topic's region>.amazonaws.com/SimpleNotificationService-<letters>.pem, exactly
//   - the signature fits every field, with SHA-256 (SignatureVersion 2: a setting of the topic, see README)
//   - it was sent in the last two hours (Amazon tries for an hour at most), so an old one can't be sent in again
// https://docs.aws.amazon.com/sns/latest/dg/sns-verify-signature-of-message.html
import crypto from 'node:crypto';
import { config } from '../config/env.js';

const MAX_AGE_MS = 2 * 3600000, EARLY_MS = 15 * 60000;
const SIGNED = {
  Notification: ['Message', 'MessageId', 'Subject', 'Timestamp', 'TopicArn', 'Type'],
  SubscriptionConfirmation: ['Message', 'MessageId', 'SubscribeURL', 'Timestamp', 'Token', 'TopicArn', 'Type'],
  UnsubscribeConfirmation: ['Message', 'MessageId', 'SubscribeURL', 'Timestamp', 'Token', 'TopicArn', 'Type'],
};

// Something is wrong with the message (status 400 or 403), or Amazon couldn't be reached (503: Amazon sends it again)
export class SnsError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Fetches a small text from Amazon. Tests pass a stand-in (useFetcher)
async function fromAmazon(url) {
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Amazon answered ${res.status}`);
  const text = await res.text();
  if (text.length > 20000) throw new Error('Amazon’s answer is too long');
  return text;
}
let fetcher = fromAmazon;
export const useFetcher = (fn) => { fetcher = fn || fromAmazon; certs.clear(); };

const hostOf = (topic) => `sns.${topic.split(':')[3]}.amazonaws.com`;
// The address, only when it's written exactly as Amazon writes it: https, that host, no name, port, query or #
function certificateAddress(value, topic) {
  const start = `https://${hostOf(topic)}/SimpleNotificationService-`;
  return typeof value === 'string' && value.startsWith(start) && /^[0-9a-f]{16,64}\.pem$/.test(value.slice(start.length)) ? value : null;
}

const certs = new Map();   // address → public key (Amazon uses one for months)
async function publicKey(url) {
  if (certs.has(url)) return certs.get(url);
  let cert;
  try { cert = new crypto.X509Certificate(await fetcher(url)); } catch (err) { throw new SnsError(503, `the certificate couldn't be read: ${err.message}`); }
  const now = Date.now();
  if (now < Date.parse(cert.validFrom) || now > Date.parse(cert.validTo)) throw new SnsError(403, 'the certificate is out of date');
  if (certs.size >= 10) certs.clear();
  certs.set(url, cert.publicKey);
  return cert.publicKey;
}

// The message in this request's text, checked. Throws SnsError
export async function readSnsMessage(text) {
  let m;
  try { m = JSON.parse(text); } catch { throw new SnsError(400, 'not JSON'); }
  const fields = m && !Array.isArray(m) && Object.hasOwn(SIGNED, m.Type) && SIGNED[m.Type];
  if (!fields || !fields.every((f) => typeof m[f] === 'string' || (f === 'Subject' && m[f] == null))) throw new SnsError(400, 'not an SNS message');
  if (!config.email.snsTopics.includes(m.TopicArn)) throw new SnsError(403, 'not one of our topics');
  const age = Date.now() - Date.parse(m.Timestamp);
  if (!(age < MAX_AGE_MS && age > -EARLY_MS)) throw new SnsError(403, 'too old');
  if (m.SignatureVersion !== '2') throw new SnsError(403, 'the topic signs with SHA-1: set its SignatureVersion to 2 (README)');
  const url = certificateAddress(m.SigningCertURL, m.TopicArn);
  if (!url || typeof m.Signature !== 'string') throw new SnsError(403, 'not signed by Amazon');
  const signed = fields.filter((f) => m[f] != null).map((f) => `${f}\n${m[f]}\n`).join('');
  if (!crypto.verify('sha256', Buffer.from(signed), await publicKey(url), Buffer.from(m.Signature, 'base64'))) throw new SnsError(403, 'the signature is wrong');
  return m;
}

// Says yes to a new subscription of one of our topics, by opening the link in the (checked) message: only ever Amazon's own
// "confirm this subscription" for that topic and token
export async function confirmSubscription(m) {
  let url;
  try { url = new URL(m.SubscribeURL); } catch { throw new SnsError(403, 'a wrong confirmation link'); }
  const q = url.searchParams;
  if (url.origin !== `https://${hostOf(m.TopicArn)}` || url.username || url.password || url.pathname !== '/' || url.hash ||
      q.getAll('Action').join() !== 'ConfirmSubscription' || q.getAll('TopicArn').join() !== m.TopicArn || q.getAll('Token').join() !== m.Token) {
    throw new SnsError(403, 'a wrong confirmation link');
  }
  try { await fetcher(m.SubscribeURL); } catch (err) { throw new SnsError(503, `the subscription couldn't be confirmed: ${err.message}`); }
}
