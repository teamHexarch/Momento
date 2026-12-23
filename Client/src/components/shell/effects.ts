'use client';

import { useEffect } from 'react';
import { reducedMotion } from './core';
import { isReduced, onMotion } from '../effects/motion.js';
import { onLegacyReady } from '@/lib/legacy';

/**
 * The shell's page effects as hooks. Each starts on mount and undoes everything on unmount (listeners, timers, the
 * animation frame, observers). The drawing code is the old shared script's, unchanged.
 */

const IDS = [1062, 1011, 1027, 64, 1047, 1012, 177, 1025, 91, 1040, 1015, 1035, 1005, 1043, 1050, 1054, 1058, 1060, 1068, 1074];
const TILT = [-9, 6, -5, 10, -12, 4, -7, 8, -3, 12, -10, 5];
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * The thread: a faint string draws itself down each side of the page as you scroll, with small see-through polaroids hung
 * along it.
 * The page marks the container: <div class="trail" data-trail data-avoid="selectors to keep clear" data-pad="26">.
 * A print is only hung where its box clears the avoided content and every line of text, picture and control.
 *
 * `mainLoop` (Home): the home page's own animation loop tells it the scroll position (window.stringScrolled, read
 * before any writes in the frame) and runs its step (window.stringTick, in the write phase), so it never forces a layout.
 */
