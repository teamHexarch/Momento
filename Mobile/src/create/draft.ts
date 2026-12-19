/**
 * What someone who isn't logged in filled in on Create, kept while they log in or sign up, so they don't fill it in
 * again (src/auth/afterLogin.ts brings them back to it). No imports here but types: the tests read this file with
 * plain Node.
 */
import type { Place } from '../join/places';

export const DRAFT_KEY = 'pending-create';
/** An older draft is forgotten: by then it's no longer what they were in the middle of */
export const DRAFT_LIFE = 24 * 3600000;

export type Draft = {
  kind: 'album' | 'event'; name: string; date: string; place: string; startsAt: string; endsAt: string; lead: number;
  venue: Place | null; query: string; radiusM: number; checkLocation: boolean; publicEvent: boolean; games: boolean;
};

export const packDraft = (draft: Draft, now: number) => JSON.stringify({ ...draft, savedAt: now });

/** The next whole hour after `now` */
function nextHour(now: number) {
  const d = new Date(now + 3600000);
  d.setMinutes(0, 0, 0);
  return d.getTime();
}

/**
 * The draft as saved, or null (none, unreadable, or too old). An event that has ended meanwhile couldn't be made, so
 * it moves to the next hour, as long as it was.
 */
export function readDraft(raw: string | null | undefined, now: number): Draft | null {
  if (!raw) return null;
  try {
    const { savedAt, ...draft } = JSON.parse(raw) as Draft & { savedAt: number };
    if (!(now - savedAt < DRAFT_LIFE) || (draft.kind !== 'album' && draft.kind !== 'event') || typeof draft.name !== 'string') return null;
    const start = Date.parse(draft.startsAt);
    const end = Date.parse(draft.endsAt);
    if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(Date.parse(draft.date))) return null;
    if (end > now) return draft;
    const moved = nextHour(now);
    return { ...draft, startsAt: new Date(moved).toISOString(), endsAt: new Date(moved + (end - start)).toISOString() };
  } catch {
    return null;
  }
}
