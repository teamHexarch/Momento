/**
 * The pages that open as a bubble: a large card of glass over the app, which shows through, darkened (it arrives with
 * the pop-ups' soft lift, ui/motion.ts), and the lock that lets a double tap open one page, not two. No imports here:
 * the tests read this file with plain Node.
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
