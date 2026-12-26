import { pipeline } from 'node:stream/promises';

// Sends a stored photo to the browser. When the person leaves halfway (or the file can't be read), the open file or
// storage connection is let go at once: a plain pipe() keeps it open for good (W-03). True when all of it was sent.
export const sendStream = (stream, res) => pipeline(stream, res).then(() => true, () => false);
