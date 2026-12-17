/**
 * The pages that open as a bubble: a large card of liquid glass that grows out of what was tapped (the bell, an album,
 * a settings row) over the app, which shows through, dimmed, and shrinks back into it as it closes. The sums for it,
 * and the lock that lets a double tap open one page, not two. No imports here: the tests read this file with plain
 * Node, and the sums run on the UI thread too.
 */

export type Rect = { x: number; y: number; w: number; h: number };

/** The screens that are not bubbles: the tabs, the photo (it zooms out of its tile), the island, signing in */
const NOT_BUBBLES = new Set(['(tabs)', 'photo/[id]', 'how-it-works', 'login', 'signup', 'google', '_sitemap', '+not-found']);
/** The tabs, as a path's only part (the Settings tab is `/settings`; one of its pages, `/settings/account`, is a bubble) */
const TABS = new Set(['', 'index', 'new', 'albums', 'scan', 'events', 'settings']);
/** The same screens, by a path's first part */
const NOT_BUBBLE_PATHS = new Set(['photo', 'how-it-works', 'login', 'signup', 'google']);

/** Whether a screen of the root stack (its route name, as `album/[id]`) opens as a bubble */
export const isBubbleRoute = (name: string) => !NOT_BUBBLES.has(name);

/** Whether a link (`/album/abc`, or `{ pathname: '/album/[id]' }`) opens a bubble */
export function isBubbleHref(href: string | { pathname?: string }): boolean {
  const path = (typeof href === 'string' ? href : href.pathname ?? '').split(/[?#]/)[0];
  const parts = path.split('/').filter((p) => p && !/^\(.*\)$/.test(p));
  if (parts.length <= 1 && TABS.has(parts[0] ?? '')) return false;
  return !NOT_BUBBLE_PATHS.has(parts[0]);
}

/*
 * The lock. A tap opens a page, and the next taps are let through only once that page is open: at least HOLD after the
 * tap, and, for a bubble, once it has finished growing (`waiting` until then), so its tiles are measured where they
 * stay. Never more than MOST, in case a page never says it has opened.
 */
export const HOLD = 500;
export const MOST = 1500;
export type Lock = { at: number; waiting: boolean } | null;

/** Whether a tap at `now` may open a page */
export function free(lock: Lock, now: number): boolean {
  if (!lock) return true;
  const held = now - lock.at;
  if (held < 0) return true;   // the clock went back: never stay locked
  return held >= MOST || (held >= HOLD && !lock.waiting);
}

/** What was tapped, as a small square around the finger, when there is only where the finger was */
export const TOUCH = 40;
export const pointRect = (x: number, y: number): Rect => ({ x: x - TOUCH / 2, y: y - TOUCH / 2, w: TOUCH, h: TOUCH });

/** Whether something can be seen in a window this size (not scrolled away, not zero-sized) */
export const seen = (r: Rect, width: number, height: number) =>
  r.w > 0 && r.h > 0 && r.x + r.w > 0 && r.x < width && r.y + r.h > 0 && r.y < height;

/**
 * The bubble grows from what was tapped: at 0 it lies over `from` (moved and squashed to it), at 1 it is itself. Its
 * centre is moved by (dx, dy) and it is scaled by (sx, sy), about its centre, as React Native scales.
 */
export type Growth = { dx: number; dy: number; sx: number; sy: number };

export function growth(from: Rect, to: Rect): Growth {
  'worklet';
  return {
    dx: from.x + from.w / 2 - (to.x + to.w / 2),
    dy: from.y + from.h / 2 - (to.y + to.h / 2),
    sx: to.w > 0 ? from.w / to.w : 1,
    sy: to.h > 0 ? from.h / to.h : 1,
  };
}

/** With nothing to grow from (opened from a link, a notification, or after a restart): from the middle, a little smaller */
export const POP = 0.9;
export const pop = (): Growth => ({ dx: 0, dy: 0, sx: POP, sy: POP });
/** Less motion: no growing at all, it fades */
export const none = (): Growth => ({ dx: 0, dy: 0, sx: 1, sy: 1 });

/**
 * The transform at `p` (0 over what was tapped, 1 open; a spring passes 1 a little). Exactly none at 1, so nothing is
 * left over once it has opened: a photo's tile is measured on the screen where it is (src/ui/zoom.ts).
 */
export function grownAt(g: Growth, p: number) {
  'worklet';
  const q = 1 - p;
  return { translateX: g.dx * q, translateY: g.dy * q, scaleX: 1 - (1 - g.sx) * q, scaleY: 1 - (1 - g.sy) * q };
}

/** How see-through each part is at `p`: the dim, the glass (there in the first third), the page on it (from 0.35) */
export function shownAt(p: number, fade: boolean) {
  'worklet';
  const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
  return { dim: clamp(p), panel: clamp(fade ? p : p * 3), content: clamp(fade ? p : (p - 0.35) / 0.55) };
}
