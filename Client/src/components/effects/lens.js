/* Liquid Glass lenses (design language 2.0, PDF p. 12), ported from the developer kit's glass.js. Each glass control
   gets its own SVG filter that bends the water behind it near the edge (a displacement map shaped like a rounded lens,
   drawn for the control's exact size and corner radius), with red, green and blue bent by 112 / 100 / 86% so the rim
   splits into a thin rainbow. It goes in the control's backdrop-filter, before the blur design.css sets.
   Chromium only: Safari and Firefox keep the blur and the rim (design.css). Never under Reduce Transparency.
   Maps are drawn again when a control changes size (a ResizeObserver: the fonts arriving, another language, a menu
   opening), so the lens always fits.

   const stop = startLens(root);   // root: where to look for glass controls (default: document); stop() undoes it */
/* eslint-disable */
import { fullGlass } from '../shell/fullGlass.js';
const NS = 'http://www.w3.org/2000/svg';
// Glass controls (PDF p. 12): the header's tab group, the bell, the account chip, menus, segmented controls, the album
// toolbar and floating bars. (Secondary buttons keep the CSS glass: there can be dozens on a page, and a lens each
// would cost a filter pass per button on every frame of the water)
// (not the albums tab bar or the album's bottom bar: bent glass showed as a hard-edged box with coloured fringes there)
export const LENS_SEL = '.header .nav, .inbox-btn, .acct-btn, .nav-menu.is-open, .acct-menu, .ev-scanbar, .m-toast';

// Every button: lit where the pointer is (styles/design.css reads --lx and --ly). Buttons aren't bent on hover: the
// bending filter drew a squared box around their rounded edges on some screens
const BTN_SEL = '.btn, .todo-act, .m-copy, .m-toast-act, .m-del, .auth-alt, .auth-close, .auth-skip, .auth-login, .acct-x, '
  + '.acct-actions button, .vgate-actions button, .album-code button, .modal-card:not(.album-card) .close, .acct-links a, '
  + '.acct-photo-btn, .pw-eye, .nav-caret, .s-change, .s-cancel, .s-delete-btn, .as-save, .as-ghost, .as-mini, .mp-done, '
  + '.ab-btn, .ab-icon, .ab-act, .ab-tool, .tool-icon, .rx-undo, .bookmark, .lk-heart, .join-scan, .gd-x, .ea-chip, .ev-link, '
  + '.ev-follow, .ev-x, .ev-cover-btn, .mq-btn, .mq-x, .mq-tile-btn, .vw-btn, .vw-nav, .sf-top, .tab';

// Can this button swell on hover without being cut off? Not wide ones (they fill their row) and not ones close to the
// edge of a box that scrolls or clips (the filter chips, the album's Add photos bar)
export function canSwell(el, widest = 220) {
  if (el.offsetWidth > widest) return false;
  const r = el.getBoundingClientRect();
  let a = el.parentElement;
  for (let n = 0; a && n < 6; n++, a = a.parentElement) {
    const s = getComputedStyle(a);
    if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
    const q = a.getBoundingClientRect();
    if (r.left - q.left < 7 || q.right - r.right < 7 || r.top - q.top < 7 || q.bottom - r.bottom < 7) return false;
  }
  return true;
}

// The liquid lean (styles/design.css, "Action pills"): a few pixels after the pointer, stretched the way it went.
// Wide buttons stretch far less, so their ends don't travel
function lean(el, r, x, y) {
  const near = (v) => Math.max(-1, Math.min(1, v));
  const nx = near((x - r.left - r.width / 2) / (r.width / 2)), ny = near((y - r.top - r.height / 2) / (r.height / 2));
  const roomy = !el.classList.contains('no-swell'), k = roomy ? 1 : .2, base = roomy ? 1.022 : 1.004;
  el.style.setProperty('--qx', `${(nx * 4).toFixed(2)}px`);
  // (little upward travel where room is tight: the filter chips sit 2 px under the top of the scrolling album)
  el.style.setProperty('--qy', `${(roomy ? ny * 3 : Math.max(-.8, ny * 2)).toFixed(2)}px`);
  el.style.setProperty('--sx', (base + (Math.abs(nx) * .026 - Math.abs(ny) * .01) * k).toFixed(4));
  el.style.setProperty('--sy', (base + (Math.abs(ny) * .024 - Math.abs(nx) * .016) * k).toFixed(4));
}
function followPointer() {
  let x = 0, y = 0, el = null, queued = 0, mouse = false;
  const onMove = (e) => {
    const hit = e.target.closest?.(BTN_SEL) || null;
    if (hit && hit !== el) hit.classList.toggle('no-swell', !canSwell(hit));
    el = hit;
    x = e.clientX; y = e.clientY; mouse = e.pointerType === 'mouse';
    if (!el || queued) return;
    queued = requestAnimationFrame(() => {
      queued = 0;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--lx', `${x - r.left}px`);
      el.style.setProperty('--ly', `${y - r.top}px`);
      if (mouse) lean(el, r, x, y);
    });
  };
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerdown', onMove, { passive: true });
  return () => { removeEventListener('pointermove', onMove); removeEventListener('pointerdown', onMove); cancelAnimationFrame(queued); };
}

