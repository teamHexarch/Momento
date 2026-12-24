import mongoose from 'mongoose';

// The counts behind the limits that protect logins and codes (utils/dbLimit.js): one row per limit and visitor, with
// the visitor only as a hash. In the database rather than in memory, so restarting the server doesn't forget them.
// Rows delete themselves once their time is up.
const rateCountSchema = new mongoose.Schema({
  _id: String,
  hits: Number,
  resetAt: { type: Date, index: { expires: 0 } },
}, { versionKey: false });

export const RateCount = mongoose.model('RateCount', rateCountSchema);
