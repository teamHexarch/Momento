/** Which of an album's photos show (the website's row: All, Yours, Bookmarked, With reactions; and who added them). No
 * imports here: the tests read this file with plain Node. */

export type Show = 'all' | 'mine' | 'saved' | 'reacted';

type Shown = { by: string; mine?: boolean; bookmarked?: boolean; reactions?: Record<string, number> };

export const reacted = (p: Shown) => Object.values(p.reactions ?? {}).some((n) => n > 0);

/** Whether the chosen filter and the chosen person both keep it. `who` is a name, or null for everyone */
export function keeps(p: Shown, show: Show, who: string | null): boolean {
  if (show === 'mine' && !p.mine) return false;
  if (show === 'saved' && !p.bookmarked) return false;
  if (show === 'reacted' && !reacted(p)) return false;
  return who === null || p.by === who;
}

/** Everyone with a photo here, each once: you first, then by name */
export function people(photos: Shown[]): { name: string; mine: boolean; count: number }[] {
  const by = new Map<string, { name: string; mine: boolean; count: number }>();
  for (const p of photos) {
    const person = by.get(p.by) ?? { name: p.by, mine: false, count: 0 };
    by.set(p.by, { ...person, mine: person.mine || !!p.mine, count: person.count + 1 });
  }
  return [...by.values()].sort((a, b) => Number(b.mine) - Number(a.mine) || a.name.localeCompare(b.name));
}
