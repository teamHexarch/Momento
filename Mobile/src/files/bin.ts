/**
 * Hidden and deleted photos full size (Audit #2 Issue 10): Deleted and Hidden opens them in the album's photo viewer,
 * which shows what can be done to each instead of reacting and commenting. No imports here: the tests read this file
 * with plain Node.
 */
export type BinKind = 'hidden' | 'deleted';
export type BinAction = 'unhide' | 'bookmark' | 'save' | 'delete' | 'restore' | 'purge';

/** What the viewer is told about each one beyond the photo: its album, when it goes for good, whether you may delete it */
export type BinNote = { albumName: string; albumId: string; purgeAt?: string; canDelete?: boolean };

/** The viewer's list (src/poll/useAlbum.ts albumPhotos) of hidden or of deleted photos */
export const binList = (kind: BinKind) => `bin:${kind}`;
export const binNotes = new Map<string, BinNote>();

/** The kind of list a viewer was opened on, or null for an album's (or bookmarks') photos */
export function binKind(from: unknown): BinKind | null {
  return from === 'hidden' || from === 'deleted' ? from : null;
}

/**
 * What can be done to one, full size. A hidden photo: shown again, bookmarked, saved to the phone, and deleted when it's
 * yours to delete (you added it, or you host its album; the server says no to anyone else). A deleted one: restored,
 * or deleted for good (the bin only lists the ones you may do both to).
 */
export function binActions(kind: BinKind, canDelete = false): BinAction[] {
  return kind === 'hidden' ? ['unhide', 'bookmark', 'save', ...(canDelete ? ['delete' as const] : [])] : ['restore', 'purge'];
}

/** The photos chosen, with one more or one fewer */
export function toggled(picked: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(picked);
  if (next.has(id)) next.delete(id); else next.add(id);
  return next;
}

/** The photos still chosen once some have gone (shown again, restored or deleted, here or full size) */
export function stillThere(picked: ReadonlySet<string>, ids: Iterable<string>): Set<string> {
  const there = new Set(ids);
  return new Set([...picked].filter((id) => there.has(id)));
}
