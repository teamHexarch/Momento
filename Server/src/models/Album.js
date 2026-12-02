import mongoose from 'mongoose';

const albumSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  // The day of the event, as YYYY-MM-DD (the client shows it without a time zone)
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  place: { type: String, trim: true, maxlength: 120, default: '' },
  // The venue picked on the map (a Google Maps place), shown with the album
  venue: {
    placeId: { type: String, maxlength: 300 },
    address: { type: String, trim: true, maxlength: 300 },
  },
  // When the event runs (absolute times; the host's browser turns their local times into these).
  // Albums made before event times existed have neither and keep the day-based rules.
  startsAt: Date,
  endsAt: Date,
  // Guests can add photos from this many minutes before startsAt until endsAt
  uploadLeadMin: { type: Number, min: 0, max: 1440, default: 0 },
  // Set when the Events form creates an event and shares it with a friend group.
  eventUploadWindow: Boolean,
  // 'album': just photos (no time or place; photos can be added any time; joined with the code or link).
  // 'event': times, a venue and a sharing zone. Albums made before this field existed have neither.
  kind: { type: String, enum: ['album', 'event'] },
  // Join code, stored without the dash: K7Q48DM is shown as K7Q-48DM
  code: { type: String, required: true, unique: true },
  host: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  // The friend group it's shared with, if any: everyone in the group can see it and add photos
  group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', index: true },
  // Sharing zone: the venue and a radius (1 to 10 km for new albums). When locationRequired is on,
  // a guest joining must be within radiusM (plus their fix's accuracy) or wait for the host's
  // approval. Members can add photos from anywhere while uploads are open.
  zone: {
    lat: Number,
    lng: Number,
    radiusM: { type: Number, min: 10, max: 10000 },
  },
  // Who can join: 'invite' (the code, link or QR code) or 'public' (also listed on the Events map,
  // where anyone inside the zone can join)
  visibility: { type: String, enum: ['invite', 'public'], default: 'invite' },
  joiningOpen: { type: Boolean, default: true },
  joinDeadline: Date,
  locationRequired: { type: Boolean, default: true },
  requests: [{ _id: false, user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    status: { type: String, enum: ['pending', 'approving', 'declined'] }, name: String, at: { type: Date, default: Date.now } }],
  // When the "closes soon" email went out (once per album)
  closingNoticeAt: { type: Date, default: null },
  // When someone in it last opened it, and the warnings sent before an unused album is deleted (services/retention.js)
  lastVisitedAt: Date,
  retentionWarned1: Date,
  retentionWarned2: Date,
  // When its host was asked "How did it go?" the day after (services/betaMetrics.js), so it's only asked once
  feedbackAskedAt: { type: Date, default: null },
  // The host's own cover picture (see services/coverService.js), and whether it stays the cover once the
  // event starts (otherwise the most loved photo takes over)
  cover: { key: String, thumbKey: String, token: String, at: Date },
  keepHostCover: { type: Boolean, default: false },
  // The host can turn photo comments off for this album (on by default)
  allowComments: { type: Boolean, default: true },
  // Event games (routes/gameRoutes.js): the host chooses when making the event, and can change it in the album's
  // settings. Unset (events made before the choice existed) counts as on. Plain albums never have games.
  games: Boolean,
  // Upload caps the host can change: photos per guest (the host has no per-person cap) and for the whole album
  uploadLimits: {
    perGuest: { type: Number, min: 1, max: 1000, default: 150 },
    total: { type: Number, min: 1, max: 10000, default: 1500 },
  },
  // When a host last emailed guests who haven't added photos (one reminder a day per album)
  lastReminderAt: Date,
  // Where photos are kept. Only 'momento' (this server's disk) exists so far.
  destination: { type: String, enum: ['momento', 'google-drive', 'dropbox', 'onedrive'], default: 'momento' },
}, { timestamps: true });

// The Events map looks public albums up by where their zone is
albumSchema.index({ visibility: 1, 'zone.lat': 1, 'zone.lng': 1 });

albumSchema.virtual('displayCode').get(function () {
  return `${this.code.slice(0, 3)}-${this.code.slice(3)}`;
});

export const Album = mongoose.model('Album', albumSchema);
