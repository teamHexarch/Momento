/** How the sliding glass moves under a finger, the same on the bottom bar and on every row of options */
export const GLIDE = {
  /** following the finger */
  follow: { damping: 26, stiffness: 520, mass: 0.6 },
  /** it rests this long on what was chosen, then sinks back */
  rest: 140,
};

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
