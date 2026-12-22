/**
 * Selecting photos by dragging a finger over them: which photo lies under the finger, and what that selects. It goes in
 * reading order, as in the phones' own galleries: everything from the photo it began on to the one it is over. No
 * imports here: the tests read this file with plain Node.
 */

/** A row of photos: where it starts, from the top of the first row; which photo it starts with; and how many it has */
export type Line = { y: number; from: number; n: number };
/** `width` is the page's; `rtl`, rows start at the right */
export type Grid = { lines: readonly Line[]; tile: number; gap: number; pad: number; width: number; rtl: boolean };

/** Which column a point is in, going by the middle of the gaps; -1 or more than the row has, when it's beside the photos */
function column(g: Grid, x: number) {
  'worklet';
  return Math.floor(((g.rtl ? g.width - x : x) - g.pad + g.gap / 2) / (g.tile + g.gap));
}

/** The last row that starts above a point; -1 over the first */
function lineAt(g: Grid, y: number) {
  'worklet';
  let low = 0;
  let high = g.lines.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (g.lines[mid]!.y - g.gap / 2 <= y) low = mid + 1;
    else high = mid - 1;
  }
  return high;
}

/** The photo a finger comes down on, or -1: a heading, the end of a short row and the page's margins aren't one */
export function photoAt(g: Grid, x: number, y: number) {
  'worklet';
  const line = g.lines[lineAt(g, y)];
  const col = column(g, x);
  return line && y <= line.y + g.tile + g.gap / 2 && col >= 0 && col < line.n ? line.from + col : -1;
}

/** The photo a drag has come to, wherever the finger is: past a row's end is its last photo, over a heading the one before it */
export function reached(g: Grid, x: number, y: number) {
  'worklet';
  const i = lineAt(g, y);
  if (i < 0) return g.lines.length ? 0 : -1;
  const line = g.lines[i]!;
  if (y > line.y + g.tile + g.gap / 2) return line.from + line.n - 1;
  return line.from + Math.min(Math.max(column(g, x), 0), line.n - 1);
}

/** How near the list's top a finger starts scrolling it (the foot is given: the selection bar floats there) */
const TOP = 72;
const SLOW = 90;
const FAST = 900;
/** how far it goes towards an edge first, so holding a photo that happens to lie there doesn't scroll */
const MEANT = 12;

/** How fast the list scrolls by itself (points a second, up is less than 0) with the finger at `y`, having come down at `from` */
export function pull(y: number, from: number, tall: number, foot: number) {
  'worklet';
  const down = (y - (tall - foot)) / foot;
  if (down > 0 && y - from > MEANT) return SLOW + (FAST - SLOW) * Math.min(down * 1.5, 1);
  const up = (TOP - y) / TOP;
  if (up > 0 && from - y > MEANT) return -(SLOW + (FAST - SLOW) * Math.min(up, 1));
  return 0;
}

/** What is selected with the drag from photo `a` to photo `b`: they are all added to what was, or, begun on a selected one, taken from it */
export function swept(before: ReadonlySet<string>, ids: readonly string[], a: number, b: number, add: boolean) {
  const now = new Set(before);
  for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
    const id = ids[i];
    if (id === undefined) continue;
    if (add) now.add(id);
    else now.delete(id);
  }
  return now;
}
