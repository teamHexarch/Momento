/** What a friend group's search looks at: its name and its members' names */
type Searchable = { name: string; members: { name: string }[] };

/** Lower case, without accents, so "zoe" finds "Zoë" */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();

/**
 * The friend groups a search finds (the Social page's Friend Groups, Audit #2 Issue 18): every word typed must be in
 * the group's name or one of its members' names. Nothing typed finds them all, in their own order.
 */
export function findGroups<G extends Searchable>(groups: readonly G[], query: string): G[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...groups];
  return groups.filter((g) => {
    const names = [g.name, ...g.members.map((m) => m.name)].map(fold);
    return words.every((w) => names.some((n) => n.includes(w)));
  });
}
