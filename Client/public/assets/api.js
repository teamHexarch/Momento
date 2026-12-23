// Where the Momento API lives, and one way to call it.
// - Live site (hexarch.org): the API is on its own address, api.hexarch.org.
// - Locally through the Momento server (localhost:4000): same address, so no prefix.
// - Locally through serve.mjs (localhost:3000): the API is the Momento server on port 4000.
// Clickjacking guard: Momento's pages may only be shown inside a frame by Momento itself (the album window on
// Social is one). Put in a frame by another site, the page stays blank, so it can't be used to trick people
// into clicking (GitHub Pages can't send the X-Frame-Options / frame-ancestors headers that would do this).
(() => {
  if (window.top === window.self) return;
  let ours = false;
  try { ours = window.top.location.origin === location.origin; } catch { /* another site: can't even read it */ }
  if (ours) return;
  document.documentElement.style.setProperty('visibility', 'hidden', 'important');
  try { window.top.location.replace(location.href); } catch { /* browsers may block this; the page stays blank */ }
})();

// Page-to-page transitions (glass.css @view-transition): when one is skipped (a second click, a hidden tab, the
// page already revealed) the browser rejects its promises, which shows up as an uncaught console error. The page
// itself is fine, so those rejections are caught here. This file loads in <head>, early enough for pagereveal.
for (const type of ['pageswap', 'pagereveal']) {
  addEventListener(type, (e) => {
    const vt = e.viewTransition;
    if (!vt) return;
    // Arriving through the page-to-page motion: the whole page already rises in, so the big title doesn't
    // rise a second time on its own (glass.css, :root.vt-in)
    if (type === 'pagereveal') document.documentElement.classList.add('vt-in');
    vt.ready?.catch(() => {});
    vt.finished?.catch(() => {});
    vt.updateCallbackDone?.catch(() => {});
  });
}

// Closing the photo picker without choosing makes the browser send "cancel" from the file field, and it travels up to the
// window the field is in, where "cancel" means Esc: the album closed, the QR scanner turned its camera off. It stops here.
window.addEventListener('cancel', (e) => { if (e.target instanceof HTMLInputElement && e.target.type === 'file') e.stopPropagation(); }, true);

// The header's section links: the highlight slides to the section pressed, then the page changes. The slide runs on the
// page you are leaving, which is idle, so it never stutters while the next page is starting up; that page then opens with
// its highlight already in the same place. (styles/design.css: .nav-glide)
(() => {
  const SLIDE = { duration: 240, easing: 'cubic-bezier(.3, .7, .2, 1)', fill: 'both' };
  let undo = null;
  // A page brought back with Back / Forward still shows the slid state: put it as it was
  addEventListener('pageshow', () => { undo?.(); undo = null; });
  addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest?.('.header .nav a.nav-item');
    if (!link || link.target || link.origin !== location.origin || link.pathname === location.pathname) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const nav = link.closest('.nav');
    const from = nav.querySelector(':scope > .nav-split.active, :scope > .nav-item[aria-current="page"], :scope > .nav-item.active')
      || nav.querySelector(':scope > .nav-split:has(> [aria-current="page"])');
    const to = link.closest('.nav-split') || link;
    if (!from || from === to || !nav.animate) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (undo) return;   // already on the way

    const items = [...nav.children];
    const before = items.map((el) => el.getBoundingClientRect());
    const look = getComputedStyle(from);
    const pill = document.createElement('span');
    pill.className = 'nav-glide';
    pill.setAttribute('aria-hidden', 'true');
    Object.assign(pill.style, { background: look.background, boxShadow: look.boxShadow, borderRadius: look.borderRadius });

    // Lay the bar out as the next page will have it (on phones only the current section shows its name)
    const marked = [...nav.querySelectorAll('[aria-current], .active')].map((el) => [el, el.getAttribute('aria-current'), el.classList.contains('active')]);
    for (const [el] of marked) { el.removeAttribute('aria-current'); el.classList.remove('active'); }
    link.setAttribute('aria-current', 'page');
    if (to !== link) to.classList.add('active');
    nav.classList.add('is-sliding');
    nav.append(pill);
    const after = items.map((el) => el.getBoundingClientRect());
    const box = nav.getBoundingClientRect();
    const edge = nav.clientLeft;
    const place = (r) => ({ left: `${r.left - box.left - edge}px`, top: `${r.top - box.top - nav.clientTop}px`, width: `${r.width}px`, height: `${r.height}px` });
    const moves = items.map((el, i) => el.animate([{ transform: `translateX(${before[i].left - after[i].left}px)` }, { transform: 'none' }], SLIDE));
    const glide = pill.animate([place(before[items.indexOf(from)]), place(after[items.indexOf(to)])], SLIDE);
    moves.push(glide);

    undo = () => {
      moves.forEach((a) => a.cancel());
      pill.remove();
      nav.classList.remove('is-sliding');
      link.removeAttribute('aria-current');
      to.classList.remove('active');
      for (const [el, current, active] of marked) { if (current) el.setAttribute('aria-current', current); if (active) el.classList.add('active'); }
    };
    glide.finished.then(() => location.assign(link.href), () => {});
  }, true);
})();

