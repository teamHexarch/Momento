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

(() => {
  const self = document.currentScript;
  // A page opened straight from the folder (file://) counts as local too, so double-clicking
  // albums.html shows the sample albums
  const local = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  window.MOMENTO_API = !local ? 'https://api.hexarch.org' : location.port === '4000' ? '' : 'http://localhost:4000';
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
  window.momentoFetch = (path, opts = {}) => fetch(window.MOMENTO_API + path, { credentials: 'include', ...opts });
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