export function useTrail(mainLoop: boolean) {
  useEffect(() => {
    const host = document.querySelector<HTMLElement>('[data-trail]');
    if (!host) return;
    const wrap = host.parentElement!;
    // Still: the device asks for less motion (effects/motion.js). The string is
    // then drawn in full and does not follow the scroll; it moves again if the setting is turned off while the page is open
    let reduced = isReduced();
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'trail-svg');
    // Two strings, one down each margin
    type Strand = { path: SVGPathElement; lut: [number, number][]; len: number; target: number; drawn: number };
    type Print = { el: HTMLElement; side: number; l: number; on: boolean };
    const strands: Strand[] = [0, 1].map(() => {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('class', 'trail-line'); svg.append(path);
      return { path, lut: [], len: 0, target: 0, drawn: 0 };
    });
    let prints: Print[] = [], raf = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let builtW = -1, builtH = -1, builtVH = -1;
    const key = (side: number, l: number) => side + ':' + Math.round(l);

    function build() {
      const wr = wrap.getBoundingClientRect(), W = wrap.offsetWidth, H = wrap.offsetHeight;
      builtW = W; builtH = H; builtVH = innerHeight;
      // Prints from the last build. With the same width a string is the same curve (only its end moves), so a print
      // at the same point along it is kept as it is instead of disappearing and reappearing
      const old = new Map(prints.map((p) => [key(p.side, p.l), p]));
      prints = [];
      const small = innerWidth < 700, pad = +(host!.dataset.pad || 0) || 26;
      // (MOM-067) The strings live in the margins only: between the edge of the screen and the page's column (the
      // footer is as wide as the column on every page). Where a margin is too narrow (a window under about 1200 px) it has none.
      const foot = wrap.querySelector<HTMLElement>('.site-foot');
      const fr = foot?.getBoundingClientRect();
      const bands: [number, number][] = [[10, fr ? fr.left - wr.left - 14 : -1], [fr ? fr.right - wr.left + 14 : W, W - 10]];
      if (small || innerWidth < 1200 || bands.every(([a, b]) => b - a < 30)) {
        host!.replaceChildren();
        for (const s of strands) { s.lut = []; s.len = s.drawn = s.target = 0; }
        return;
      }
      if (!host!.contains(svg)) host!.replaceChildren(svg);
      svg.setAttribute('width', String(W)); svg.setAttribute('height', String(H)); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

      // The content to keep clear of, measured once, relative to the page
      const blocks: { l: number; t: number; r: number; b: number }[] = [];
      const keep = (b: DOMRect, p: number) => { if (b.width > 1 && b.height > 1) blocks.push({ l: b.left - wr.left - p, t: b.top - wr.top - p, r: b.right - wr.left + p, b: b.bottom - wr.top + p }); };
      const sel = host!.dataset.avoid || '';
      if (sel) wrap.querySelectorAll(sel).forEach((el) => keep(el.getBoundingClientRect(), pad));
      wrap.querySelectorAll('img, svg, video, canvas, input, textarea, select, button, .btn').forEach((el) => {
        if (!host!.contains(el) && (el.tagName !== 'svg' || !el.parentElement!.closest('svg'))) keep(el.getBoundingClientRect(), 8);
      });
      // (Text is not measured any more: the strings and their prints are only in the margins, and the text is in the column.
      // Measuring every line of text on the page was most of the cost of a build.)
      const hits = (x: number, y: number, w: number, h: number) => blocks.some((b) => x + w > b.l && x < b.r && y + h > b.t && y < b.b);

      bands.forEach(([band0, band1], side) => {
        const s = strands[side];
        s.lut = [];
        if (band1 - band0 < 30) { s.path.setAttribute('d', ''); s.len = s.drawn = s.target = 0; return; }
        // A gentle wave down the margin, from below the first screen to the bottom edge of the page (where it runs off).
        // The right one starts a little lower and waves out of step, so the two don't look stamped
        const y0 = innerHeight * (side ? 1.05 : 0.85), y1 = H;
        const cx = (band0 + band1) / 2, amp = (band1 - band0) / 2;
        const wave = side
          ? (y: number) => -(0.72 * Math.sin(y / 80 + 2.1) + 0.28 * Math.sin(y / 27 + 3))
          : (y: number) => 0.72 * Math.sin(y / 80) + 0.28 * Math.sin(y / 27 + 1);
        // The points are kept as numbers and the lengths worked out here: asking the SVG path for a point (getPointAtLength)
        // walks the whole path every time, and doing it hundreds of times per build used up half the processor on slow computers
        const px: number[] = [], py: number[] = [], cum: number[] = [];
        for (let y = y0; y <= y1; y += 6) {
          const x = cx + amp * wave(y);
          if (px.length) cum.push(cum[cum.length - 1] + Math.hypot(x - px[px.length - 1], y - py[py.length - 1])); else cum.push(0);
          px.push(x); py.push(y);
        }
        if (px.length < 2) { s.path.setAttribute('d', ''); s.len = s.drawn = s.target = 0; return; }
        s.path.setAttribute('d', 'M' + px.map((x, i) => `${x.toFixed(1)},${py[i].toFixed(1)}`).join(' L'));
        const len = s.len = cum[cum.length - 1];
        s.path.style.strokeDasharray = String(len);
        // The point a given distance along the string (the cumulative lengths are in order, so a binary search finds it)
        const pointAt = (l: number) => {
          let lo = 0, hi = cum.length - 1;
          while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < l) lo = mid + 1; else hi = mid; }
          const i = Math.max(1, lo), span = cum[i] - cum[i - 1] || 1, t = clamp((l - cum[i - 1]) / span, 0, 1);
          return { x: px[i - 1] + (px[i] - px[i - 1]) * t, y: py[i - 1] + (py[i] - py[i - 1]) * t };
        };
        // Length against the furthest point reached so far, so the loops don't confuse the search
        let maxY = -Infinity;
        for (let i = 0; i <= 600; i++) {
          const l = len * i / 600;
          maxY = Math.max(maxY, pointAt(l).y);
          s.lut.push([l, maxY]);
        }

        // Hang a print every so often along the string, wherever there is room for it
        const gap = small ? 80 : 90, kept: { x: number; y: number }[] = [];
        let k = 0;
        for (let l = 140; l < len - 40; l += gap) {
          const p = pointAt(l), q = pointAt(l + 4);
          const pw = (small ? 30 : 36) + (k % 3) * 4, ph = pw + 9;
          const x = p.x - pw / 2, y = p.y - 2;
          if (x < band0 - 4 || x + pw > band1 + 4 || y < 80 || y + ph > H - 40 || hits(x, y, pw, ph)) continue;
          // Not too near the last one: prints are an accent on the string, not a row of photos
          if (kept.some((o) => Math.hypot(o.x - x, o.y - y) < 150)) continue;   // (in a narrow margin there is room for few)
          kept.push({ x, y });
          // It hangs under the string, leaning a little with the string's direction
          const dev = ((Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI - 90 + 540) % 360) - 180;
          const css = `--x:${x.toFixed(1)}px;--y:${y.toFixed(1)}px;--w:${pw}px;--r:${(clamp(dev * 0.25, -14, 14) + TILT[(k + side * 5) % TILT.length] * 0.5).toFixed(1)}deg;--sway:${(k % 4) * -1.3 - side}s`;
          const same = old.get(key(side, l));
          if (same && same.el.style.cssText.replace(/\s/g, '') === css.replace(/\s/g, '')) {
            old.delete(key(side, l));
            prints.push(same);
          } else {
            const el = document.createElement('span');
            el.className = 'tp';
            el.style.cssText = css;
            el.innerHTML = `<img src="assets/photos/${IDS[(k + side * 9) % IDS.length]}-96.webp" alt="" loading="lazy" decoding="async" draggable="false">`;
            host!.append(el);
            prints.push({ el, side, l, on: false });
          }
          k++;
        }
        s.drawn = reduced ? len : Math.min(s.drawn, len);
      });
      // Prints that no longer fit fade out (their .is-on transition) instead of vanishing
      for (const p of old.values()) {
        p.el.classList.remove('is-on');
        setTimeout(() => p.el.remove(), reduced ? 400 : 700);
      }
      retarget();
      write();
      if (moving()) kick();
    }

    // How far along a string the reading line (a little above the bottom of the screen) has got
    function aim(s: Strand, sy: number) {
      if (!s.lut.length) return 0;
      const y = sy + innerHeight * 0.7;
      let lo = 0, hi = s.lut.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (s.lut[mid][1] < y) lo = mid + 1; else hi = mid; }
      return s.lut[lo][0];
    }
    // Sets where both strings should reach; says whether that changed
    function retarget(sy = scrollY) {
      let changed = false;
      for (const s of strands) { const to = reduced ? s.len : aim(s, sy); if (to !== s.target) { s.target = to; changed = true; } }
      return changed;
    }
    const moving = () => strands.some((s) => s.drawn !== s.target);
    function write() {
      for (const s of strands) s.path.style.strokeDashoffset = (s.len - s.drawn).toFixed(1);
      for (const p of prints) {
        const on = p.l <= strands[p.side].drawn;
        if (on !== p.on) { p.on = on; p.el.classList.toggle('is-on', on); }
      }
    }
    // The strings ease toward the reading line; the loop stops as soon as they get there
    function step() {
      for (const s of strands) { const d = s.target - s.drawn; s.drawn = Math.abs(d) < 0.5 ? s.target : s.drawn + d * 0.2; }
      write();
    }
    function tick() { raf = 0; step(); if (moving()) raf = requestAnimationFrame(tick); }
    const kick = mainLoop ? () => {} : () => { if (!raf) raf = requestAnimationFrame(tick); };

    const w = window as unknown as { stringTick?: () => void; stringScrolled?: (sy: number) => void };
    const onScroll = () => { if (reduced) return; if (retarget()) kick(); };
    if (mainLoop) {
      w.stringTick = () => { if (moving()) step(); };
      w.stringScrolled = (sy) => { if (reduced) return; if (retarget(sy)) kick(); };
    } else addEventListener('scroll', onScroll, { passive: true });
    const stopMotion = onMotion((_water: boolean, less: boolean) => {
      reduced = less;
      retarget();
      if (reduced) { for (const s of strands) s.drawn = s.len; write(); } else kick();
    });
    // Measuring the page is a long task, so it runs when the browser is idle, never in the middle of an animation
    const idle = (fn: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(fn, 0));
    const soon = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => idle(build), ms); };
    // Only a real change of size rebuilds it: a width change, or the page growing or shrinking by more than a little
    // (content arriving, a section opening). Small changes left the string and its prints jumping for nothing.
    const ro = new ResizeObserver(() => {
      if (builtW < 0) { soon(250); return; }
      const W = wrap.offsetWidth, H = wrap.offsetHeight;
      if (W !== builtW || Math.abs(H - builtH) > 40 || Math.abs(innerHeight - builtVH) > 80) soon(250);
    });
    ro.observe(wrap);
    // Text that is still rising into place when the page first measures is measured again once it has settled
    const later = (ms: number) => () => soon(ms);
    const onLoad = later(1800), onIntroEnd = later(1600);
    // (the page's load, as the old scripts see it: once they have all run)
    const cancelLoad = onLegacyReady(onLoad);
    document.addEventListener('momento:intro-end', onIntroEnd);

    return () => {
      removeEventListener('scroll', onScroll);
      stopMotion();
      cancelLoad();
      document.removeEventListener('momento:intro-end', onIntroEnd);
      ro.disconnect();
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      if (w.stringTick) delete w.stringTick;
      if (w.stringScrolled) delete w.stringScrolled;
      host.replaceChildren();
    };
  }, [mainLoop]);
}

