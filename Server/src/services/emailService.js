import { config } from '../config/env.js';
import * as ses from './email/sesEmail.js';
import { deliverable } from './emailSuppression.js';

export { EmailError } from './email/emailError.js';
import { EmailError } from './email/emailError.js';

// Momento's emails go through Amazon SES (EMAIL_FROM plus the AWS keys). Everything else just calls
// sendEmail(). Without those settings (e.g. on this PC), emails are printed instead of sent.
const driver = ses.isConfigured() ? ses : null;

export const isEmailConfigured = () => Boolean(driver);
export const emailProviderName = driver?.name || 'none';
// The address emails come from, for logs and test messages
export const emailFrom = config.email.from;

/**
 * Sends one email. `to` is an address or a list of them; `html` is the body.
 * Replies go to EMAIL_REPLY_TO unless replyTo says otherwise.
 * Addresses that bounced or complained are left out (services/emailSuppression.js); with none left, nothing is sent.
 * Throws EmailError with a readable reason when SES refuses.
 */
// unsubscribe: the one-click unsubscribe link (added as List-Unsubscribe headers, so mail apps show it)
// headers: extra email headers as [{ Name, Value }] (services/teamMail.js adds List-Id)
export async function sendEmail({ to, subject, html, replyTo = config.email.replyTo, unsubscribe, headers }) {
  const asked = [].concat(to).filter(Boolean);
  if (!asked.length) throw new EmailError('No recipient given.');
  to = await deliverable(asked);
  if (to.length < asked.length) console.warn(`Not emailed: ${asked.length - to.length} address(es) that bounced or complained before | Subject: ${subject}`);
  if (!to.length) return;
  if (!driver) {
    // Locally, with no AWS settings, emails are printed instead so every feature can still be tried
    if (!config.isProduction) {
      console.log(`[email not set up] To: ${to.join(', ')} | Subject: ${subject}${replyTo ? ` | Reply-To: ${replyTo}` : ''}`);
      return;
    }
    throw new EmailError('Email isn’t set up: set EMAIL_FROM, AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY.');
  }
  await driver.send({ to, subject, html, replyTo, unsubscribe, headers });
}
