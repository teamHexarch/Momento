// Two answers to "should things move?":
// - the water behind the pages stands still (isStill, html.water-still) when the person turned on "Pause the moving
//   background" in Settings (momento-settings.still, saved on this device), or when the device asks for less motion;
// - everything else (html.motion-still, isReduced) stops only when the device asks for less motion
//   (prefers-reduced-motion): the Settings switch is about the background alone.
// The start-up script sets both classes before the first paint (legacy/headScripts.ts); this keeps them right afterwards
// and tells the loops when they change: the setting switched in Settings (momento:still / momento:settings), in another
// tab (storage), or on the device.
const KEY = 'momento-settings';
const reduce = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const paused = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}').still === true; } catch (e) { return false; } };

export const isReduced = () => !!reduce?.matches;
export const isStill = () => isReduced() || paused();

const listeners = new Set();
let wired = false;
function wire() {
  if (wired || typeof window === 'undefined') return;
  wired = true;
  const tell = () => {
    const still = isStill(), reduced = isReduced();
    document.documentElement.classList.toggle('water-still', still);
    document.documentElement.classList.toggle('motion-still', reduced);
    listeners.forEach((fn) => fn(still, reduced));
  };
  reduce?.addEventListener?.('change', tell);
  window.addEventListener('momento:still', tell);
  window.addEventListener('momento:settings', tell);
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) tell(); });
  tell();
}

/** Calls fn(waterStill, reduced) whenever either may have changed; returns a function that stops listening */
export function onMotion(fn) {
  wire();
  listeners.add(fn);
  return () => listeners.delete(fn);
}