/**
 * Leaving a page, in browsers that can't cross-fade between pages themselves: the page fades and lifts away
 * (CSS .is-leaving), then the next one loads. (Browsers with View Transitions do this on their own.)
 */
/** "Skip to content": the first thing a keyboard or screen reader reaches, so the header's links can be skipped */
export function useSkipLink() {
  useEffect(() => {
    const main = document.querySelector<HTMLElement>('main');
    if (!main || document.querySelector('.skip-link')) return;
    main.id ||= 'main-content';
    main.tabIndex = -1;
    const link = document.createElement('a');
    link.className = 'skip-link';
    link.href = '#' + main.id;
    link.textContent = 'Skip to content';
    // (not a hash change: some pages open things from the address's #…)
    link.addEventListener('click', (e) => { e.preventDefault(); main.focus(); main.scrollIntoView(); });
    document.body.prepend(link);
    return () => link.remove();
  }, []);
}

export function usePageLeave() {
  useEffect(() => {
    const root = document.documentElement;
    const ptFile = location.protocol === 'file:';
    if (('CSSViewTransitionRule' in window && !ptFile) || reducedMotion()) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return; // other sites, mailto:, same-page anchors
      e.preventDefault();
      root.classList.add('is-leaving');
      // The next page reads this mark and rises in (headScripts.ts, is-arriving), so the switch is one motion out and in
      try { sessionStorage.setItem('momento-pt', '1'); } catch {}
      if (ptFile) root.classList.add('pt-file');
      // The next page starts loading straight away; this page keeps fading out while it does (it used to wait 240 ms
      // before even asking for it). One frame first, so the fade has started before the browser is busy navigating.
      requestAnimationFrame(() => { location.href = url.href; });
    };
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) root.classList.remove('is-leaving'); }; // back from the page cache
    document.addEventListener('click', onClick);
    addEventListener('pageshow', onShow);
    return () => { document.removeEventListener('click', onClick); removeEventListener('pageshow', onShow); };
  }, []);
}

