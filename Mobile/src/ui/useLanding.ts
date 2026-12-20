import { useCallback, useEffect, useRef } from 'react';
import { LAND } from './glass/drag';

/**
 * Work a choice brings (a page to build, a list to filter), held until the glass has landed: started while the glass is
 * still gliding, it takes the frames from under it. Never longer than LAND. A newer choice takes the place of one still
 * waiting; leaving the page does what was waiting at once, so no choice is lost.
 */
export function useLanding() {
  const waiting = useRef<{ timer: ReturnType<typeof setTimeout>; run: () => void } | null>(null);
  const cancel = useCallback(() => {
    if (waiting.current) clearTimeout(waiting.current.timer);
    waiting.current = null;
  }, []);
  const land = useCallback((run: () => void, wait = LAND) => {
    cancel();
    if (wait <= 0) { run(); return; }
    waiting.current = { run, timer: setTimeout(() => { waiting.current = null; run(); }, wait) };
  }, [cancel]);
  useEffect(() => () => { const last = waiting.current; cancel(); last?.run(); }, [cancel]);
  return { land, cancel };
}
