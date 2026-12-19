/**
 * How everything that appears over the app moves, one "soft lift": it fades in while growing a little, drifting from
 * the side of what was tapped, and leaves quicker the same way. Width and height always scale together, so words are
 * never squashed, and nothing bounces. No imports here: the tests read this file with plain Node.
 */

export type Box = { x: number; y: number; w: number; h: number };
/** which way the thing tapped lies from the middle of what opens: a direction of length 1, or nowhere */
export type Toward = { x: number; y: number };

export const OPEN = { ms: 300, curve: [0.22, 1, 0.36, 1] as const };
export const CLOSE = { ms: 200, curve: [0.4, 0, 1, 1] as const };
/** reduce motion: a short fade, nothing moves */
export const STILL = 150;
/** how small it starts and how far off; how far it goes as it leaves (less: the eye is already elsewhere) */
export const FROM = { scale: 0.94, drift: 24 };
export const TO = { scale: 0.96, drift: 16 };

/** Toward what was tapped; from just below when there is nothing to point at (a link, a notification) */
export function toward(origin?: Box | null, panel?: Box | null): Toward {
  if (!origin || !panel) return { x: 0, y: 1 };
  const x = origin.x + origin.w / 2 - (panel.x + panel.w / 2);
  const y = origin.y + origin.h / 2 - (panel.y + panel.h / 2);
  const far = Math.hypot(x, y);
  return far < 1 ? { x: 0, y: 0 } : { x: x / far, y: y / far };
}

/** How it stands at `p` (0 away, 1 open) */
export function lift(p: number, from: Toward, closing: boolean, still: boolean) {
  'worklet';
  const shown = Math.min(Math.max(p, 0), 1);
  const left = still ? 0 : 1 - shown;
  const amount = closing ? TO : FROM;
  return { opacity: shown, x: from.x * amount.drift * left, y: from.y * amount.drift * left, scale: 1 - (1 - amount.scale) * left };
}
