import mongoose from 'mongoose';

// Unexpected server errors (the "Something went wrong" answers), kept for 14 days so a person's reference code
// (shown on the error, X-Request-Id) can be looked up without searching the server's log. No request bodies, no
// query strings and no personal details: the route, the error and where it happened.
const schema = new mongoose.Schema({
  at: { type: Date, default: Date.now, expires: 14 * 86400 },
  requestId: { type: String, index: true },
  route: String,
  status: Number,
  message: String,
  stack: String,
}, { versionKey: false });

export const ErrorLog = mongoose.model('ErrorLog', schema);
