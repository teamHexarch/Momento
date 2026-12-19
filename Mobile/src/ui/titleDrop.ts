/** how far above the middle of its line the title font (Newsreader) draws the middle of its capitals, for its size */
const HIGH = 0.1;

/**
 * How far down to draw a title so its letters, not its line, are level with the buttons beside it. Only Newsreader sits
 * high: a title in letters it hasn't got (Arabic, Chinese...) is drawn in the phone's font, and stays where it is
 */
export const titleDrop = (size: number, text = '') => (/^[^\p{L}]*\p{Script=Latin}/u.test(text) || !/\p{L}/u.test(text) ? size * HIGH : 0);

/** the same, as a style for the title */
export const dropped = (size: number, text?: string) => ({ transform: [{ translateY: titleDrop(size, text) }] });
