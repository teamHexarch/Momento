/**
 * Where tapping a notification goes, in the inbox and on the phone's own notification alike. A notification about one
 * photo (a reaction to yours) opens that photo full size, inside its album so swiping goes through the album's photos
 * (Audit #2, Issue 13); others open their album, and a friend group's invite the Social page where it's answered.
 * No imports here: the tests read this file with plain Node.
 */
export type NotificationTarget =
  | { pathname: '/photo/[id]'; params: { id: string; album: string } }
  | { pathname: '/album/[id]'; params: { id: string } }
  | { pathname: '/events' };

export function targetOf(n: { type?: string; albumId?: string; photoId?: string }): NotificationTarget | null {
  // "Aisha added 4 photos" is about several: the album shows them all
  if (n.photoId && n.albumId && n.type !== 'photos') return { pathname: '/photo/[id]', params: { id: n.photoId, album: n.albumId } };
  if (n.albumId) return { pathname: '/album/[id]', params: { id: n.albumId } };
  if (n.type === 'invite') return { pathname: '/events' };
  return null;
}
