/**
 * Whether a page needs to scroll: only when what's on it is taller than the room it has. `slack` is padding at its
 * end that may be cut off (the breathing room under the last button), so a page that only overflows by that stays
 * still. Not measured yet (no room): it stays still until it is. No imports here: the tests read this file with Node.
 */
export function needsScroll(content: number, room: number, slack = 0): boolean {
  if (room <= 0 || content <= 0) return false;
  // half a point for rounding: sizes come back as fractions of a point
  return content - slack > room + 0.5;
}
