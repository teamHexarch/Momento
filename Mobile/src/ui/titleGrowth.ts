/** An open album's name at rest, how big it can get as the album is scrolled, and the scrolling that takes */
export const TITLE = { size: 28, grown: 32, over: 120 };

/**
 * How much bigger than at rest a title is, scrolled `y`: it follows the finger both ways, and stops where its widest
 * line would fill the `room` beside the header's buttons
 */
export function titleGrowth(y: number, widest: number, room: number) {
  'worklet';
  const most = widest > 0 ? Math.min(TITLE.grown / TITLE.size, Math.max(1, room / widest)) : 1;
  return 1 + (most - 1) * Math.min(1, Math.max(0, y / TITLE.over));
}
