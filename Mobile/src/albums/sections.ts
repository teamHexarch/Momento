/** How the Albums page is put together: which album leads it, what a filter or a search keeps, and the years. No
 * imports here: the tests read this file with plain Node. */

export type Filter = 'all' | 'hosting' | 'joined' | 'saved';

type Listed = {
  name: string; date: string; startsAt?: string; place?: string; venue?: { address?: string };
  role: string; saved: boolean; live?: boolean; anytimeUploads?: boolean;
};

/** When it is (0 when that can't be read) */
export const when = (a: Listed) => Date.parse(a.startsAt || a.date) || 0;

/** An event going on now. The server calls a plain album live too, as it takes photos any time: that isn't one */
export const liveEvent = (a: Listed) => !!a.live && !a.anytimeUploads;

/** An event has times or a place to be; anything else is a plain album */
export const isEvent = (a: { startsAt?: string; zone?: unknown }) => !!a.startsAt || !!a.zone;

/** The server counts the host among an album's guests; people don't (the website leaves them out too) */
export const guestsOf = (a: { guests: number }) => Math.max(0, a.guests - 1);

export type Why = 'live' | 'next' | 'latest';

/** The album at the top of the page: the event going on now (the newest), else the next one, else the latest album */
export function featured<T extends Listed>(list: T[], now: number): { album: T; why: Why } | null {
  const newest = [...list].sort((a, b) => when(b) - when(a));
  const live = newest.find(liveEvent);
  if (live) return { album: live, why: 'live' };
  // newest first, so the soonest still to come is the last of those after now
  const next = newest.filter((a) => !!a.startsAt && when(a) > now).at(-1);
  if (next) return { album: next, why: 'next' };
  return newest.length ? { album: newest[0], why: 'latest' } : null;
}

/** Whether the chosen filter and what's typed in the search (a name or a place) both keep it */
export function matches(a: Listed, filter: Filter, query: string): boolean {
  if (filter === 'hosting' && a.role !== 'host') return false;
  if (filter === 'joined' && a.role === 'host') return false;
  if (filter === 'saved' && !a.saved) return false;
  const q = query.trim().toLocaleLowerCase();
  return !q || [a.name, a.place, a.venue?.address].some((v) => v?.toLocaleLowerCase().includes(q));
}

/** Newest year first, and the newest album first within it */
export function byYear<T extends Listed>(list: T[]): [string, T[]][] {
  const years = new Map<string, T[]>();
  for (const a of [...list].sort((x, y) => when(y) - when(x))) {
    const year = when(a) ? String(new Date(when(a)).getFullYear()) : '';
    years.set(year, [...(years.get(year) ?? []), a]);
  }
  return [...years.entries()];
}
