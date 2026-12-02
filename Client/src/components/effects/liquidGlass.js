/* Liquid Glass lenses for the functional layer (header bar, tabs, bell, account chip, secondary buttons).

   Apple's Liquid Glass bends what is behind it most strongly at its rounded edges, like a thick slab of glass
   with a bevelled rim, and stays nearly clear in the middle. The web can do this in Chromium browsers by
   using an SVG displacement map as a backdrop-filter. Each glass element gets its own map, drawn for its exact
   size and corner radius: inside a band along the rim, every pixel is pushed inward along the rim's normal, so
   the water behind the glass is magnified and curved at the edges.

   The map goes into a hidden <svg> as <filter id="lg-N">, and the element gets --lg-filter: url(#lg-N), which
   glass.css puts in front of its blur. Other browsers (Safari, Firefox) keep the blur, the light edges and the
   hover and press states, without the bending. Reduce Transparency and Reduce Motion turn the bending off.

   initLiquidGlass() is safe to call more than once; it returns a function that undoes everything. */

export const LIQUID_GLASS_SELECTOR = [
  '.header .nav.glass', '.acct-btn.glass', '.inbox-btn.glass',
  '.btn-light', '.btn-pearl',
].join(', ');

const SVG_NS = 'http://www.w3.org/2000/svg';

export function initLiquidGlass(selector = LIQUID_GLASS_SELECTOR) {
  if (typeof window === 'undefined' || !navigator.userAgentData) return () => {};
  if (matchMedia('(prefers-reduced-transparency: reduce)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};

  let host = document.getElementById('lg-defs');
  if (!host) {
    host = document.createElementNS(SVG_NS, 'svg');
    host.id = 'lg-defs';
    host.setAttribute('aria-hidden', 'true');
    host.setAttribute('width', '0'); host.setAttribute('height', '0');
    host.style.position = 'absolute';
    document.body.appendChild(host);
  }
  document.documentElement.classList.add('lg-lens');

  const seen = new WeakMap();
  let counter = 0;
  const ro = new ResizeObserver((entries) => { for (const e of entries) build(e.target); });

  function build(el) {
    const r = el.getBoundingClientRect();
    const w = Math.round(r.width), h = Math.round(r.height);
    if (w < 8 || h < 8) return;
    const rec = seen.get(el);
    if (rec && rec.w === w && rec.h === h) return;
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || h / 2, h / 2, w / 2);
    const id = rec ? rec.id : `lg-${++counter}`;
    const url = lensMap(w, h, radius);
    let filter = host.querySelector(`#${id}`);
    if (!filter) {
      filter = document.createElementNS(SVG_NS, 'filter');
      filter.id = id;
      filter.setAttribute('color-interpolation-filters', 'sRGB');
      filter.setAttribute('filterUnits', 'userSpaceOnUse');
      filter.setAttribute('primitiveUnits', 'userSpaceOnUse');
      filter.innerHTML = '<feImage result="map" preserveAspectRatio="none" x="0" y="0"/><feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G"/>';
      host.appendChild(filter);
    }
    filter.setAttribute('x', '0'); filter.setAttribute('y', '0');
    filter.setAttribute('width', String(w)); filter.setAttribute('height', String(h));
    const img = filter.querySelector('feImage');
    img.setAttribute('href', url); img.setAttribute('width', String(w)); img.setAttribute('height', String(h));
    // Thicker glass bends more: scale with the element's height, within limits
    filter.querySelector('feDisplacementMap').setAttribute('scale', String(Math.round(Math.min(56, Math.max(22, h * 0.9)))));
    el.style.setProperty('--lg-filter', `url(#${id})`);
    seen.set(el, { id, w, h });
  }

  function scan() {
    document.querySelectorAll(selector).forEach((el) => {
      if (el.dataset.lg) return;
      el.dataset.lg = '1';
      ro.observe(el);
      build(el);
    });
  }
  scan();
  let t = 0;
  const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 120); });
  mo.observe(document.body, { childList: true, subtree: true });

  return () => {
    mo.disconnect(); ro.disconnect(); clearTimeout(t);
    document.querySelectorAll('[data-lg]').forEach((el) => { delete el.dataset.lg; el.style.removeProperty('--lg-filter'); });
  };
}

// The displacement map: red = sideways push, green = up/down push, 128 = none. Pushes run inward along the
// rounded rectangle's normal inside a rim band, strongest at the very edge and easing to zero.
function lensMap(w, h, radius) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const band = Math.max(6, Math.min(h * 0.42, 22));
  const hx = w / 2, hy = h / 2;
  const sdf = (x, y) => {
    const qx = Math.abs(x - hx) - (hx - radius), qy = Math.abs(y - hy) - (hy - radius);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5, py = y + 0.5;
      const d = sdf(px, py);
      let dx = 0, dy = 0;
      const depth = -d;
      if (depth > 0 && depth < band) {
        const nx = sdf(px + 0.5, py) - sdf(px - 0.5, py);
        const ny = sdf(px, py + 0.5) - sdf(px, py - 0.5);
        const len = Math.hypot(nx, ny) || 1;
        const k = 1 - depth / band;
        const m = k * k * (3 - 2 * k);          // smooth bevel
        dx = (nx / len) * m; dy = (ny / len) * m;
      }
      const i = (y * w + x) * 4;
      img.data[i] = 128 + Math.round(dx * 127);
      img.data[i + 1] = 128 + Math.round(dy * 127);
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}