// Sliding a finger across a bar (phones, tablets): the main navigation and the segmented bars (filters, Light/Dark/System,
// sign-in tabs, how far to look). The highlight follows the finger and the item under it is chosen: a segmented bar picks
// as the finger crosses each choice (its own highlight slides), the navigation shows the highlight under the finger and
// opens that section when it lifts. A plain tap still works as before. (Computers use the library's own glass tabs.)
(() => {
  const BARS = '.header .nav, .acct-seg, .auth-tabs, .ev-reach, .tabs';
  let drag = null;
  const clean = () => { if (drag?.pill) { drag.pill.remove(); drag.nav?.classList.remove('is-sliding'); } drag = null; };
  addEventListener('pageshow', clean);
  const itemsOf = (bar) => bar.matches('.nav')
    ? [...bar.children].filter((el) => el.matches('.nav-item, .nav-split') && el.getBoundingClientRect().width > 0)
    : [...bar.querySelectorAll('button, .tab')].filter((el) => !el.disabled && !el.hidden && el.getBoundingClientRect().width > 0 && el.closest(BARS) === bar);
  const at = (items, x) => items.reduce((best, el) => { const r = el.getBoundingClientRect(); const d = x < r.left ? r.left - x : x > r.right ? x - r.right : 0; return !best || d < best.d ? { el, d } : best; }, null)?.el;
  const linkOf = (el) => el.matches('.nav-split') ? el.querySelector('.nav-home') : el;
  const place = (nav, pill, el) => {
    const box = nav.getBoundingClientRect(), r = el.getBoundingClientRect();
    Object.assign(pill.style, { left: `${r.left - box.left - nav.clientLeft}px`, top: `${r.top - box.top - nav.clientTop}px`, width: `${r.width}px`, height: `${r.height}px` });
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !e.isPrimary || drag) return;
    const bar = e.target.closest?.(BARS);
    if (!bar || document.documentElement.hasAttribute('data-glass')) return;
    const r = bar.getBoundingClientRect();
    if (r.width < 40 || (!bar.matches('.nav') && bar.scrollWidth > bar.clientWidth + 2)) return;   // a row that scrolls sideways keeps its scrolling
    drag = { bar, id: e.pointerId, x0: e.clientX, moved: false, last: null, nav: bar.matches('.nav') ? bar : null, pill: null, target: null };
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.abs(e.clientX - drag.x0) < 10) return;
      drag.moved = true;
      try { drag.bar.setPointerCapture(e.pointerId); } catch {}
      if (drag.nav) {
        const from = drag.nav.querySelector(':scope > .nav-split.active, :scope > .nav-item[aria-current="page"], :scope > .nav-item.active')
          || drag.nav.querySelector(':scope > .nav-split:has(> [aria-current="page"])');
        const look = from ? getComputedStyle(from) : null;
        drag.pill = document.createElement('span');
        drag.pill.className = 'nav-glide';
        drag.pill.setAttribute('aria-hidden', 'true');
        if (look) Object.assign(drag.pill.style, { background: look.background, boxShadow: look.boxShadow, borderRadius: look.borderRadius });
        drag.pill.style.transition = 'none';
        drag.nav.classList.add('is-sliding');
        drag.nav.append(drag.pill);
        if (from) { place(drag.nav, drag.pill, from); drag.pill.offsetWidth; }
        drag.pill.style.transition = 'left .22s cubic-bezier(.3, .7, .2, 1), width .22s cubic-bezier(.3, .7, .2, 1)';
        drag.target = from;
      }
    }
    const items = itemsOf(drag.bar), el = at(items, e.clientX);
    if (!el || el === drag.last) return;
    drag.last = el;
    navigator.vibrate?.(6);
    if (drag.nav) { drag.target = el; place(drag.nav, drag.pill, el); }
    else if (el.getAttribute('aria-checked') !== 'true' && el.getAttribute('aria-selected') !== 'true') el.click();
  }, true);
  const finish = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; 
    if (!d.moved) { drag = null; return; }
    // the tap that would follow a drag is not a choice of its own
    const quiet = (ev) => { ev.stopImmediatePropagation(); ev.preventDefault(); };
    addEventListener('click', quiet, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', quiet, { capture: true }), 400);
    if (e.type === 'pointercancel') { clean(); return; }
    if (d.nav) {
      const link = d.target && linkOf(d.target);
      if (link && link.href && link.pathname !== location.pathname && !link.target && link.origin === location.origin) setTimeout(() => location.assign(link.href), 200);
      else clean();
    } else drag = null;
  };
  document.addEventListener('pointerup', finish, true);
  document.addEventListener('pointercancel', finish, true);
})();

