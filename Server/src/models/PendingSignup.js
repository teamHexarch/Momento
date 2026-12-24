import mongoose from 'mongoose';

// A sign-up waiting for the 6-digit code from its email (services/signupService.js, audit L2). There is no account yet:
// it's made, already confirmed, when the right code comes back. Every sign-up gets a row, also for an address that has an
// account (its email then says so instead of giving a code), so nothing here or in the answers tells the two apart.
// Rows go after a day.
const pendingSignupSchema = new mongoose.Schema({
  // SHA-256 of the token the browser that signed up holds; the code only works together with it
  tokenHash: { type: String, required: true, unique: true },
  email: { type: String, required: true, index: true },
  name: { type: String, required: true },
  passwordHash: { type: String, required: true },
  // From the age check (never the birth date): isMinor, ageConfirmedAt, guardianConfirmedAt
  age: { type: mongoose.Schema.Types.Mixed },
  // The album code from the invite link they came through
  joinCode: String,
  // The Terms and Privacy Policy versions they agreed to
  accepted: { _id: false, tos: String, privacy: String },
  codeHash: { type: String, required: true },
  codeExpiresAt: { type: Date, required: true },
  tries: { type: Number, default: 0 },
  sentAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { versionKey: false });

export const PendingSignup = mongoose.model('PendingSignup', pendingSignupSchema);
