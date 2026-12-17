/**
 * One photo viewer at a time: a tile tapped twice quickly could push the viewer twice (the album's push lock should
 * stop that; this is the viewer's own check). A viewer opening within a second of another one still open is the
 * second of the two taps, and closes itself without showing. A later one (a notification tapped while a photo is
 * open) opens as usual. No imports here: the tests read this file with plain Node.
 */
const SOON = 1000;
const open = new Set<{ at: number }>();

export function enterViewer(now = Date.now()): { dupe: boolean; leave: () => void } {
  const dupe = [...open].some((v) => now - v.at < SOON);
  if (dupe) return { dupe, leave: () => {} };
  const me = { at: now };
  open.add(me);
  return { dupe, leave: () => { open.delete(me); } };
}
