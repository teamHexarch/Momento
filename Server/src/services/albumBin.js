// Whether a photo's album is in the bin, for the photo routes: a photo of a binned album answers 404 to everyone (its
// album can't be opened either: models/Album.js leaves binned albums out of every lookup). Asked of the database on
// every request (one lookup on the _id index), so a delete or a restore counts at once, on every server process.
import { Album } from '../models/Album.js';

export async function inBin(albumId) {
  return !!(await Album.exists({ _id: albumId, deletedAt: { $ne: null } }));
}
