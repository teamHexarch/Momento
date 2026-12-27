import express, { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { config } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';
import { readSnsMessage, confirmSubscription, SnsError } from '../services/snsMessages.js';
import { takeSesEvent } from '../services/emailSuppression.js';

// POST /api/email/events: Amazon SES says, through an SNS topic, that an email bounced or was marked as spam (W-09).
// Off (404) until SES_SNS_TOPIC_ARNS names the topic. No login: each message is proven by Amazon's signature
// (services/snsMessages.js). SNS sends it as text, 256 KB at most. Setting it up: README, "Bounced emails".
export const emailEventRoutes = Router();

const switchedOn = (req, res, next) => next(config.email.snsTopics.length ? undefined : new HttpError(404, 'Not found.'));
// (SNS waits and sends again after a 429)
const limit = rateLimit({ windowMs: 10 * 60000, limit: 300, keyGenerator: (req) => `ip:${ipKeyGenerator(req.ip)}`, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many requests.' } });

emailEventRoutes.post('/events', switchedOn, limit, express.text({ type: 'text/plain', limit: '256kb' }), async (req, res) => {
  try {
    if (typeof req.body !== 'string') throw new SnsError(400, 'not text');
    const m = await readSnsMessage(req.body);
    if (m.Type === 'SubscriptionConfirmation') { await confirmSubscription(m); console.log('Email events: the subscription is confirmed'); }
    else if (m.Type === 'UnsubscribeConfirmation') console.warn('Email events: the subscription was removed at Amazon, so bounces are no longer heard about');
    else await takeSesEvent(m.Message);
  } catch (err) {
    if (!(err instanceof SnsError)) throw err;
    console.warn(`Email event refused (${err.status}): ${err.message}`);
    throw new HttpError(err.status, 'Not accepted.');
  }
  res.json({ ok: true });
});