// Phones, tablets: a button is liquid under the finger. It squeezes, a pool of light follows the touch, and on lifting it
// springs back (styles/liquid.css, "a button is liquid under the finger"). Computers have the library's real glass instead.
(() => {
  const BUTTONS = '.btn, .todo-act, .s-change, .s-cancel, .s-delete-btn, .ab-btn, .ab-icon, .ab-act, .ab-tool, .ea-chip, .ev-link, .ev-follow, .ev-x, .ev-cover-btn, .as-save, .as-ghost, .as-mini, .mp-done, .m-copy, .m-toast-act, .auth-submit, .auth-alt, .auth-close, .auth-login, .acct-x, .acct-primary, .acct-ghost, .acct-photo-btn, .acct-actions button, .vgate-actions button, .album-code button, .join-scan, .gd-x, .mq-btn, .mq-x, .vw-btn, .vw-nav, .sf-top, .tool-icon, .rx-undo, .pa, .nl-login, .inbox-btn, .acct-btn, .modal-card:not(.album-card) .close, .bookmark, .ev-zoom button, .rv-chip, .ab-more';
  let held = null;
  const light = (e) => {
    if (!held) return;
    const r = held.getBoundingClientRect();
    held.style.setProperty('--mx', `${e.clientX - r.left}px`);
    held.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  const lift = () => {
    const el = held; held = null;
    document.removeEventListener('pointermove', light, true);
    if (!el) return;
    el.classList.remove('is-touched');
    void el.offsetWidth;
    el.classList.add('is-released');
    setTimeout(() => el.classList.remove('is-released'), 520);
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !e.isPrimary || document.documentElement.hasAttribute('data-glass')) return;
    const el = e.target.closest?.(BUTTONS);
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    lift();
    held = el;
    el.classList.remove('is-released');
    light(e);
    el.classList.add('is-touched');
    document.addEventListener('pointermove', light, true);
  }, { capture: true, passive: true });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, lift, true);
  // Press and hold a button, then move the finger: the glass follows it, as it follows the mouse on a computer. A finger that
  // moves off at once is scrolling the page and is left alone; one that rests on the button for a moment holds it, and the
  // page stays still while the glass is pulled around
  let hold = null;
  document.addEventListener('touchstart', (e) => {
    hold = null;
    if (e.touches.length !== 1 || document.documentElement.hasAttribute('data-glass')) return;
    const el = e.target.closest?.(BUTTONS);
    if (!el || el.disabled) return;
    const t = e.touches[0];
    hold = { el, x: t.clientX, y: t.clientY, held: false, timer: setTimeout(() => { if (hold) hold.held = true; }, 180) };
  }, { capture: true, passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!hold) return;
    if (hold.held) { if (e.cancelable) e.preventDefault(); return; }
    const t = e.touches[0];
    if (Math.hypot(t.clientX - hold.x, t.clientY - hold.y) > 8) { clearTimeout(hold.timer); hold = null; }
  }, { capture: true, passive: false });
  const letGo = () => { if (hold) clearTimeout(hold.timer); hold = null; };
  document.addEventListener('touchend', letGo, true);
  document.addEventListener('touchcancel', letGo, true);
})();