/** Popup cards catch the pointer light too (they're created later, so it listens on the page) */
export function useCardLight() {
  useEffect(() => {
    const SEL = '.auth-card, .modal-card, .acct-card, .vgate-card';
    let el: HTMLElement | null = null, x = 0, y = 0, queued = false, raf = 0;
    const onMove = (e: PointerEvent) => {
      const card = (e.target as Element).closest ? (e.target as Element).closest<HTMLElement>(SEL) : null;
      if (card !== el) { if (el) el.style.setProperty('--shine', '0'); el = card; if (el) el.style.setProperty('--shine', '1'); }
      if (!el) return;
      x = e.clientX; y = e.clientY;
      if (queued) return;
      queued = true;
      raf = requestAnimationFrame(() => {
        queued = false;
        if (!el) return;
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', `${x - r.left}px`);
        el.style.setProperty('--my', `${y - r.top}px`);
      });
    };
    addEventListener('pointermove', onMove, { passive: true });
    return () => { removeEventListener('pointermove', onMove); cancelAnimationFrame(raf); };
  }, []);
}

/**
 * The nav gives no extra nudge on arrival: it happened only on a section's first visit, so sections moved differently.
 * The one movement is the highlight sliding as you press a section (public/assets/api.js).
 */
export function flourish() {}
export function useFlourish() {
  useEffect(() => {
    if (document.documentElement.dataset.page === 'home') return;
    let t: ReturnType<typeof setTimeout> | undefined;
    // 250 ms after the page's load, as the old scripts see it (once they have all run)
    const cancel = onLegacyReady(() => { t = setTimeout(flourish, 250); });
    return () => { cancel(); clearTimeout(t); };
  }, []);
}
