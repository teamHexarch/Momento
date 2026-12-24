import mongoose from 'mongoose';

// What each account has sent today, for the 5 GB a day limit (middleware/uploadBudget.js). One row per upload through
// the server, and one per photo for direct uploads, written before anything is sent, so photos that are never
// processed, still being checked, declined or deleted count too. Rows delete themselves after 25 hours, and go with
// the account.
const uploadChargeSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, required: true },
  bytes: { type: Number, required: true },
  at: { type: Date, required: true },
  // Direct uploads only: the place in storage the link was made for, and the photo it's for. Until that photo is
  // processed (used), asking for the same one again gives a new link to the same place and counts nothing more.
  key: String,
  album: mongoose.Schema.Types.ObjectId,
  hash: String,
  used: Boolean,
}, { versionKey: false });

uploadChargeSchema.index({ user: 1, at: 1 });
uploadChargeSchema.index({ key: 1 }, { sparse: true });
uploadChargeSchema.index({ at: 1 }, { expireAfterSeconds: 25 * 3600 });

export const UploadCharge = mongoose.model('UploadCharge', uploadChargeSchema);
