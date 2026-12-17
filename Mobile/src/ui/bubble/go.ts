import { router, type Href } from 'expo-router';
import type { GestureResponderEvent } from 'react-native';
import { snapApp, type Snapshot } from '../glass/Liquid';
import { free, isBubbleHref, pointRect, type Lock, type Rect } from './rules';

type Measurable = { measureInWindow: (done: (x: number, y: number, w: number, h: number) => void) => void };

/** What a page opens from: the press (what was pressed is measured, or else where the finger was), a view, or a place */
export type From = GestureResponderEvent | Measurable | Rect | null | undefined;

/** Where the next bubble grows from; `node`, when known, is measured again as it closes, in case it has moved */
export type Origin = { rect: Rect; node?: Measurable };

/**
 * Handed from go() to the bubble that opens next. `open` (a page that replaced itself) says it is open already, and
 * brings that page's picture of the screen, so the new page takes its place without growing.
 */
type Next = { origin: Origin | null; at: number; open?: boolean; snap?: Snapshot | null; pending?: Promise<Snapshot | null> };
let next: Next | null = null;
let lock: Lock = null;

/** what was handed over goes stale: a bubble opening long after (a link) grows from nothing */
const FRESH = 1500;

/**
 * Opens a page, the way the app opens pages: one that is a bubble grows out of `from`. Further taps do nothing until
 * it is open (see `free`), so a double tap opens one page, or one photo. Whether it opens.
 */
export function go(href: Href, from?: From): boolean {
  const now = Date.now();
  if (!free(lock, now)) return false;
  const bubble = isBubbleHref(href as string | { pathname?: string });
  lock = { at: now, waiting: bubble };
  if (!bubble) { router.push(href); return true; }
  // the picture of the screen behind is started now, at the tap, before the page is there: the bubble doesn't wait
  // for it (taking and frosting it can hold the JS thread for a while on a slow phone); its glass fades in when it comes
  const pending = snapApp();
  originOf(from, (origin) => {
    drop();
    next = { origin, at: Date.now(), pending };
    router.push(href);
  });
  return true;
}

/** The bubble that has just opened says so: other pages can be opened again */
export function opened() {
  if (lock) lock = { ...lock, waiting: false };
}

/** What the bubble opening now grows from, if it was opened by go() just now */
export function takeNext(): Next | null {
  const n = next;
  next = null;
  if (n && Date.now() - n.at > FRESH) { n.snap?.image.dispose(); return null; }
  return n;
}

/** A page replaced by another (Join opening its album): the new one stands where it stood, with its picture of the screen */
export function handOver(origin: Origin | null, snap: Snapshot | null) {
  drop();
  next = { origin, at: Date.now(), open: true, snap };
}

function drop() {
  next?.snap?.image.dispose();
  next = null;
}

const isEvent = (f: From): f is GestureResponderEvent => !!f && 'nativeEvent' in f;
const isRect = (f: From): f is Rect => !!f && 'w' in f && 'h' in f && 'x' in f;
const canMeasure = (v: unknown): v is Measurable => !!v && typeof (v as Measurable).measureInWindow === 'function';

/**
 * Where on the screen it was pressed. A press says what was pressed (the card, the row, the button), which is measured;
 * where that can't be, the square under the finger.
 */
export function originOf(from: From, done: (o: Origin | null) => void) {
  if (!from) { done(null); return; }
  if (isRect(from)) { done({ rect: from }); return; }
  let point: Rect | null = null;
  let node: Measurable | null = null;
  if (isEvent(from)) {
    const { pageX, pageY } = from.nativeEvent;
    if (Number.isFinite(pageX) && Number.isFinite(pageY)) point = pointRect(pageX, pageY);
    if (canMeasure(from.currentTarget)) node = from.currentTarget;
  } else if (canMeasure(from)) node = from;
  if (!node) { done(point && { rect: point }); return; }
  measure(node, (rect) => done(rect ? { rect, node: node ?? undefined } : point && { rect: point }));
}

/** Measures a view where it is on the screen; null if it doesn't answer soon (a view on its way off the screen may not) */
export function measure(node: Measurable, done: (r: Rect | null) => void) {
  let answered = false;
  const once = (r: Rect | null) => { if (!answered) { answered = true; done(r); } };
  const late = setTimeout(() => once(null), 120);
  try {
    node.measureInWindow((x, y, w, h) => {
      clearTimeout(late);
      once(Number.isFinite(x) && Number.isFinite(y) && w > 0 && h > 0 ? { x, y, w, h } : null);
    });
  } catch {
    clearTimeout(late);
    once(null);
  }
}
