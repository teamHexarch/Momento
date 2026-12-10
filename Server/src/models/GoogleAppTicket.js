import mongoose from 'mongoose';

// "Continue with Google" in the phone app (controllers/authController.js, googleApp*). Google's page runs in the
// phone's browser and comes back to this server, which checks the person and hands the app a one-time ticket through
// the momento:// link. The ticket only works together with the secret the app made before opening the browser (its
// SHA-256, `challenge`, came with the start), so a ticket caught by another app on the way is no use to it.
// Only a SHA-256 of the ticket is stored. Rows go after 10 minutes, or once the app has signed in with them.
const googleAppTicketSchema = new mongoose.Schema({
  ticketHash: { type: String, required: true, unique: true },
  challenge: { type: String, required: true },
  // What Google said about the person
  sub: { type: String, required: true },
  email: String,
  emailVerified: Boolean,
  name: String,
  picture: String,
  // wrong secrets tried with this ticket; it is dropped after 5
  misses: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

export const GoogleAppTicket = mongoose.model('GoogleAppTicket', googleAppTicketSchema);