// Lighter when the computer can't keep up: frame times are watched once the page has settled; when a third of the frames in two
// stretches in a row miss their slot, the page goes "lite" for the rest of the visit (html.perf-lite, and a momento:lite event):
// the water draws smaller and a little less often, the header's glass wakes only under the pointer, and nothing is blurred.
// It never switches back by itself, so it doesn't flicker between the two.
(() => {
  const root = document.documentElement;
  const go = () => { if (root.classList.contains('perf-lite')) return; root.classList.add('perf-lite'); try { sessionStorage.setItem('momento-lite', '1'); } catch {} dispatchEvent(new Event('momento:lite')); };
  try { if (sessionStorage.getItem('momento-lite') === '1') { root.classList.add('perf-lite'); return; } } catch {}
  const start = performance.now();
  let last = 0, frames = [], strikes = 0, watching = false;
  // Still (html.motion-still: less motion asked for): nothing moves, so nothing is
  // watched and no frames are asked for; it starts again when motion comes back (assets/effects motion.js tells)
  const watch = () => { if (!watching && !root.classList.contains('perf-lite') && !root.classList.contains('motion-still')) { watching = true; last = 0; requestAnimationFrame(tick); } };
  addEventListener('momento:still', () => setTimeout(watch, 50));
  addEventListener('storage', () => setTimeout(watch, 50));
  const tick = (t) => {
    if (root.classList.contains('perf-lite') || root.classList.contains('motion-still')) { watching = false; return; }
    if (document.hidden) { last = 0; requestAnimationFrame(tick); return; }
    if (last && t - start > 4000) frames.push(t - last);
    last = t;
    if (frames.length >= 90) {
      const slow = frames.filter((d) => d > 24).length / frames.length;
      strikes = slow > 0.33 ? strikes + 1 : 0;
      frames = [];
      if (strikes >= 2) { go(); return; }
    }
    requestAnimationFrame(tick);
  };
  watch();
})();

// A page opens whole: on screens that get the library's glass, the page and the header's controls stay hidden until the
// glass is in place (GlassKit takes html.kit-wait off), at most 0.7 s, so the half-drawn moment in between is never seen
// (it showed while moving from one section to another). Phones have little glass and open at once.
(() => {
  const root = document.documentElement;
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  root.classList.add('kit-wait');
  setTimeout(() => root.classList.remove('kit-wait'), 700);
})();

