/** When the sliding glass, let go, has come to its place (ms): it sinks into the pill then, and the work a choice brings starts */
export const LAND = 200;

/**
 * How wide the glass is with its middle at `at`, on options of these middles and widths in any order: as wide as the one
 * it is over, and on the way from one to the next, gradually in between
 */
export function widthAt(at: number, options: readonly { x: number; width: number }[]) {
  'worklet';
  let before: { mid: number; width: number } | null = null;
  let after: { mid: number; width: number } | null = null;
  for (const o of options) {
    const mid = o.x + o.width / 2;
    if (mid <= at && (!before || mid > before.mid)) before = { mid, width: o.width };
    if (mid >= at && (!after || mid < after.mid)) after = { mid, width: o.width };
  }
  if (!before || !after) return (before ?? after)?.width ?? 0;
  const share = after.mid > before.mid ? (at - before.mid) / (after.mid - before.mid) : 0;
  return before.width + (after.width - before.width) * share;
}

/**
 * What a finger on a row of options that lies in a scrolling page is doing, from how far it has gone (points) and for
 * how long (ms): sliding the glass, as soon as it goes sideways or has rested a moment; or scrolling the page, when it
 * clearly goes up or down. The page itself starts scrolling after 8, so the glass has to be sure before that. Once it
 * slides, it slides until the finger lifts: a thumb wanders up and down as it goes.
 */
export function dragIntent(dx: number, dy: number, ms: number): 'slide' | 'scroll' | 'wait' {
  'worklet';
  const across = Math.abs(dx);
  const down = Math.abs(dy);
  if (across >= 4 && across >= down * 0.8) return 'slide';
  if (ms > 120 && down < 6) return 'slide';
  if (down > 10) return 'scroll';
  return 'wait';
}
