/** What a notification says it's about: the inbox's items and the phone's own notifications both carry this */
export type NotificationTarget = { type?: string; albumId?: string; photoId?: string; photoIds?: string[] };

/** The one photo a notification is about, if it's about one: a reaction, a comment, a review, a single new photo */
export function photoOf(n: NotificationTarget): string | undefined {
  return n.photoId || (n.photoIds?.length === 1 ? n.photoIds[0] : undefined);
}