// The site's own pointer (the ring) stays above lists that open over the page. Those lists live in the browser's "top
// layer", above everything else, so the ring disappeared under them and the plain mouse showed instead. The ring is put in
// the top layer too (a popover that is always open) and lifted back above each list as it opens. Windows that block the
// page (modal dialogs) bring back the ordinary mouse instead (styles/liquid.css)
(() => {
  const ready = () => {
    const ring = document.getElementById('cursor');
    if (!ring || typeof ring.showPopover !== 'function') return;
    ring.setAttribute('popover', 'manual');
    const lift = () => { try { if (ring.matches(':popover-open')) ring.hidePopover(); ring.showPopover(); } catch {} };
    lift();
    document.addEventListener('toggle', (e) => { if (e.target !== ring && e.newState === 'open') lift(); }, true);
    // Over an open list the ordinary mouse is shown and the ring steps aside (styles/liquid.css): always visible there
    // (checked on every movement too, so it can never be left in the wrong state)
    const overList = (e) => document.documentElement.classList.toggle('cursor-native', !!e.target.closest?.('[data-glass-popup]'));
    for (const t of ['pointerover', 'pointermove']) document.addEventListener(t, overList, { capture: true, passive: true });
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', ready); else ready();
})();

(() => {
  const self = document.currentScript;
  // A page opened straight from the folder (file://) counts as local too, so double-clicking
  // albums.html shows the sample albums
  const local = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  window.MOMENTO_API = !local ? 'https://api.hexarch.org' : location.port === '4000' ? '' : 'http://localhost:4000';
  // Where invite links are made (/s/CODE for an album, /g/CODE for a group): the website's own address, whose web server hands them to the
  // API (QA MOM-058); anywhere else (a local copy, the old host) the API's own address, which has always answered them too
  window.MOMENTO_SHARE = location.hostname === 'momento.hexarch.org' ? location.origin : window.MOMENTO_API;
  // The Terms and Privacy Policy version people agree to (the Privacy Policy's "Last updated" date): sign-up and Google
  // send it (components/home/authLogic.ts), and agreeing to upload to an album is remembered against it (assets/event.js)
  window.MOMENTO_TERMS_VERSION = '2026-11-20';
  // Logging out takes this device off push first (audit 11), so a shared or lost phone stops getting notifications
  window.momentoDropPush = async () => {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const sub = await reg?.pushManager?.getSubscription();
      if (!sub) return;
      await window.momentoFetch('/api/notifications/push', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
      await sub.unsubscribe();
    } catch (err) {}
  };
  // fetch, aimed at the API and carrying the login cookie (needed when the API is another address)
  // Who is signed in (/api/auth/me) and the server's settings (/api/config) are asked for once per page: every part
  // of the page that wants them shares the one answer (each gets its own copy of the response). Logging in or out,
  // signing up or changing the account asks again next time; { fresh: true } always does
  const shared = new Map();
  const ONCE = new Set(['/api/auth/me', '/api/config']);
  const send = (path, opts) => fetch(window.MOMENTO_API + path, { credentials: 'include', ...opts });
  // ---- Signed out (QA MOM-055/056) ----
  // Logging out or deleting the account wipes what this browser kept for that account (groups, bell, drafts…); what
  // belongs to the device stays (theme, motion, language, pointer, range). Other open tabs are told and reload signed out;
  // a tab also checks when it comes back into view, and any call answered "not signed in" does the same
  const KEEP = /^momento([-.](settings|theme|lang|dev|dev-state|lite|pointer|scan-range|night|camera|camera-asked|hero-prints|swiped|intro.*|flash|pt|notify-nearby|nearby-seen|photo-sort|social-tab))$/;
  const forget = () => {
    for (const store of [localStorage, sessionStorage]) {
      try { Object.keys(store).filter((k) => /^momento[-.:]/.test(k) && !KEEP.test(k.split(':')[0])).forEach((k) => store.removeItem(k)); } catch (e) {}
    }
  };
  const signedInHere = () => { try { return !!sessionStorage.getItem('momento-account'); } catch (e) { return false; } };
  const nowOut = () => { if (!signedInHere()) return; forget(); location.reload(); };
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('momento-auth') : null;
  if (channel) channel.onmessage = (e) => { if (e.data === 'out') nowOut(); };
  let checkedAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !signedInHere() || Date.now() - checkedAt < 30000) return;
    checkedAt = Date.now();
    window.momentoFetch('/api/auth/me', { fresh: true }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && !d.user) nowOut(); }).catch(() => {});
  });
  const after = (path, method, answer) => answer.then((r) => {
    if (r.ok && ((method === 'POST' && path === '/api/auth/logout') || (method === 'DELETE' && path === '/api/auth/me'))) { forget(); channel?.postMessage('out'); }
    // Only the server's "please log in" (code login-required) means the login has ended: a wrong staff code or a wrong
    // password are 401 too, and must not sign anyone out
    else if (r.status === 401 && signedInHere()) r.clone().json().then((body) => { if (body?.code === 'login-required') nowOut(); }).catch(() => {});
    return r;
  });
  window.momentoFetch = (path, opts = {}) => {
    const method = String(opts.method || 'GET').toUpperCase();
    if (method !== 'GET' && path.startsWith('/api/auth/')) shared.delete('/api/auth/me');
    if (method !== 'GET' || !ONCE.has(path) || opts.body || opts.signal) return after(path, method, send(path, opts));
    const { fresh, ...rest } = opts;
    let answer = fresh ? null : shared.get(path);
    if (!answer) {
      answer = send(path, rest);
      shared.set(path, answer);
      // a failed answer isn't kept: the next ask tries again
      answer.then((r) => { if (!r.ok && shared.get(path) === answer) shared.delete(path); }, () => { if (shared.get(path) === answer) shared.delete(path); });
    }
    return answer.then((r) => r.clone());
  };
  window.momentoApi = async (path, opts = {}) => {
    let response;
    try { response = await window.momentoFetch(path, opts); }
    catch (err) {
      // No answer at all (server not running, offline, blocked): say so in plain words, not "Failed to fetch"
      if (err.name === 'AbortError') throw err;
      const error = new Error(local
        ? 'Can’t reach the Momento server on this computer. Start it (in Server: npm run dev), or add ?dev to the address to try the site with sample albums.'
        : 'Can’t reach Momento right now. Check your internet connection and try again.');
      error.status = 0;
      error.code = 'offline';
      throw error;
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      // The server writes its messages in English: shown in the page's language (assets/i18n.js; the English stays
      // in error.serverMessage, with error.code for code that needs to tell errors apart)
      const said = data.error || 'The request failed. Please try again.';
      const error = new Error(window.Momento?.i18n?.t ? window.Momento.i18n.t(said) : said);
      error.serverMessage = said;
      error.status = response.status;
      error.code = data.code;
      if (data.code === 'session_limit' || data.code === 'SESSION_LIMIT_REACHED') { error.challenge = data.challenge; error.devices = data.devices; error.pendingLoginToken = data.pendingLoginToken; }
      // An error on our side comes with a reference the team can find in the log (the message says it, small)
      if (response.status >= 500 && data.requestId) error.message += ` (Reference ${String(data.requestId).slice(0, 8)})`;
      error.requestId = data.requestId;
      error.retryAt = data.retryAt;
      error.data = data;   // anything else the server sent with it (e.g. the current termsVersion)
      throw error;
    }
    // A Google profile photo address can't be shown (the security policy loads pictures only from Momento); the
    // server copies them into its own storage, and until then the site shows initials
    const scrub = (v, depth = 0) => {
      if (!v || typeof v !== 'object' || depth > 6) return;
      if (Array.isArray(v)) { v.forEach((x) => scrub(x, depth + 1)); return; }
      for (const k of Object.keys(v)) {
        const x = v[k];
        if (typeof x === 'string') { if (/avatar/i.test(k) && /^https:\/\/[\w-]+\.googleusercontent\.com\//.test(x)) v[k] = ''; }
        else scrub(x, depth + 1);
      }
    };
    scrub(data);
    return data;
  };
  window.momentoJson = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  // The rule for a person's name, the same one the server applies (Server/src/utils/text.js, cleanName): letters in any script
  // with single spaces, hyphens or apostrophes between them. Returns '' when the name is fine, or what to tell the person.
  // (A name already saved before the rule is accepted as it is: pass it as "saved".)
  window.momentoNameProblem = (name, saved) => {
    const s = String(name || '').replace(/\s+/g, ' ').trim().normalize('NFC');
    if (!s) return 'Enter your name so guests know who added each photo.';
    if (saved !== undefined && s === String(saved).normalize('NFC')) return '';
    return /^[\p{L}\p{M}]+(?:[ '’-][\p{L}\p{M}]+)*$/u.test(s) ? '' : 'Names can only use letters, spaces, hyphens and apostrophes.';
  };

  // The rule for a group's name, the same one the server applies (Server/src/utils/text.js, GROUP_NAME_RE): letters, numbers, spaces, emoji
  // and . , ’ - & ! ? ( ) :  Returns '' when fine. (A name saved before the rule is accepted as it is: pass it as "saved".)
  window.momentoGroupNameProblem = (name, saved) => {
    const s = String(name || '').replace(/\s+/g, ' ').trim().normalize('NFC');
    if (!s) return 'Give the group a name.';
    if (saved !== undefined && s === String(saved).normalize('NFC')) return '';
    return /^[\p{L}\p{M}\p{N}\p{Extended_Pictographic}\u200d\ufe0f '’.,&!?():-]+$/u.test(s) ? '' : 'Group names can only use letters, numbers, spaces, emoji and the marks . , ’ - & ! ? ( ) :';
  };

  // The notifications bell (assets/inbox.js) only appears once the server has answered, which pushed the
  // header sideways a moment after a reload. When it was beside the account chip earlier in this tab, its
  // place is held from the first paint instead (glass.css, .bell-ready)
  try {
    if (sessionStorage.getItem('momento-account') && sessionStorage.getItem('momento-bell') === '1') document.documentElement.classList.add('bell-ready');
  } catch (e) {}

  // Dev preview: assets/devpreview.js answers the API calls with sample albums and photos, so every
  // page works with no server. It's on by default for the local preview (node serve.mjs, port 3000),
  // on this computer or a phone on the same Wi-Fi. ?dev=off turns it off, ?dev turns it back on,
  // ?dev=reset starts the sample data again. The integrated local server always uses the real API.
  if (location.port === '4000') return;
  try {
    const lan = local || /^(192\.168|10)\.\d+\.\d+(\.\d+)?$|^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$|\.local$/.test(location.hostname);
    const q = new URLSearchParams(location.search).get('dev');
    if (lan && q !== null) localStorage.setItem('momento-dev', q === 'off' ? '0' : '1');
    const saved = localStorage.getItem('momento-dev');
    const on = saved === '1' || (saved !== '0' && location.port !== '4000');
    if (lan && on && self && self.src) {
      document.write('<script src="' + self.src.replace(/api\.js(\?.*)?$/, 'devpreview.js') + '"><\/script>');
    }
  } catch (e) {}
})();
