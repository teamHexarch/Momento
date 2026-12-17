import { Image } from 'react-native';
import { rememberShape, shapeOf } from '@/ui/zoom';

/** How long a photo waits to learn its shape before it opens without flying (a fade rather than a square) */
const WAIT = 150;

/**
 * A photo's shape (width / height) for it to fly into: known once its tile's picture has loaded; if not yet, from that
 * picture's size (usually already in the image cache, so quick). Undefined when neither answers in time.
 */
export function shapeFor(id: string, uri: string | undefined, done: (shape: number | undefined) => void) {
  const known = shapeOf(id);
  if (known || !uri) { done(known); return; }
  let answered = false;
  const once = (s: number | undefined) => { if (!answered) { answered = true; done(s); } };
  const late = setTimeout(() => once(shapeOf(id)), WAIT);
  Image.getSize(uri, (w, h) => {
    clearTimeout(late);
    rememberShape(id, w, h);
    once(shapeOf(id));
  }, () => { clearTimeout(late); once(shapeOf(id)); });
}
