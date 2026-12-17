/**
 * Reactions and comments change on screen at once, before the server answers, and change back if it says no (see
 * src/app/photo/[id].tsx). No imports here: the tests read this file with plain Node.
 */

/** The heart a double tap gives: a like is the ❤️ reaction (one reaction each) */
export const LIKE = '❤️';

type Reacted = { reactions?: Record<string, number>; reaction?: string | null };

/** A photo's counts once your reaction becomes `emoji` (null: none): your old one goes down, the new one up */
export function withReaction(p: Reacted, emoji: string | null): { reactions: Record<string, number>; reaction: string | null } {
  const reactions = { ...(p.reactions ?? {}) };
  const old = p.reaction ?? null;
  if (old === emoji) return { reactions, reaction: old };
  if (old) {
    const n = (reactions[old] ?? 1) - 1;
    if (n > 0) reactions[old] = n;
    else delete reactions[old];
  }
  if (emoji) reactions[emoji] = (reactions[emoji] ?? 0) + 1;
  return { reactions, reaction: emoji };
}

/** What choosing an emoji in the bar does: your own again takes it back, any other becomes yours */
export const picked = (current: string | null | undefined, emoji: string) => (current === emoji ? null : emoji);

/** A double tap likes, and never takes a like back: null when it's already liked (nothing to send) */
export const liked = (current: string | null | undefined) => (current === LIKE ? null : LIKE);

/**
 * A comment as listed: `sending` while it's on its way, shown at once. `key` keeps the place it was given while sending
 * once the server's copy (with its own id) takes over, so the row stays rather than going and coming again.
 */
export type Row = { id: string; text: string; by: string; at: string; canDelete?: boolean; sending?: boolean; key?: string };

/** Your comment on the end of the list straight away, marked as sending */
export const pending = <T extends Row>(list: T[] | null, row: T): T[] => [...(list ?? []), { ...row, sending: true }];

/** The server's copy of a comment in place of the one sent */
export function confirmed<T extends Row>(list: T[] | null, id: string, real: T): T[] {
  const cur = list ?? [];
  // already listed (a reload brought it): the copy being sent just goes
  if (real.id !== id && cur.some((x) => x.id === real.id)) return cur.filter((x) => x.id !== id);
  return cur.map((x) => (x.id === id ? { ...real, key: x.key ?? x.id } : x));
}

/** A comment gone: sent and refused, or deleted */
export const dropped = <T extends Row>(list: T[] | null, id: string): T[] => (list ?? []).filter((x) => x.id !== id);

/** A deleted comment back where it was, when the delete fails */
export function restored<T extends Row>(list: T[] | null, row: T, at: number): T[] {
  const cur = (list ?? []).filter((x) => x.id !== row.id);
  const i = Math.min(Math.max(at, 0), cur.length);
  return [...cur.slice(0, i), row, ...cur.slice(i)];
}
