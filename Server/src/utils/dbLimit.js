// Limits that survive a restart (audit L3): counts kept in the database (models/RateCount.js).
//   dbStore('name')            the `store` of an express-rate-limit limit; every limit needs a name of its own
//   countHit(id, windowMs)     adds one and returns { hits, resetAt }; counted in one step, so requests sent at the
//                              same moment can't slip past
// Emails and IP addresses are never stored, only hashKey() of them.
import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { RateCount } from '../models/RateCount.js';

export const hashKey = (value) => crypto.createHmac('sha256', config.jwtSecret).update(`momento-limit:${value}`).digest('hex').slice(0, 40);

export async function countHit(id, windowMs) {
  const now = new Date(), live = { $gt: ['$resetAt', now] };
  const add = () => RateCount.findOneAndUpdate({ _id: id }, [{ $set: {
    hits: { $cond: [live, { $add: ['$hits', 1] }, 1] },
    resetAt: { $cond: [live, '$resetAt', new Date(now.getTime() + windowMs)] },
  } }], { upsert: true, returnDocument: 'after', updatePipeline: true }).lean();
  // (two first requests at once can both try to make the row: the second then adds to it)
  try { return await add(); } catch (err) { if (err.code !== 11000) throw err; return add(); }
}
export const uncountHit = (id) => RateCount.updateOne({ _id: id, hits: { $gt: 0 } }, { $inc: { hits: -1 } });

export function dbStore(name) {
  const prefix = `${name}:`, id = (key) => prefix + hashKey(key);
  let windowMs = 60000;
  return {
    prefix,
    localKeys: false,
    init(options) { windowMs = options.windowMs; },
    async get(key) {
      const row = await RateCount.findOne({ _id: id(key), resetAt: { $gt: new Date() } }).lean();
      return row ? { totalHits: row.hits, resetTime: row.resetAt } : undefined;
    },
    async increment(key) { const row = await countHit(id(key), windowMs); return { totalHits: row.hits, resetTime: row.resetAt }; },
    async decrement(key) { await uncountHit(id(key)); },
    async resetKey(key) { await RateCount.deleteOne({ _id: id(key) }); },
  };
}
