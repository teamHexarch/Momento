/* The inner pages' effects (My albums, Social, Settings, Support): the custom cursor, the silk background, the glass rim
   light, the buttons' fill and rolling label, and one animation loop for them. Each page used to carry its own copy
   (byte-identical apart from the options below); the drawing code is that code, unchanged.

   const fx = createPageEffects({ hover, rimThrottle });   // sets up the cursor, silk, light and buttons
   fx.lightExisting(); fx.rollExisting();                   // the glass and buttons already on the page
   fx.loop(onFrame);                                        // the loop (onFrame: the page's own per-frame step)
   fx.lightUp(el), fx.rollButton(el), fx.pointer, fx.useCursor: for the page code that uses them

   (Home has its own, larger set of effects in src/page-scripts/home.js.) */
/* eslint-disable */
import { isReduced, isStill, onMotion } from './motion.js';
import { WATER_FRAG, makeProgramSoon, WATER_T0, waterUniforms, setWater } from './water.js';
import { createGlass, glassSupported } from './glassPass.js';
import { startLens } from './lens.js';
export function createPageEffects({ hover = 'a, button, input, .live-media', rimThrottle = false } = {}) {
    // Everything it adds to the page (listeners, the animation frame, the WebGL context) is undone by stop()
    const undo = [];
    // The drawing code below calls addEventListener(...) on the window; this records each one so stop() can take it off
    const addEventListener = (type, fn, opts) => { window.addEventListener(type, fn, opts); undo.push(() => window.removeEventListener(type, fn, opts)); };
    // Still: the device asks for less motion, or the person paused the moving background in Settings (saved on this device).
    // Settings, another tab or the device can flip it without a reload (effects/motion.js); the loop then wakes to draw
    // one still frame (or to move again)
    let still = isStill(), reduced = isReduced();
    const finePointer = matchMedia('(pointer: fine)').matches;
    undo.push(onMotion((now, less) => { still = now; reduced = less; wake(); }));
    const root = document.documentElement;
    const lerp = (a, b, t) => a + (b - a) * t;
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const easeOut = (v) => 1 - Math.pow(1 - v, 3);
    const OUT = 'cubic-bezier(.16, 1, .3, 1)';

    // ---- "A dialog is open" (audit D3, D4): one class on <html>, switched when a dialog's open attribute changes ----
    // The cursor rules in the stylesheets used :not(:has(dialog[open])), which made the browser re-check the whole page
    // on ordinary clicks; they use this class now. The silk background also stops drawing while a dialog covers it.
    {
      const rootCl = document.documentElement.classList;
      const sync = () => rootCl.toggle('has-dialog', !!document.querySelector('dialog[open]'));
      const mo = new MutationObserver(sync);
      mo.observe(document.body || document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
      undo.push(() => { mo.disconnect(); rootCl.remove('has-dialog'); });
      sync();
    }
    // ---- Shared pointer state and cursor ----
    const pointer = { x: innerWidth / 2, y: innerHeight / 2, active: false, ix: 0, iy: 0 };
    let vw = innerWidth, vh = innerHeight;
    addEventListener('resize', () => { vw = innerWidth; vh = innerHeight; });
    const cursorEl = document.getElementById('cursor');
    const useCursor = finePointer && !reduced;
    // The dot starts where the mouse was on the last page (clicking a link doesn't move the mouse),
    // not in the middle of the screen. Until the mouse has been seen, the dot stays hidden and the
    // normal pointer shows
    try {
      const at = JSON.parse(sessionStorage.getItem('momento-pointer') || 'null');
      if (at && Date.now() - at.t < 15000 && at.x <= innerWidth && at.y <= innerHeight) {
        pointer.x = at.x; pointer.y = at.y;
        document.documentElement.classList.add('cursor-seen');
      }
    } catch (e) {}
    addEventListener('pagehide', () => {
      try { if (document.documentElement.classList.contains('cursor-seen')) sessionStorage.setItem('momento-pointer', JSON.stringify({ x: pointer.x, y: pointer.y, t: Date.now() })); } catch (e) {}
    });
    let rx = pointer.x, ry = pointer.y;
    if (useCursor) root.classList.add('has-cursor');
    // Touch, a pen, or Chrome's mobile preview (switched on without a reload) send no mouse moves
    // between taps, so the bead would sit stuck beside the real touch point. Hide it and give the
    // normal pointer back until a mouse moves again.
    {
      const fineMq = matchMedia('(pointer: fine)'), rootCl = document.documentElement.classList;
      const sync = (e) => {
        rootCl.toggle('cursor-off', !fineMq.matches || (!!e && e.pointerType !== 'mouse'));
        if (e && e.pointerType === 'mouse') rootCl.add('cursor-seen');
      };
      addEventListener('pointermove', sync, { passive: true, capture: true });
      addEventListener('pointerdown', sync, { passive: true, capture: true });
      const onFine = () => sync();
      fineMq.addEventListener('change', onFine); undo.push(() => fineMq.removeEventListener('change', onFine));
    }
    addEventListener('pointermove', (e) => {
      if (pointer.active) { pointer.ix += e.clientX - pointer.x; pointer.iy += e.clientY - pointer.y; }
      else { rx = e.clientX; ry = e.clientY; }
      pointer.x = e.clientX; pointer.y = e.clientY;
      pointer.active = true;
      if (useCursor) {
        const el = e.target instanceof Element ? e.target : null;
        root.classList.toggle('cursor-hover', !!el?.closest(hover));
        root.classList.toggle('cursor-text', !!el?.closest('input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="range"], [type="file"], [type="color"]), textarea, [contenteditable="true"]'));
      }
    }, { passive: true });
    const onLeave = () => { pointer.active = false; };
    root.addEventListener('pointerleave', onLeave); undo.push(() => root.removeEventListener('pointerleave', onLeave));
    addEventListener('pointerdown', () => root.classList.add('cursor-down'));
    addEventListener('pointerup', () => root.classList.remove('cursor-down'));

    // ---- Living background: the same silk shader as the landing page ----
    const canvas = document.getElementById('bg');
    const glAll = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power', preserveDrawingBuffer: true });
    // A computer with no graphics card (a virtual machine, remote desktop, a test machine) draws the silk on the processor, which
    // takes seconds to start and slows everything after it: those keep the still background, as when there is no WebGL at all
    const debugInfo = glAll && glAll.getExtension('WEBGL_debug_renderer_info');
    const softwareDraw = !!debugInfo && /swiftshader|llvmpipe|software|basic render/i.test(String(glAll.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)));
    const gl = softwareDraw ? null : glAll;
    // The silk is soft, so it is drawn into a modest buffer (about 300k pixels on any screen, at most half
    // the screen size) that the browser scales up smoothly. The drift is slow, so redrawing about 30 times
    // a second looks fluid. The background never moves with the scroll: it is fixed to the screen.
    const LOW_POWER_SILK = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4 || !!navigator.connection?.saveData;
    // (lite, html.perf-lite: assets/api.js saw the computer missing frames) smaller and a little less often
    const lite = () => document.documentElement.classList.contains('perf-lite');
    const silkPixels = () => lite() ? (LOW_POWER_SILK ? 60000 : 130000) : (LOW_POWER_SILK ? 90000 : 300000);
    const flow = { t: 0, dirty: true, acc: 0 };
    let renderFluid = () => {};
    if (gl) {
      const vert = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';
      makeProgramSoon(gl, WATER_FRAG, (prog) => {
        if (!prog) return;
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        const u = waterUniforms(gl, prog);
        // The hero and header buttons are drawn as liquid glass on top of the water (effects/glassPass.js)
        const glass = glassSupported(gl) ? createGlass(gl, prog, canvas, { lowPower: LOW_POWER_SILK }) : null;
        // The water's colours ease between Shore and Moonlight (effects/water.js); the light follows a beat later
        const THEME = window.__theme || (window.__theme = { target: 0, a: 0, b: 0 });
        const sizeCanvas = () => {
          const s = Math.min(.5, Math.sqrt(silkPixels() / Math.max(1, innerWidth * innerHeight)));
          canvas.width = Math.max(1, Math.round(innerWidth * s));
          canvas.height = Math.max(1, Math.round(innerHeight * s));
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.uniform2f(u.res, canvas.width, canvas.height);
          flow.dirty = true;
        };
        sizeCanvas();
        addEventListener('momento:lite', () => sizeCanvas());
        // Resizing reallocates the buffer, so it waits until the window has settled. A small height-only
        // change (a phone's address bar sliding away as you scroll) is ignored: the canvas just stretches
        let sizedW = innerWidth, sizedH = innerHeight, resizeTimer = 0;
        addEventListener('resize', () => {
          clearTimeout(resizeTimer);
          resizeTimer = setTimeout(() => {
            if (innerWidth === sizedW && Math.abs(innerHeight - sizedH) < sizedH * .25) return;
            sizedW = innerWidth; sizedH = innerHeight;
            sizeCanvas();
          }, 150);
        });
        // The silk keeps drifting while the page scrolls
        let drawn = false;
        renderFluid = (dt) => {
          const k = (rate) => 1 - Math.exp(-dt * rate);
          // The buttons move with the page: when they have, the water is drawn again so the glass stays on them
          if (glass && glass.update()) flow.dirty = true;
          if (!still) flow.t += dt * 0.6;
          // Ease toward the chosen theme (instantly with reduced motion)
          const fade = still ? 1 : k(3.2), glow = still ? 1 : k(1.5);
          const settling = Math.abs(THEME.target - THEME.a) > .002 || Math.abs(THEME.target - THEME.b) > .002;
          if (settling) {
            THEME.a += (THEME.target - THEME.a) * fade; THEME.b += (THEME.target - THEME.b) * glow;
            if (Math.abs(THEME.target - THEME.a) <= .002) THEME.a = THEME.target;
            if (Math.abs(THEME.target - THEME.b) <= .002) THEME.b = THEME.target;
            flow.dirty = true;
          }
          if (still && !flow.dirty) return;
          // The drift is slow, so about 30 draws a second look fluid (fewer on low-power devices)
          flow.acc += dt;
          if (!flow.dirty && flow.acc < 1 / (lite() ? 20 : LOW_POWER_SILK ? 24 : 30)) return;
          flow.acc = 0; flow.dirty = false;
          gl.uniform1f(u.t, WATER_T0 + flow.t);
          setWater(gl, u, THEME.a, THEME.b);
          if (glass) glass.draw(); else gl.drawArrays(gl.TRIANGLES, 0, 3);
          // Shown once there is something drawn: before that an opaque canvas is blank (glass.css, canvas.bg)
          if (!drawn) { drawn = true; canvas.classList.add('is-drawn'); }
        };
        wake();   // (the loop may be asleep by now, when nothing moves)
      });
    }

    // ---- Liquid Glass: the controls bend the water at their rim (effects/lens.js) ----
    undo.push(startLens());

    // ---- Glass rim light follows the pointer ----
    function lightUp(glass) {
      glass.dataset.lit = '1';
      glass.addEventListener('pointerenter', () => glass.style.setProperty('--shine', 1));
      glass.addEventListener('pointerleave', () => glass.style.setProperty('--shine', 0));
      if (!rimThrottle) glass.addEventListener('pointermove', (e) => {
        const r = glass.getBoundingClientRect();
        glass.style.setProperty('--mx', `${e.clientX - r.left}px`);
        glass.style.setProperty('--my', `${e.clientY - r.top}px`);
      });
      else {
        // (My albums) One rect read and one write per frame, however many pointer events arrive
        let gx = 0, gy = 0, queued = false;
        glass.addEventListener('pointermove', (e) => {
          gx = e.clientX; gy = e.clientY;
          if (queued) return;
          queued = true;
          requestAnimationFrame(() => {
            queued = false;
            const r = glass.getBoundingClientRect();
            glass.style.setProperty('--mx', `${gx - r.left}px`);
            glass.style.setProperty('--my', `${gy - r.top}px`);
          });
        }, { passive: true });
      }
    }

    // Glass a script makes later (the account chip and menu, toasts, new cards) lights up the first time the pointer reaches it
    const onOver = (e) => {
      const g = e.target.closest?.('.glass, .panel');
      if (!g || g.dataset.lit || g.closest('.album')) return;
      lightUp(g); g.style.setProperty('--shine', 1);
    };
    document.addEventListener('pointerover', onOver, { passive: true }); undo.push(() => document.removeEventListener('pointerover', onOver, { passive: true }));

    // ---- Buttons: fill floods in from where the cursor enters, label rolls, slight pull ----
    function rollButton(btn) {
      if (btn.querySelector('.btn-fill')) return;
      const inner = btn.innerHTML.trim();
      btn.innerHTML = `<span class="btn-fill" aria-hidden="true"></span><span class="btn-label"><span class="roll"><span>${inner}</span><span aria-hidden="true">${inner}</span></span></span>`;
      const origin = (e) => {
        const r = btn.getBoundingClientRect();
        btn.style.setProperty('--fx', `${e.clientX - r.left}px`);
        btn.style.setProperty('--fy', `${e.clientY - r.top}px`);
      };
      btn.addEventListener('pointerenter', origin);
      btn.addEventListener('pointerleave', (e) => { origin(e); btn.style.setProperty('--bx', '0px'); btn.style.setProperty('--by', '0px'); });
      if (useCursor) btn.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        btn.style.setProperty('--bx', `${Math.max(-3, Math.min(3, (e.clientX - r.left - r.width / 2) * .18))}px`);
        btn.style.setProperty('--by', `${Math.max(-2, Math.min(2, (e.clientY - r.top - r.height / 2) * .3))}px`);
      });
    }

    const lightExisting = () => document.querySelectorAll('.glass, .panel').forEach((g) => { if (!g.closest('.album')) lightUp(g); });
    const rollExisting = () => document.querySelectorAll('.btn').forEach(rollButton);

    let raf = 0, looping = null, wakeUntil = 0;
    undo.push(() => { cancelAnimationFrame(raf); raf = 0; });
    // While still, the loop sleeps once a frame has nothing left to draw (no frames at all: 0 per second), and wakes for
    // what can change the picture: a scroll (buttons drawn on the water move), a resize, the theme, the pointer, the
    // tab coming back, the setting itself. It then runs for a moment and sleeps again
    function wake() {
      wakeUntil = performance.now() + 700;
      if (!raf && looping) raf = requestAnimationFrame(looping);
    }
    for (const type of ['scroll', 'resize', 'pointermove', 'pointerdown', 'keydown']) addEventListener(type, () => { if (reduced) wake(); }, { passive: true });
    const onVisible = () => { if (!document.hidden) wake(); };
    document.addEventListener('visibilitychange', onVisible); undo.push(() => document.removeEventListener('visibilitychange', onVisible));
    const themeSeen = new MutationObserver(() => wake());
    themeSeen.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); undo.push(() => themeSeen.disconnect());
    function loop(onFrame) {
  // ---- One loop for everything that moves ----
    let last = performance.now();
    function frame(now) {
      const dt = Math.min(Math.max((now - last) / 1000, 0), .1);
      last = now;
      if (!document.hidden) {
        // The silk is behind everything: no point drawing it under a full-screen sheet, the album or the photo viewer
        if (!document.documentElement.classList.contains('has-dialog')) renderFluid(dt);
        if (useCursor) {
          rx = lerp(rx, pointer.x, .35); ry = lerp(ry, pointer.y, .35);
          if (Math.abs(pointer.x - rx) < .05 && Math.abs(pointer.y - ry) < .05) { rx = pointer.x; ry = pointer.y; }
          const lx = pointer.x - rx, ly = pointer.y - ry;
          const lens = root.classList.contains('cursor-hover') || root.classList.contains('cursor-drag');
          const s = lens ? 0 : Math.min(Math.hypot(lx, ly) / 50, .55);
          const tf = `translate3d(${rx}px, ${ry}px, 0) rotate(${lens ? 0 : Math.atan2(ly, lx)}rad) scale(${1 + s}, ${1 - s * .45})`;
          if (tf !== cursorEl._tf) cursorEl.style.transform = cursorEl._tf = tf;
                }
        if (onFrame) onFrame();
      }
      // Hidden tab: no frames until it is shown again (visibilitychange wakes it). Still: none once nothing is left to draw
      raf = document.hidden || (reduced && now > wakeUntil && !flow.dirty) ? 0 : requestAnimationFrame(frame);
    }
    looping = frame;
    wake();
    }

    // Takes everything off again (for when pages are swapped without a reload)
    const stop = () => {
      undo.splice(0).forEach((fn) => fn());
      try { if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) {}
    };

    return { pointer, useCursor, lightUp, rollButton, lightExisting, rollExisting, loop, stop };
}