// Maps are kept by size: a button hovered again, or the next one of the same size, reuses its map instead of drawing it
const maps = new Map();
function lensMap(W, H, r, bezel) {
  const size = `${W}x${H}r${r}b${bezel}`;
  if (maps.has(size)) return maps.get(size);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  const hx = W / 2, hy = H / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + .5 - hx, py = y + .5 - hy;
    const qx = Math.abs(px) - (hx - r), qy = Math.abs(py) - (hy - r);
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
    const sd = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;   // < 0 inside
    const inset = -sd;
    let dx = 0, dy = 0;
    if (inset < bezel && inset > -1) {
      let nx, ny;
      if (qx > 0 && qy > 0) { const l = Math.hypot(ox, oy) || 1; nx = ox / l; ny = oy / l; }
      else if (qx > qy) { nx = 1; ny = 0; } else { nx = 0; ny = 1; }
      nx *= Math.sign(px) || 1; ny *= Math.sign(py) || 1;
      const t = 1 - Math.max(0, inset) / bezel;      // 1 at the rim, 0 where the flat glass starts
      const m = 1 - Math.sqrt(1 - t * t);            // the curve of a rounded lens edge
      dx = -nx * m; dy = -ny * m;
    }
    const i = (y * W + x) * 4;
    d[i] = 128 + dx * 127; d[i + 1] = 128 + dy * 127; d[i + 2] = 128; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const url = c.toDataURL();
  if (maps.size > 60) maps.clear();
  maps.set(size, url);
  return url;
}

export function startLens(scope = document) {
  const root = document.documentElement;
  const chromium = !!window.chrome && CSS.supports('backdrop-filter', 'url(#a) blur(1px)');
  const lessGlass = matchMedia('(prefers-reduced-transparency: reduce)');
  // Low-power devices (touch screens, 4 cores or fewer, data saver: the same test the water uses) get no lenses and no
  // blur (design.css, html.glass-lite): content scrolling under the fixed header would be blurred and bent again every
  // frame, which they can't keep up with (measured: 25 fps instead of 50 scrolling Home with the CPU slowed 4x)
  const lowPower = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4 || !!navigator.connection?.saveData;
  if (lowPower) root.classList.add('glass-lite');
  const unfollow = followPointer();
  // Where the Liquid Glass library draws the controls, no bending filter on top of it
  if (!chromium || lowPower || fullGlass()) return unfollow;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
  document.body.appendChild(svg);
  const lenses = new Map();   // element -> { id, key }
  let n = 0;
  const fit = (el) => {
    // Drawn by the water's shader instead (effects/glassPass.js)
    if (el.classList.contains('gl-on')) return clear(el);
    if (lessGlass.matches) return clear(el);
    const W = Math.round(el.offsetWidth), H = Math.round(el.offsetHeight);
    if (W < 8 || H < 8 || W > 1600 || H > 400) return clear(el);
    const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, H / 2, W / 2);
    const dark = root.dataset.theme === 'dark';
    const key = `${W}x${H}r${r}${dark ? 'd' : 'l'}`;
    const known = lenses.get(el);
    if (known && known.key === key) return;
    const bezel = Math.max(8, Math.min(26, Math.min(W, H) * .42));
    const S = bezel * 1.9;
    const id = known?.id || `lens${n++}`;
    let f = svg.querySelector(`#${id}`);
    if (!f) { f = document.createElementNS(NS, 'filter'); f.setAttribute('id', id); svg.appendChild(f); }
    for (const [k, v] of [['x', 0], ['y', 0], ['width', W], ['height', H], ['filterUnits', 'userSpaceOnUse'], ['primitiveUnits', 'userSpaceOnUse'], ['color-interpolation-filters', 'sRGB']]) f.setAttribute(k, v);
    f.innerHTML = `
      <feImage href="${lensMap(W, H, r, bezel)}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none" result="map"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="${S * 1.12}" xChannelSelector="R" yChannelSelector="G" result="dr"/>
      <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="${S}" xChannelSelector="R" yChannelSelector="G" result="dg"/>
      <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="${S * .86}" xChannelSelector="R" yChannelSelector="G" result="db"/>
      <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
      <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>`;
    const bf = `url(#${id}) blur(${H > 120 ? 10 : 2.5}px) saturate(${dark ? 1.5 : 1.85}) brightness(${dark ? 1.08 : 1.06})`;
    el.style.setProperty('backdrop-filter', bf);
    el.style.setProperty('-webkit-backdrop-filter', bf);
    el.classList.add('has-lens');
    lenses.set(el, { id, key });
  };
  const clear = (el) => {
    const known = lenses.get(el);
    if (!known) return;
    svg.querySelector(`#${known.id}`)?.remove();
    el.style.removeProperty('backdrop-filter'); el.style.removeProperty('-webkit-backdrop-filter');
    el.classList.remove('has-lens');
    lenses.delete(el);
  };
  const ro = new ResizeObserver((entries) => { for (const e of entries) fit(e.target); });
  const watched = new Set();
  const scan = () => {
    for (const el of scope.querySelectorAll(LENS_SEL)) if (!watched.has(el)) { watched.add(el); ro.observe(el); }
    for (const el of [...watched]) if (!el.isConnected || !el.matches(LENS_SEL)) { ro.unobserve(el); watched.delete(el); clear(el); }
  };
  // Controls a script adds or opens later (the account chip, menus, toasts)
  let queued = 0;
  const mo = new MutationObserver(() => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; scan(); }); });
  mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'open'] });
  // A theme change redraws (the lens is a touch stronger at night); so does turning Reduce Transparency on or off
  const refit = () => { for (const el of watched) { const known = lenses.get(el); if (known) known.key = ''; fit(el); } };
  const themeMo = new MutationObserver(refit);
  themeMo.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  lessGlass.addEventListener('change', refit);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(scan));
  scan();
  return () => {
    unfollow();
    ro.disconnect(); mo.disconnect(); themeMo.disconnect(); lessGlass.removeEventListener('change', refit);
    cancelAnimationFrame(queued);
    for (const el of watched) clear(el);
    svg.remove();
  };
}
