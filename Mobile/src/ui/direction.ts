/**
 * Right to left (Arabic, Urdu), the whole app mirrors, as Android does (Audit #2 Issue 23). Most of that is React
 * Native's: rows run from the right, and `start`/`end` (and, on Android, even `left`/`right`) swap sides. What it
 * leaves to the app is here: arrows that point the way you read, and places that come as numbers measured from the
 * screen's left (a scroll position, a tile's place on the screen). No imports here: the tests read this file with
 * plain Node.
 */

/** Icons that point along the line, so they turn round right to left. The rest (a bin, a bell, up and down) don't */
export const MIRRORED_ICONS: ReadonlySet<string> = new Set(['back', 'forward', 'logout', 'enter']);

/**
 * How far a horizontal list has scrolled from its first item. Right to left the first item is at the right end, and
 * Android says how far it is from the left: the same sum React Native's lists do (VirtualizedList's
 * _offsetFromScrollEvent)
 */
export function flowOffset(x: number, content: number, view: number, rtl: boolean): number {
  return rtl ? Math.max(0, content - view - x) : x;
}

/** Where to scroll a horizontal list to show `along` points from its first item: the other way round from flowOffset */
export function scrollFor(along: number, content: number, view: number, rtl: boolean): number {
  return rtl ? Math.max(0, content - view - along) : Math.max(0, along);
}
