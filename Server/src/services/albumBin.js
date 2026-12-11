// Which albums are in the bin, for the photo routes: a photo of a binned album answers 404 to everyone (its album
// can't be opened either: models/Album.js leaves binned albums out of every lookup). Looking that up on every photo
// would be a database read per picture, so the list of binned album ids is read at most once a minute, and changed
// here at once whenever an album goes into the bin or comes out.
import { Album } from '../models/Album.js';

let binned = new Set(), readAt = 0;
export async function inBin(albumId) {
  if (Date.now() - readAt > 60000) {
    const rows = await Album.find({ deletedAt: { $ne: null } }, '_id').lean();
    binned = new Set(rows.map((a) => String(a._id)));
    readAt = Date.now();
  }
  return binned.has(String(albumId));
}
export function binChanged(albumId, nowBinned) {
  if (nowBinned) binned.add(String(albumId)); else binned.delete(String(albumId));
}
