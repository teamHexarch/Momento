/* Who gets the Liquid Glass library: a computer with a mouse and WebGL2. Phones and tablets keep the site's own frosted
   glass (the library redraws the page behind each control, which froze a slow phone while scrolling, and without a
   pointer there is no hover to show for it). Decided once; public/assets/pickers.js reads the same answer. */
export function fullGlass() {
  if (typeof window === 'undefined') return false;
  if (window.__fullGlass === undefined) {
    const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
    const gl = mouse ? document.createElement('canvas').getContext('webgl2') : null;
    window.__fullGlass = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return window.__fullGlass;
}
