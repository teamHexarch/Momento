/* Liquid glass for the hero and header buttons, drawn on the water's canvas.

   The water is drawn into a texture first (the same shader as before), then a second, small pass puts it on screen and, inside
   each button's rounded shape, reads it again from where a thick lens would bend the light (strongest at the rim), once per
   colour so red and blue land a hair apart. The rim catches light from the pointer's side and a soft shadow falls under each
   shape. The buttons keep their text, icons, hover states and click handlers: while this runs they get the class `gl-on`, which
   swaps their own fill for a light tint (styles/design.css), so the water shows through them.

   No new canvas: the water already fills the page behind everything, and when no button is in view the water draws straight
   to the screen as before. Only buttons that sit directly on the water can show it bending, so only those are listed. */
/* eslint-disable */
import { makeProgram } from './water.js';
import { fullGlass } from '../shell/fullGlass.js';

const SEL = ['.hero-cta .btn', '.header .nav', '.header .auth-out .btn', '.header .inbox-btn', '.header .acct-btn', '.header .nl-login'].join(', ');
const MAX = 8;

const FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  uniform sampler2D tex; uniform vec2 res;
  uniform vec4 gRect[8]; uniform float gRad[8]; uniform int gCount; uniform float gScale; uniform vec2 gPtr;
  float gBox(vec2 p, vec2 h, float r){ vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  vec3 water(vec2 p){ return texture2D(tex, clamp(p / res, 0., 1.)).rgb; }
  void main(){
    vec2 frag = gl_FragCoord.xy;
    vec3 col = water(frag);
    bool found = false; vec4 bR = vec4(0.); float bRad = 0., bd = 1e5, shadow = 0.;
    for (int i = 0; i < 8; i++) {
      if (i >= gCount) break;
      vec2 p = frag - gRect[i].xy;
      float d = gBox(p, gRect[i].zw, gRad[i]);
      if (d < bd) { bd = d; bR = gRect[i]; bRad = gRad[i]; found = true; }
      float ds = gBox(p + vec2(0., 5. * gScale), gRect[i].zw, gRad[i]);
      shadow = max(shadow, 1. - smoothstep(-6. * gScale, 15. * gScale, ds));
    }
    col *= 1. - .2 * shadow;
    if (found && bd < 1.) {
      vec2 c = bR.xy, h = bR.zw; float r = bRad;
      vec2 local = frag - c;
      float mn = min(h.x, h.y);
      float rim = max(1., min(20. * gScale, mn));
      float tt = clamp(-bd / rim, 0., 1.);
      float m = 1. - sqrt(1. - pow(1. - tt, 2.));
      float soft = min(max(r * 1.5, rim), mn);
      vec2 e = vec2(1., 0.);
      vec2 gr = vec2(gBox(local + e.xy, h, soft) - gBox(local - e.xy, h, soft), gBox(local + e.yx, h, soft) - gBox(local - e.yx, h, soft));
      vec2 n = length(gr) > 1e-5 ? normalize(gr) : vec2(0.);
      vec2 base = c + local / 1.08;
      vec2 off = -n * m * rim * 1.5;
      vec3 g3 = vec3(water(base + off * .78).r, water(base + off).g, water(base + off * 1.22).b);
      g3 -= max(g3 - .72, 0.) * .5;
      vec2 toL = gPtr - c;
      vec2 light = length(toL) > 1. ? normalize(toL) : normalize(vec2(-.7, .7));
      float edge = 1. - smoothstep(0., 2.6 * gScale, -bd);
      float spec = pow(max(dot(n, light), 0.), 5.) + .35 * pow(max(dot(n, -light), 0.), 5.);
      g3 += .95 * edge * (spec + .1);
      col = mix(col, g3, 1. - smoothstep(-.7, .7, bd));
    }
    gl_FragColor = vec4(col, 1.);
  }`;

/** Not on touch screens: the water's buffer there is far smaller than the screen and the canvas can be taller than the
    window (the browser's bars), so after a refresh the shapes showed as pixelated copies under the real buttons. Phones
    keep the buttons' own CSS glass. Elsewhere: does the device give the shader room for the shapes? */
export function glassSupported(gl) {
  if (matchMedia('(pointer: coarse)').matches) return false;
  try { return gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) >= 32 && !!gl.createFramebuffer; } catch (e) { return false; }
}

/** waterProg: the water's program. draw() replaces its gl.drawArrays: same picture, plus the glass when buttons are in view */
export function createGlass(gl, waterProg, canvas, { lowPower = false } = {}) {
  const rect = new Float32Array(MAX * 4), rad = new Float32Array(MAX);
  let els = [], on = [], lastScan = 0, sig = '', count = 0, sx = 1, H = 1, px = -1e4, py = -1e4;
  const radii = new WeakMap();
  // Phones and weak computers start without it, so the page's first seconds are as light as before; the first touch,
  // scroll or key press turns it on
  let enabled = !lowPower, switched = false;
  const WAKE = ['pointerdown', 'touchstart', 'wheel', 'scroll', 'keydown'];
  const wake = () => { if (enabled) return; enabled = true; switched = true; for (const t of WAKE) removeEventListener(t, wake); };
  if (!enabled) for (const t of WAKE) addEventListener(t, wake, { passive: true });
  const onMove = (e) => { px = e.clientX; py = e.clientY; };
  addEventListener('pointermove', onMove, { passive: true });

  let prog = null, u = null, tex = null, fbo = null, texW = 0, texH = 0, broken = false;
  function ready() {
    if (broken) return false;
    if (!prog) {
      prog = makeProgram(gl, FRAG, 'Glass');
      if (!prog) { broken = true; return false; }
      u = {};
      for (const n of ['tex', 'res', 'gRect', 'gRad', 'gCount', 'gScale', 'gPtr']) u[n] = gl.getUniformLocation(prog, n);
    }
    if (!tex || texW !== canvas.width || texH !== canvas.height) {
      texW = canvas.width; texH = canvas.height;
      if (!tex) { tex = gl.createTexture(); fbo = gl.createFramebuffer(); }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, texW, texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (!ok) { broken = true; return false; }
    }
    return true;
  }

  const radiusOf = (el, w, h) => {
    const key = `${Math.round(w)}x${Math.round(h)}`, known = radii.get(el);
    if (known && known.key === key) return known.r;
    const v = getComputedStyle(el).borderTopLeftRadius || '0px';
    const r = Math.min(v.endsWith('%') ? parseFloat(v) / 100 * w : parseFloat(v) || 0, w / 2, h / 2);
    radii.set(el, { key, r });
    return r;
  };
  /** Reads where the buttons are now. True when anything about them changed since the last draw (so the water redraws) */
  function update() {
    if (!enabled || broken) { count = 0; on = []; return false; }
    const now = performance.now();
    if (!els.length || now - lastScan > 250) { lastScan = now; els = fullGlass() ? [] : [...document.querySelectorAll(SEL)].slice(0, 24); }
    const W = innerWidth; H = innerHeight; sx = canvas.width / W;
    const sy = canvas.height / H;
    let n = 0, s = ''; const list = [];
    for (const el of els) {
      if (n >= MAX) break;
      if (!el.isConnected || (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
      const hw = r.width / 2, hh = r.height / 2;
      rect.set([(r.left + hw) * sx, (H - (r.top + hh)) * sy, hw * sx, hh * sy], n * 4);
      rad[n] = radiusOf(el, r.width, r.height) * sx;
      s += `${Math.round(r.left * 2)},${Math.round(r.top * 2)},${Math.round(r.width * 2)},${Math.round(r.height * 2)};`;
      list.push(el); n++;
    }
    count = n;
    on = list;
    const changed = s !== sig || switched;
    sig = s; switched = false;
    return changed;
  }

  /** Draws the water, and the glass on top of it when buttons are in view */
  function draw() {
    if (!count || !ready()) { releaseAll(); gl.drawArrays(gl.TRIANGLES, 0, 3); return; }
    // 1. the water into the texture (its own uniforms are already set)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // 2. the texture to the screen, bent inside the buttons
    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(u.tex, 0);
    gl.uniform2f(u.res, canvas.width, canvas.height);
    gl.uniform1i(u.gCount, count);
    gl.uniform4fv(u.gRect, rect);
    gl.uniform1fv(u.gRad, rad);
    gl.uniform1f(u.gScale, sx);
    gl.uniform2f(u.gPtr, px * sx, (H - py) * sx);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(waterProg);
    for (const el of on) { if (!el.classList.contains('gl-on')) { el.classList.add('gl-on'); el.setAttribute('data-glass', ''); } }
    for (const el of els) { if (!on.includes(el) && el.classList.contains('gl-on')) el.classList.remove('gl-on'); }
  }
  function releaseAll() { for (const el of els) if (el.classList.contains('gl-on')) el.classList.remove('gl-on'); }
  function dispose() {
    removeEventListener('pointermove', onMove);
    for (const t of WAKE) removeEventListener(t, wake);
    releaseAll();
  }
  return { update, draw, dispose };
}
