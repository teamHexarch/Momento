/**
 * Bookmarking many photos at once (an album's Select, Audit #2 Issue 11). The server bookmarks one photo per request
 * (POST /api/photos/:id/bookmark), capped at 120 a person every 10 minutes together with reactions, so: only the
 * photos that change are sent, a few at a time, and the first refusal stops the rest (the cap answers every later one
 * the same way). No imports here: the tests read this file with plain Node.
 */

/** What a Bookmark button does for these photos: add them all, unless every one is in Saved already */
export const bookmarkTarget = (photos: { bookmarked?: boolean }[]) => !(photos.length > 0 && photos.every((p) => !!p.bookmarked));

export type BookmarkResult = {
  /** the photos now in the state asked for */
  changed: string[];
  /** were already, so weren't sent */
  already: number;
  /** what stopped it part way (the photos after it weren't sent), or null */
  error: unknown;
};

/** Sends `send(id, on)` for each photo that isn't `on` yet, `lanes` at a time */
export async function setBookmarks(
  photos: { id: string; bookmarked?: boolean }[], on: boolean,
  send: (id: string, on: boolean) => Promise<boolean>, lanes = 4,
): Promise<BookmarkResult> {
  const todo = photos.filter((p) => !!p.bookmarked !== on).map((p) => p.id);
  const changed: string[] = [];
  let error: unknown = null;
  let next = 0;
  const lane = async () => {
    while (error === null && next < todo.length) {
      const id = todo[next++];
      try {
        // the server says what it is now; a photo it wouldn't change doesn't count
        if ((await send(id, on)) === on) changed.push(id);
      } catch (e) {
        if (error === null) error = e;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(lanes, todo.length)) }, lane));
  return { changed, already: photos.length - todo.length, error };
}
