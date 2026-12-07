// Momento's app layer. Runs inside the live website, only in the Android app: MainActivity adds it to every
// momento.hexarch.org page (as Capacitor adds its own bridge, natively, so the site's security policy doesn't block
// it). The website itself is unchanged; on the web none of this runs.
//
//  - the Android back button closes the window on top (an album, a photo, a menu) before leaving the page
//  - the status bar icons follow the site's light or dark theme
//  - "Share" opens Android's share sheet (navigator.share, which Android's WebView lacks)
//  - links to other sites, and links that would open a new tab, open in a browser tab over the app
//  - photos downloaded from a selection are saved to the phone's Pictures (downloads from the server are handled
//    natively, in MainActivity)
//  - <html class="is-app"> and window.MomentoApp, so the site can tell (for later: hiding web-only bits)
(() => {
  if (window.__momentoApp) return;
  window.__momentoApp = true;
  const cap = window.Capacitor;
  if (!cap || !cap.Plugins) return;
  const P = cap.Plugins;
  const top = window.top === window;
  window.MomentoApp = { platform: 'android', bridge: 1 };
  // Added at the very start of each page, before <html> exists: what needs the page waits until it's there
  const whenPage = (fn) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn, { once: true }) : fn());
  whenPage(() => document.documentElement.classList.add('is-app'));

  // ---- Room for the status bar ----
  // The app runs edge to edge (the page goes under the status bar). The site's header already moves down by the
  // status bar's height (env(safe-area-inset-top)), but the page under it didn't, so the header covered each page's
  // title. The whole page moves down by the same amount: header and page line up as in a browser, where the inset
  // is 0. Added as soon as <head> exists, so the page doesn't jump after it first shows.
  const CSS = 'html body { padding-top: env(safe-area-inset-top, 0px); }';
  const addCss = () => {
    if (document.getElementById('momento-app-css')) return;
    const s = document.createElement('style');
    s.id = 'momento-app-css';
    s.textContent = CSS;
    document.head.append(s);
  };
  if (document.head) addCss();
  else new MutationObserver((_, watch) => { if (document.head) { watch.disconnect(); addCss(); } }).observe(document, { childList: true, subtree: true });

  // ---- Share sheet ----
  if (P.Share) {
    navigator.share = async (data = {}) => {
      try {
        await P.Share.share({ title: data.title || undefined, text: data.text || undefined, url: data.url || undefined, dialogTitle: data.title || 'Share' });
      } catch (err) {
        const e = new Error('Share cancelled'); e.name = 'AbortError'; throw e;   // what the site expects when people back out
      }
    };
    navigator.canShare = (data) => !!data && !data.files;
  }

  // ---- Links: other sites, and new tabs, open in a browser tab over the app ----
  // (inside the app a new tab would replace the page you're on, losing an open album or upload window)
  const SITE = location.hostname;
  document.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a || e.defaultPrevented) return;
    let u;
    try { u = new URL(a.getAttribute('href'), location.href); } catch { return; }
    // A photo downloaded from a selection: a file made in the page, saved natively
    if (u.protocol === 'blob:' && a.hasAttribute('download')) { e.preventDefault(); saveBlob(u.href, a.getAttribute('download') || 'photo'); return; }
    if (!/^https?:$/.test(u.protocol)) return;   // mailto:, tel: and the like: Android opens the right app
    const other = u.hostname !== SITE;
    if ((other || a.target === '_blank') && P.Browser) { e.preventDefault(); P.Browser.open({ url: u.href }); }
  }, true);
  const realOpen = window.open;
  window.open = function (url, target, features) {
    try {
      const u = new URL(url, location.href);
      if (/^https?:$/.test(u.protocol) && P.Browser) { P.Browser.open({ url: u.href }); return null; }
    } catch {}
    return realOpen.call(window, url, target, features);
  };

  // ---- Saving a file made in the page (blob:) to the phone, a piece at a time ----
  const PIECE = 3 * 1024 * 1024;   // bytes per message to Android
  async function saveBlob(href, name) {
    const files = P.MomentoFiles;
    if (!files) return;
    try {
      const blob = await (await fetch(href)).blob();
      const { id } = await files.start({ name, mime: blob.type || 'application/octet-stream' });
      for (let at = 0; at < blob.size; at += PIECE) {
        const data = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result).split(',')[1] || '');
          r.onerror = () => rej(r.error);
          r.readAsDataURL(blob.slice(at, at + PIECE));
        });
        await files.append({ id, data });
      }
      await files.finish({ id });
    } catch (err) {
      console.error('Momento app: saving the file failed', err);
      files.toast?.({ text: 'That photo couldn’t be saved. Try again.' });
    }
  }

  if (!top) return;   // the rest is for the page itself, not for albums opened in a frame inside it

  // ---- Status bar icons follow the theme (dark page: light icons) ----
  whenPage(() => {
    const root = document.documentElement;
    const paintBars = () => P.SystemBars?.setStyle({ style: root.dataset.theme === 'dark' ? 'DARK' : 'LIGHT' }).catch(() => {});
    new MutationObserver(paintBars).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    paintBars();
  });

  // ---- Back button ----
  // The window on top closes the way Escape closes it on a computer: a `cancel` event the site's own code handles
  // (with its closing animation); if nothing takes it, the window just closes. Then the page's own history; then
  // the app goes to the background (Android's usual behaviour on the first screen).
  const openDialogs = () => {
    const found = [...document.querySelectorAll('dialog[open]')];
    for (const f of document.querySelectorAll('iframe')) {
      try { found.push(...f.contentDocument.querySelectorAll('dialog[open]')); } catch {}
    }
    return found;
  };
  const openMenu = () => document.querySelector('[aria-expanded="true"][aria-haspopup], [aria-expanded="true"][aria-controls]');
  P.App?.addListener('backButton', ({ canGoBack }) => {
    const dialogs = openDialogs();
    const d = dialogs[dialogs.length - 1];
    if (d) {
      if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close();
      return;
    }
    const menu = openMenu();
    if (menu) {
      menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true }));
      if (menu.getAttribute('aria-expanded') === 'true') menu.click();   // a menu that only closes on a second tap
      return;
    }
    if (canGoBack) history.back();
    else P.App.minimizeApp();
  });
})();
