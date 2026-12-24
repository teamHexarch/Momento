import mongoose from 'mongoose';

// A reported photo someone deleted before staff decided (services/heldPhotos.js, security audit H3). To everyone outside
// the staff it is gone: this is a separate collection, so no album, bin, download or export ever finds it. Its files stay
// where they were until staff take it down, hold it for the police or dismiss the reports; each of those removes it from
// here. Who added it and where is copied in, because the account or album may be deleted too.
const heldPhotoSchema = new mongoose.Schema({
  // (_id is the photo's own id, so its reports still point at it)
  album: mongoose.Schema.Types.ObjectId,
  albumName: String,
  albumCode: String,
  uploader: mongoose.Schema.Types.ObjectId,
  uploaderName: String,
  uploaderEmail: String,
  storageKey: { type: String, required: true },
  thumbnailKey: String,
  originalName: String,
  mimeType: String,
  size: Number,
  hash: { type: String, index: true },
  createdAt: Date,   // when it was uploaded
  heldAt: { type: Date, default: Date.now },
}, { versionKey: false });

export const HeldPhoto = mongoose.model('HeldPhoto', heldPhotoSchema);
