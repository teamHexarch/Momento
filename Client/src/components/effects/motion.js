// One answer to "should things move?" for every loop and animation on the page.
// Still when the device asks for less motion (prefers-reduced-motion) or the person turned on "Pause the moving
// background" in Settings (momento-settings.still, saved on this device). The start-up script sets html.motion-still
// before the first paint (legacy/headScripts.ts); this keeps it right afterwards and tells the loops when it changes:
// the setting switched in Settings (momento:still / momento:settings), in another tab (storage), or on the device.
const KEY = 'momento-settings';
const reduce = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const paused = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}').still === true; } catch (e) { return false; } };

export const isStill = () => !!reduce?.matches || paused();

const listeners = new Set();
let wired = false;
function wire() {
  if (wired || typeof window === 'undefined') return;
  wired = true;
  const tell = () => {
    const still = isStill();
    document.documentElement.classList.toggle('motion-still', still);
    listeners.forEach((fn) => fn(still));
  };
  reduce?.addEventListener?.('change', tell);
  window.addEventListener('momento:still', tell);
  window.addEventListener('momento:settings', tell);
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) tell(); });
  tell();
}

/** Calls fn(still) whenever it changes; returns a function that stops listening */
export function onMotion(fn) {
  wire();
  listeners.add(fn);
  return () => listeners.delete(fn);
}
