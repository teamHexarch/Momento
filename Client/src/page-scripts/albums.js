/* My albums: the page's own behaviour (moved from public/legacy/albums-1.js).
   The code is the original, unchanged: it still drives the server-rendered markup by id and class. It is started by
   <AlbumsScripts> (through LegacyScripts) at the point the first old script used to run, so its DOMContentLoaded and load
   listeners still run in their original order. Converting it into React components is the next step for this page. */
/* eslint-disable */
import { createPageEffects } from '@/components/effects/pageEffects.js';
import installEmoji from './emoji.js';
import installGames from './games.js';

export default function start() {
  installGames(); // the Games button and window in event albums (./games.js)
  installEmoji(); // window.MomentoEmoji, the reaction list: read as this code starts (it was the script before it)
  // ======== from albums-1.js ========
    const still =matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = matchMedia('(pointer: fine)').matches;
    const root = document.documentElement;
    const lerp = (a, b, t) => a + (b - a) * t;
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const easeOut = (v) => 1 - Math.pow(1 - v, 3);
    const OUT = 'cubic-bezier(.16, 1, .3, 1)';

    // ---- Cursor, silk background, glass light, buttons, and the loop: src/components/effects/pageEffects.js ----
    const fx = createPageEffects({ rimThrottle: true });
    const { pointer, useCursor, lightUp, rollButton } = fx;
    // The viewport height, kept current (the scroll effects below use it)
    let vh = innerHeight;
    addEventListener('resize', () => { vh = innerHeight; });

    // ---- Albums ----
    const ALBUMS = [];
    const fromStore = (a) => ({ ...a, place: (window.Momento?.event?.isPlaceholder?.(a.place) ? '' : a.place), status: a.status === 'upcoming' ? 'new' : a.status, pics: a.pics || [], photos: a.photos || 0, mine: a.mine || 0, guests: a.guests || 0 });
    const TODAY = new Date();
    const daysTo = (d) => Math.round((new Date(d + 'T12:00') - TODAY) / 864e5);
    const closesIn = (a) => daysTo(a.closes);
    const inDays = (n) => n <= 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days';
    // Small pictures: when the server sends a 320px "mini" (miniUrl) beside the 600px thumbnail, the browser picks
    // whichever suits the space (srcset); until then this is just the thumbnail, as before. sizes: how wide it shows
    const GRID_SIZES = '(max-width: 699px) 34vw, (max-width: 999px) 20vw, 170px';
    function smallImg(p, fallback, sizes = GRID_SIZES) {
      const thumb = p.thumbnailUrl || fallback || p.url || '';
      if (!p.miniUrl) return `src="${esc(thumb)}"`;
      return `src="${esc(p.miniUrl)}" srcset="${esc(p.miniUrl)} 320w, ${esc(thumb)} 600w" sizes="${sizes}"`;
    }
    const pic = (id, w = 600, h = Math.round(w * .8)) => (typeof id === 'string' ? id : `https://picsum.photos/id/${id}/${w}/${h}`);
    // The album's cover: the host's own image while it's upcoming, then its most loved photo (the server decides)
    // (the first photo in the server's order, whatever order the album window is showing them in)
    const coverPic = (a) => { if (a.cover?.thumbUrl) return a.cover.thumbUrl; const i = (a.photoItems || []).findIndex((p) => p._o === 0); return a.pics?.[i >= 0 ? i : 0] || null; };
    const fmtDate = (d) => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
    const num = (n) => n.toLocaleString('en-GB');
    // a phone's search box is too narrow for the long hint ("Find an album or plac…"): the short one
    { const si = document.getElementById('search'); if (si && matchMedia('(max-width: 520px)').matches) si.placeholder = 'Search albums'; }
    // Clock times in the site's language (7:33 PM in English is 19:33 or 下午7:33 elsewhere), with Western digits so
    // the translation table's number patterns still match; English keeps the browser's own choice of 12 or 24 hours
    const timeLocale = () => { const l = document.documentElement.lang; return l && !/^en\b/.test(l) ? l + '-u-nu-latn' : []; };
    const tr = (s) => (window.Momento?.i18n?.t ? window.Momento.i18n.t(s) : s);
    const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const byId = (id) => ALBUMS.find((a) => a.id === id);
    const ARCHIVE = ALBUMS;

    const kept = () => ALBUMS.filter((a) => !a.gone);
    const tally = (st) => kept().filter((a) => a.status === st).length;
    const photos = kept().reduce((t, a) => t + a.photos, 0), mine = kept().reduce((t, a) => t + a.mine, 0);
    // Until the list has come from the server there is nothing to sum up: the lede keeps saying it's loading (it's in
    // the page that way) and the tab counts stay empty, rather than flashing "No albums yet" and zeros first
    let albumsLoaded = false;
    function sumUp(first) {
      if (!albumsLoaded && !ALBUMS.length) return;
      const list = kept(), p = list.reduce((t, a) => t + a.photos, 0), m = list.reduce((t, a) => t + a.mine, 0), up = tally('new');
      const n = (v) => (first ? `<b data-count="${v}">0</b>` : `<b>${num(v)}</b>`);
      document.getElementById('lede').innerHTML = list.length ? `${n(list.length)} ${list.length === 1 ? 'album' : 'albums'} · ${n(p)} photos · ${n(m)} yours` : 'No albums yet';
      const arch = list, counts = { all: arch.length, host: arch.filter((a) => a.role === 'host').length };
      counts.guest = counts.all - counts.host;
      counts.group = arch.filter((a) => a.group).length;
      // Short counts keep the bar tidy: 99+ past ninety-nine (the exact number in the tooltip and for screen readers), nothing for none (MOM-095)
      document.querySelectorAll('.tab').forEach((t) => {
        const s = t.querySelector('small'), n = counts[t.dataset.filter];
        if (!s) return;
        s.textContent = n ? (n > 99 ? '99+' : num(n)) : '';
        const word = t.firstChild.textContent.trim();
        if (n > 99) { t.title = num(n); t.setAttribute('aria-label', `${word} ${num(n)}`); } else { t.removeAttribute('title'); t.removeAttribute('aria-label'); }
      });
      fitTabs();
    }
    // When the five filters and their counts don't fit the bar, only the chosen filter keeps its count (the others show their
    // names), and past that the row scrolls sideways
    let fitRaf = 0;
    function fitTabs() {
      cancelAnimationFrame(fitRaf);
      fitRaf = requestAnimationFrame(() => {
        const bar = document.querySelector('.tools');
        const row = bar && (bar.querySelector('glass-tabs') || bar.querySelector('.tabs'));
        if (!row) return;
        bar.removeAttribute('data-tight');
        const find = bar.querySelector('glass-search') || bar.querySelector('.search');
        // (also when the search box would be squeezed too narrow to read its hint)
        if (row.scrollWidth > row.clientWidth + 1 || (find && find.getBoundingClientRect().width < 168)) bar.setAttribute('data-tight', '');
      });
    }
    new ResizeObserver(fitTabs).observe(document.querySelector('.tools'));
    [1200, 3000].forEach((ms) => setTimeout(fitTabs, ms));   // (the library's tab bar arrives a moment after the page)
    sumUp(true);

    const liveEl = document.getElementById('live');
    liveEl.classList.add('is-pending');
    // (the page already holds this placeholder, and the welcome for someone not signed in beside it: left as they are)
    if (!liveEl.querySelector('.live-media')) liveEl.innerHTML = '<div class="live-media" aria-hidden="true"></div><div class="live-actions" aria-hidden="true"><span class="btn live-ghost"></span><span class="btn live-ghost"></span></div>';
    // The placeholder gives way once: to the real card (faded up), or to nothing (faded out, then hidden)
    let liveTimer = 0;
    function liveSettle(show) {
      // The welcome that came with the page stays while nobody is known to be signed in: this is called with "nothing to feature" before
      // the server has said who is here, and clearing the card then (to put the same one back a moment later) moved the whole page
      const rc = document.documentElement.classList;
      if (!show && liveEl.querySelector('.guest-pre') && (rc.contains('is-guest') || !(rc.contains('has-account') || rc.contains('was-in')))) return;
      const first = liveEl.classList.contains('is-pending');
      liveEl.classList.remove('is-pending');
      clearTimeout(liveTimer);
      if (show) {
        liveEl.classList.remove('is-leaving');
        liveEl.hidden = false;
        if (first) { liveEl.classList.add('is-revealing'); liveTimer = setTimeout(() => liveEl.classList.remove('is-revealing'), 1000); }
        return;
      }
      const gone = () => { liveEl.hidden = true; liveEl.classList.remove('is-leaving'); liveEl.replaceChildren(); };
      // (no room was held for it this time, html.quiet-live: there is nothing on screen to fade out)
      if (first && !liveEl.hidden && !still && !rc.contains('quiet-live')) { liveEl.classList.add('is-leaving'); liveTimer = setTimeout(gone, 350); }
      else gone();
    }
    // The card beside "My albums" is only there when something is happening: the album that's live now, or
    // else the one closing soonest. Every album is in the list below anyway, so otherwise there's no card
    function featuredAlbum() {
      const live = ALBUMS.find((a) => a.status === 'live');
      if (live) return { album: live, label: 'Live now', live: true };
      const wrapping = ALBUMS.filter((a) => a.status === 'wrapping' && a.pics.length).sort((a, b) => closesIn(a) - closesIn(b))[0];
      if (wrapping) return { album: wrapping, label: `Closes ${inDays(closesIn(wrapping))}` };
      return null;
    }
    function renderLive() {
      const pick = featuredAlbum();
      if (!pick) { liveSettle(false); return; }
      const { album, label, live } = pick;
      // Refreshing with the same photo keeps it showing; a new one fades in once it has loaded
      const shownSrc = liveEl.querySelector('.live-img.is-on')?.getAttribute('src');
      // "Add your photos" only while photos can still be added (the host can always add)
      const canAddHere = album.open !== false || (album.role === 'host' && !!album.startsAt);
      liveEl.innerHTML = `
        <div class="live-media" role="button" tabindex="0">
          ${coverPic(album) ? `<img class="live-img${shownSrc === coverPic(album) ? ' is-on' : ''}" src="${esc(coverPic(album))}" alt="" decoding="async">` : '<div class="cover-new"><small>No photos yet</small></div>'}
          <span class="live-pill${live ? ' is-live' : ''}">${live ? '<i></i>' : ''}${esc(label)}</span>
          <div class="live-over"><h2 id="liveTitle">${esc(album.name)}</h2><p>${esc([album.place, `${num(album.photos)} photos`].filter(Boolean).join(' · '))}</p></div>
        </div>
        <div class="live-actions"><button class="btn btn-dark" type="button">Open album</button>${canAddHere ? '<button class="btn btn-light" type="button">Add your photos</button>' : ''}</div>`;
      const img = liveEl.querySelector('.live-img:not(.is-on)');
      if (img) {
        const on = () => img.classList.add('is-on');
        if (img.complete) requestAnimationFrame(on); else { img.addEventListener('load', on, { once: true }); img.addEventListener('error', on, { once: true }); }
      }
      liveSettle(true);
      const media = liveEl.querySelector('.live-media');
      media.addEventListener('click', () => openAlbum(album.id));
      media.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAlbum(album.id); } });
      const [open, add] = liveEl.querySelectorAll('button');
      open.addEventListener('click', () => openAlbum(album.id));
      add?.addEventListener('click', () => openAlbum(album.id, 0, null, true));
    }

    // ---- The archive: albums built once, then regrouped by year as filters change ----
    const yearsEl = document.getElementById('years');
    const yearsIn = () => { yearsEl.classList.remove('is-loading'); document.documentElement.classList.add('years-in'); };
    setTimeout(yearsIn, 6000);   // never holds room for long if the albums can't load
    const cards = new Map(), years = new Map();

    const reveal = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      reveal.unobserve(e.target);
    }), { rootMargin: '0px 0px -8% 0px' });

    // Where an album is in its life: closing soon is loud, kept is quiet
    // Bottom left of the cover: whether it's an event (a time and a place) or a plain album
    function kindTag(a) {
      const event = (a.kind || (a.startsAt ? 'event' : 'album')) === 'event';
      const icon = event
        ? '<path d="M7 3v3M17 3v3M4 9h16"/><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M12 13.2a1.6 1.6 0 1 0 0 .01"/>'
        : '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/>';
      return `<span class="tag kind"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>${event ? 'Event' : 'Album'}</span>`;
    }
    function statusTag(a) {
      if (a.status === 'live') return '<span class="tag status live"><i></i>Live now</span>';
      if (a.status === 'new') {
        // Albums made here count from the real today, not the sample data's
        const now = new Date(); now.setHours(12, 0, 0, 0);
        const d = Math.round((new Date(a.date + 'T12:00') - now) / 864e5);
        return `<span class="tag status soon"><i></i>${d > 0 ? `Starts ${inDays(d)}` : d === 0 ? 'Today' : 'New'}</span>`;
      }
      if (a.status === 'wrapping') {
        const d = closesIn(a);
        return `<span class="tag status ${d <= 3 ? 'closing' : 'soon'}"><i></i>Closes ${inDays(d)}</span>`;
      }
      return '<span class="tag status kept"><i></i>Kept</span>';
    }

    // A bookmark on the cover saves the album (it's a span, since a button can't sit inside the card's button)
    const bookmarkHtml = (a) => `<button class="bookmark" type="button" aria-pressed="${!!a.saved}" aria-label="${a.saved ? 'Remove' : 'Save'} ${esc(a.name)}" title="${a.saved ? 'Saved. Click to remove' : 'Save album'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1Z"/></svg></button>`;
    // The small round picture beside the host's name: their photo, or their first letter
    function hostPic(a) {
      const mine = a.role === 'host', src = mine ? window.Momento?.account?.get?.()?.avatarUrl : a.hostAvatar;
      const letter = ((mine ? window.Momento?.account?.get?.()?.name : a.hostName) || '·').trim()[0] || '·';
      return `<i class="host-pic" aria-hidden="true">${esc(letter.toUpperCase())}${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ''}</i>`;
    }
    // Under the picture every card has the same five one-line rows (name; date and place; photos and guests; host; group, left empty when
    // there is none), so neighbours line up whatever they hold (MOM-094)
    // A card is an <article>: one full-card button opens the album (it sits over the picture and text), and
    // the bookmark is its own button above that. Never a button inside a button, for screen readers and keyboards
    function makeCard(a, n) {
      const el = document.createElement('article');
      el.className = 'album'; el.dataset.id = a.id;
      el.innerHTML = `
        <button class="album-hit" type="button" aria-label="Open ${esc(a.name)}"></button>
        <span class="frame glass">
          <span class="media">
            <span class="cover">${coverPic(a) ? `<img src="${esc(pic(coverPic(a), 1100, 620))}" alt="" loading="lazy">` : `<span class="cover-new" aria-hidden="true"><b>${esc((a.name.trim()[0] || '·').toUpperCase())}</b><small>No photos yet</small></span>`}
              ${statusTag(a)}${kindTag(a)}${bookmarkHtml(a)}</span>
          </span>
          <span class="info">
            <span class="name">${esc(a.name)}</span>
            <span class="when">${esc([fmtDate(a.date), a.place].filter(Boolean).join(' · '))}</span>
            <span class="count">${a.photos ? `<span>${num(a.photos)} ${a.photos === 1 ? 'photo' : 'photos'}</span>` : '<span>No photos yet</span>'}${a.guests > 1 ? `<span>${num(a.guests - 1)} ${a.guests - 1 === 1 ? 'guest' : 'guests'}</span>` : ''}</span>
            <span class="host-line">${hostPic(a)}<span class="host-name">${a.role === 'host' ? 'You’re hosting' : a.hostName ? 'Hosted by ' + esc(a.hostName) : 'Joined'}</span>${pipHtml(a)}</span>
            <span class="grp-line">${a.group ? `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="16.8" cy="9.5" r="2.5"/><path d="M15.6 14.6c2.4-.2 4.3 1.3 4.9 4.4"/></svg><span title="Shared with ${esc(a.group.name)}">${esc(a.group.name)}</span>` : ''}</span>
          </span>
        </span>`;
      el.cover = el.querySelector('.cover');
      el.img = el.cover.querySelector('img');
      // (a host's picture that can't load leaves their letter; the page's security policy allows no handlers written in the markup)
      el.querySelector('.host-pic img')?.addEventListener('error', (e) => e.currentTarget.remove(), { once: true });
      // The cover fades in once it has loaded and decoded, rather than painting in strips over the grey (albums.css);
      // one already in the cache (a redrawn card) shows at once
      if (el.img) {
        const img = el.img, on = () => img.classList.add('is-loaded');
        img.decoding = 'async';
        if (img.complete && img.naturalWidth) on();
        else { img.addEventListener('load', on, { once: true }); img.addEventListener('error', on, { once: true }); }
      }
      el.querySelector('.album-hit').addEventListener('click', () => openAlbum(a.id, 0, el.img));
      // (and a click anywhere else on the card, whatever sits above the open button: the bookmark keeps its own)
      el.addEventListener('click', (e) => { if (e.defaultPrevented || e.target.closest('.album-hit, .bookmark')) return; openAlbum(a.id, 0, el.img); });
      el.querySelector('.bookmark').addEventListener('click', (e) => { e.stopPropagation(); toggleSave(a); });
      lightUp(el.querySelector('.frame'));
      return el;
    }
    ARCHIVE.forEach((a, n) => cards.set(a.id, makeCard(a, n)));

    // A chapter is a year, or "Wrapping up" for albums that are about to close
    function yearBlock(y, chapter = false) {
      if (!years.has(y)) {
        const el = document.createElement('section');
        el.className = chapter ? 'year chapter' : 'year';
        el.innerHTML = `
          <div class="year-side">
            <h2 class="year-num">${y}</h2>
            <p class="year-meta"></p>
          </div>
          <div class="album-grid"></div>`;
        years.set(y, { el, grid: el.querySelector('.album-grid'), meta: el.querySelector('.year-meta') });
        reveal.observe(el);
      }
      return years.get(y);
    }

    let filter = 'all', query = '';
    // Runs once the browser has drawn what was just changed; only the newest call counts
    const afterPaint = () => { let n = 0; return (fn) => { const at = ++n; requestAnimationFrame(() => setTimeout(() => { if (at === n) fn(); })); }; };
    const listSoon = afterPaint();
    // Puts these nodes in a box in this order, and leaves the page alone when they are there already
    const keepIn = (box, nodes) => { if (box.children.length !== nodes.length || nodes.some((n, i) => box.children[i] !== n)) box.replaceChildren(...nodes); };
    function render(animate = true) {
      // Bookmarked (filter 'liked') is a page of its own: albums you saved, then photos you bookmarked
      const onLiked = filter === 'liked';
      yearsEl.hidden = onLiked;
      document.getElementById('likedView').hidden = !onLiked;
      if (onLiked) { document.getElementById('empty').hidden = true; renderLiked(); return; }
      const q = query.trim().toLowerCase();
      const shown = ARCHIVE.filter((a) => !a.gone && (filter === 'all' || (filter === 'group' ? !!a.group : a.role === filter)) && (!q || `${a.name} ${a.place} ${a.group?.name || ''}`.toLowerCase().includes(q)));
      // FLIP: note where every album is, regroup, then glide each from its old spot to its new one
      const first = new Map();
      if (animate) for (const [id, el] of cards) if (el.isConnected && el.offsetParent) first.set(id, el.getBoundingClientRect());
      // Albums about to close come first, soonest at the top; everything else is kept by year
      // Every card keeps its place in the page and is shown or hidden: taking them out and putting them back froze the tab bar's pill (MOM-088)
      const on = new Set(shown), all = ARCHIVE.filter((a) => !a.gone), blocks = [];
      const closing = all.filter((a) => a.status === 'wrapping').sort((a, b) => closesIn(a) - closesIn(b));
      const byYear = {};
      for (const a of all) if (a.status !== 'wrapping') (byYear[a.date.slice(0, 4)] ||= []).push(a);
      const fill = (b, list, meta) => {
        const seen = list.filter((a) => on.has(a));
        b.el.hidden = !seen.length;
        if (seen.length) b.meta.textContent = meta(seen);
        for (const a of list) cards.get(a.id).hidden = !on.has(a);
        keepIn(b.grid, list.map((a) => cards.get(a.id)));
        blocks.push(b.el);
      };
      if (closing.length) {
        fill(yearBlock('Wrapping up', true), closing, ({ length: n }) => `${n} album${n > 1 ? 's' : ''} closing soon. Add or download photos while you can.`);
      }
      for (const y of Object.keys(byYear).sort().reverse()) {
        fill(yearBlock(y), byYear[y], (list) => `${list.length} album${list.length > 1 ? 's' : ''}, ${num(list.reduce((s, a) => s + a.photos, 0))} photos`);
      }
      keepIn(yearsEl, blocks);
      let k = 0;
      for (const [id, el] of cards) {
        if (!el.isConnected || el.hidden) continue;
        if (!el.classList.contains('is-in')) { reveal.observe(el); continue; }
        if (!animate || still) continue;
        const f = first.get(id), l = el.getBoundingClientRect();
        if (f) {
          const dx = f.left - l.left, dy = f.top - l.top;
          if (dx || dy) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 750, easing: OUT });
        } else {
          el.animate([{ opacity: 0, transform: 'translateY(24px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: k++ * 30, easing: OUT, fill: 'backwards' });
        }
      }
      const empty = !shown.length;
      document.getElementById('empty').hidden = !empty;
      if (empty) document.getElementById('emptyTitle').textContent = q ? `No albums match “${query.trim()}”` : 'No albums here yet';
      // "Try another name… / Clear search" only after a search
      document.getElementById('emptyHint').hidden = document.getElementById('clearSearch').hidden = !q;
    }

    // Filter tabs, with the white pill sliding under the chosen one
    const tabs = [...document.querySelectorAll('.tab')];
    const tabPill = document.querySelector('.tab-pill');
    // It only slides when a tab is chosen; when the row settles (first placement, the counts arriving, a resize, the
    // font) it moves straight to its tab instead of growing and gliding in on its own
    function placePill(slide = false) {
      const t = tabs.find((x) => x.getAttribute('aria-selected') === 'true');
      if (!slide) tabPill.style.transition = 'none';
      tabPill.style.width = `${t.offsetWidth}px`;
      tabPill.style.translate = `${t.offsetLeft}px 0`;
      if (!slide) { tabPill.offsetWidth; tabPill.style.transition = ''; }
    }
    // Filtering from far down the page brings the top of the archive back into view
    const toArchive = () => {
      const top = document.querySelector('.tools').parentElement.getBoundingClientRect().top + scrollY - 90;
      if (scrollY > top) scrollTo({ top, behavior: still ? 'auto' : 'smooth' });
    };
    tabs.forEach((t) => t.addEventListener('click', () => {
      tabs.forEach((x) => x.setAttribute('aria-selected', x === t));
      filter = t.dataset.filter; placePill(true);
      listSoon(() => { render(); toArchive(); if (filter === 'liked') loadLiked(); });
    }));
    addEventListener('resize', () => placePill());
    // The tabs share the row's width, so a count changing size moves its neighbours: keep the pill on its tab
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => placePill()); tabs.forEach((t) => ro.observe(t)); }
    document.fonts?.ready.then(() => placePill());
    const search = document.getElementById('search');
    search.addEventListener('input', () => { query = search.value; render(); });
    document.getElementById('clearSearch').addEventListener('click', () => {
      search.value = query = ''; filter = 'all';
      tabs.forEach((x) => x.setAttribute('aria-selected', x.dataset.filter === 'all')); placePill(true); render(); search.focus();
    });

    // ---- Bookmarked: albums you saved, then every photo you've bookmarked ----
    // Saved albums are the same cards as above (moved here while Bookmarked is open). Bookmarked photos come from the
    // server in one list, so a photo from any album can be found again and opened where it belongs.
    const lkAlbums = document.getElementById('lkAlbums'), lkPhotos = document.getElementById('lkPhotos');
    const MARK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1Z"/></svg>';
    // ---- Photo bookmarks: private, just for you (there are no likes any more; reactions do that job) ----
    //   POST /api/photos/:id/bookmark { bookmarked }  ->  { bookmarked }
    //   GET  /api/photos/bookmarked                   ->  { photos: [{ id, albumId, albumName, url, thumbnailUrl, by, bookmarkedAt }] }
    const isBookmarked = (p) => !!(p && (p.bookmarked ?? p.liked));
    const bookmarks = {
      async set(id, on) {
        return !!(await momentoApi('/api/photos/' + encodeURIComponent(id) + '/bookmark', momentoJson('POST', { bookmarked: on }))).bookmarked;
      },
      async list() {
        return (await momentoApi('/api/photos/bookmarked')).photos || [];
      },
    };
    let likedPhotos = null;   // null until the list has loaded
    const matchesQuery = (text) => { const q = query.trim().toLowerCase(); return !q || text.toLowerCase().includes(q); };
    function renderLiked() {
      const saved = kept().filter((a) => a.saved && matchesQuery(`${a.name} ${a.place || ''} ${a.group?.name || ''}`)).sort((x, y) => y.date.localeCompare(x.date));
      lkAlbums.replaceChildren(...saved.map((a) => {
        const el = cards.get(a.id);
        el.hidden = false;
        el.classList.remove('wide');
        if (!el.classList.contains('is-in')) reveal.observe(el);
        return el;
      }));
      document.getElementById('lkAlbumsBlock').hidden = !saved.length;
      document.getElementById('lkAlbumsMeta').textContent = `${plural(saved.length, 'album', 'albums')} you bookmarked.`;
      const photos = (likedPhotos || []).filter((p) => matchesQuery(p.albumName || ''));
      document.getElementById('lkPhotosBlock').hidden = !photos.length;
      document.getElementById('lkPhotosMeta').textContent = `${plural(photos.length, 'photo', 'photos')} you bookmarked, newest first. Only you can see these.`;
      lkPhotos.replaceChildren(...photos.map(likedItem));
      // Nothing to show: say how to fill it (but not while the photos are still on their way)
      const none = likedPhotos !== null && !saved.length && !photos.length;
      document.getElementById('lkEmpty').hidden = !none;
      if (none) {
        const q = query.trim();
        document.getElementById('lkEmptyTitle').textContent = q ? `Nothing bookmarked matches “${q}”` : 'Nothing bookmarked yet';
        document.getElementById('lkEmptyText').textContent = q ? 'Try another name, or clear the search.' : 'Bookmark a photo while you look at it full size, or save an album with its bookmark, and it shows up here.';
      }
    }
    function likedItem(p) {
      const el = document.createElement('div');
      el.className = 'lk-item';
      el.innerHTML = `
        <button class="lk-photo" type="button" aria-label="Open this photo in ${esc(p.albumName || 'its album')}">
          <img ${smallImg(p, '', '(max-width: 600px) 50vw, 240px')} alt="" loading="lazy" decoding="async">
          <span class="lk-cap"><b>${esc(p.albumName || 'Album')}</b>${p.by ? `<small>Photo by ${esc(p.by)}</small>` : ''}</span>
        </button>
        <button class="lk-heart" type="button" aria-label="Remove this photo’s bookmark" title="Remove bookmark">${MARK_ICON}</button>`;
      el.querySelector('.lk-photo').addEventListener('click', () => {
        if (!byId(p.albumId)) { Momento.toast('Couldn’t open the photo', 'Its album isn’t in your list any more.'); return; }
        openAlbum(p.albumId, '/photos/' + p.id);
      });
      el.querySelector('.lk-heart').addEventListener('click', () => unbookmark(p));
      return el;
    }
    async function loadLiked() {
      try { likedPhotos = await bookmarks.list(); }
      catch (err) { likedPhotos = likedPhotos || []; Momento.toast('Couldn’t load your bookmarked photos', err.message); }
      if (filter === 'liked') renderLiked();
    }
    async function unbookmark(p) {
      try { await bookmarks.set(p.id, false); }
      catch (err) { Momento.toast('That didn’t go through', err.message); return; }
      likedPhotos = (likedPhotos || []).filter((x) => x.id !== p.id);
      // If that album's photos are already loaded here, keep them in step
      const item = byId(p.albumId)?.photoItems?.find((x) => x.id === p.id);
      if (item) item.bookmarked = false;
      Momento.toast('Bookmark removed', p.albumName || '');
      renderLiked();
    }

    // Saving an album: the bookmark on its card, and the Save chip inside its window
    function paintSaveChip(a) {
      const chip = document.getElementById('albumSave');
      chip.setAttribute('aria-pressed', !!a.saved);
      chip.querySelector('span').textContent = a.saved ? 'Saved' : 'Save';
    }
    function paintSaved(a) {
      const on = !!a.saved, bookmark = cards.get(a.id)?.querySelector('.bookmark');
      if (bookmark) {
        bookmark.setAttribute('aria-pressed', on);
        bookmark.setAttribute('aria-label', `${on ? 'Remove' : 'Save'} ${a.name}`);
        bookmark.title = on ? 'Saved. Click to remove' : 'Save album';
      }
      if (M.a === a) paintSaveChip(a);
    }
    async function toggleSave(a) {
      const want = !a.saved;
      a.saved = want; paintSaved(a);
      try {
        const r = await momentoApi('/api/albums/' + encodeURIComponent(a.id) + '/save', momentoJson('POST', { saved: want }));
        a.saved = !!r.saved;
        Momento.toast(a.saved ? 'Album saved' : 'Removed from saved', a.saved ? `${a.name} is now under Bookmarked.` : a.name);
      } catch (err) { a.saved = !want; Momento.toast('Couldn’t save the album', err.message); }
      paintSaved(a);
      if (filter === 'liked') renderLiked();
    }
    document.getElementById('albumSave').addEventListener('click', () => { if (M.a) toggleSave(M.a); });

    const feedEl = document.getElementById('feed');
    const todoEl = document.getElementById('todo');

    // ---- Album window: every photo in a grid; tap one to see it full size, or Select to pick several ----
    const albumModal = document.getElementById('albumModal');
    const albumCard = albumModal.querySelector('.album-card');
    const thumbsEl = document.getElementById('thumbs');
    const albumFiles = document.getElementById('albumFiles');
    const albumRemove = document.getElementById('albumRemove');
    const M = { a: null, i: 0, closing: false, shareOpen: false };
    window.momentoAlbum = () => M.a; // the open album, for the games window (./games.js)

    function showModal(m) {
      // The custom cursor can't draw above a modal, so the normal cursor comes back
      root.classList.remove('has-cursor', 'cursor-hover', 'cursor-drag');
      m.showModal();
      // A finger didn't choose the first button, so it shouldn't wear a focus ring
      if (!finePointer && m.contains(document.activeElement)) document.activeElement.blur();
      // The dimmed backdrop fades in rather than snapping on
      if (!still) try { m.animate({ opacity: [0, 1] }, { duration: 380, easing: 'ease-out', pseudoElement: '::backdrop' }); } catch (e) {}
    }
    // Closing a window: its card sinks and fades while the backdrop lifts, together, and only then
    // does it close, so nothing snaps away at the end. `extra` are animations to wait for too
    // Phones: the album, Recently deleted and Just added fill the screen, so they rise like a sheet from the
    // bottom edge and slide back down when closed (or when you pull them down by the header)
    const phoneSheet = matchMedia('(max-width: 600px)');
    const SHEET_IN = 'cubic-bezier(.32, .72, 0, 1)';
    function cardIn(card) {
      if (still) return;
      card.getAnimations().forEach((a) => a.cancel());
      if (phoneSheet.matches && card.classList.contains('album-card')) card.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 520, easing: SHEET_IN });
      else card.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 440, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    }
    async function softClose(d, card = d.querySelector('.modal-card'), extra = []) {
      if (d._closing || !d.open) return;
      d._closing = true;
      if (!still) {
        const ease = 'cubic-bezier(.4, 0, .2, 1)';
        const jobs = [...extra];
        const from = card?.style.transform || 'none';
        if (card && phoneSheet.matches && card.classList.contains('album-card')) {
          // From wherever a pull left it, down and away; the rest of the way feels like it carries on
          const left = 1 - (card._pulled || 0) / (card.offsetHeight || innerHeight);
          jobs.push(card.animate([{ transform: from }, { transform: 'translateY(100%)' }], { duration: Math.max(180, 340 * left), easing: 'cubic-bezier(.3, 0, .8, .15)', fill: 'forwards' }).finished);
        } else if (card) jobs.push(card.animate([{ opacity: 1, transform: from }, { opacity: 0, transform: 'translateY(8px) scale(.975)' }], { duration: 260, easing: ease, fill: 'forwards' }).finished);
        try { jobs.push(d.animate({ opacity: [1, 0] }, { duration: 420, easing: ease, fill: 'forwards', pseudoElement: '::backdrop' }).finished); } catch (e) {}
        await Promise.all(jobs).catch(() => {});
      }
      d.close();
      d.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      if (card) { card.style.transform = ''; card._pulled = 0; }
      d._closing = false;
    }
    // Which photo the full-size viewer is on (or will open on). Moving while it's open flips the viewer too
    function show(i) {
      const total = M.a?.pics.length || 0;
      if (!total) return;
      M.i = (i + total) % total;
      if (viewer.open) vwLoad(true);
    }
    // Tapping a photo in the grid shows it full size, growing out of its tile
    // ---- Just the photos a notification is about ----
    // The grid keeps every tile (their numbers are the viewer's positions) and hides the rest; a bar above says
    // whose photos these are, with a way back to all of them. The viewer steps through only these (M.only).
    let pendingFocus = null;
    function clearFocus() {
      M.only = null;
      document.getElementById('abFocus')?.remove();
      thumbsEl.querySelectorAll('.ab-tile[hidden]').forEach((t) => { t.hidden = false; });
    }
    function showAllPhotos() { M.focus = null; clearFocus(); }
    function applyFocus(f) {
      clearFocus();
      const want = new Set(f.photos), tiles = [...thumbsEl.children], keep = tiles.filter((t) => want.has(t.dataset.id));
      if (!keep.length) {
        M.focus = null;
        document.getElementById('albumNote').textContent = 'Those photos aren’t in the album any more. Here’s everything else.';
        return;
      }
      tiles.forEach((t) => { t.hidden = !want.has(t.dataset.id); });
      M.only = keep.map((t) => +t.dataset.n);
      const bar = document.createElement('div');
      bar.className = 'ab-focus';
      bar.id = 'abFocus';
      const what = keep.length === 1 ? 'this photo' : `these ${keep.length} photos`;
      bar.innerHTML = `<p class="ab-focus-text">${f.by ? `<b></b> added ${what}` : `New: ${what}`}</p><button class="ab-focus-all" type="button">Show all photos</button>`;
      if (f.by) bar.querySelector('b').textContent = f.by;
      bar.querySelector('button').addEventListener('click', () => { showAllPhotos(); thumbsEl.querySelector('.ab-tile')?.focus({ preventScroll: true }); });
      thumbsEl.before(bar);
    }

    function openPhoto(n, fromEl) {
      if (!M.a?.pics.length) return;
      M.i = Math.max(0, Math.min(n, M.a.pics.length - 1));
      openViewer(fromEl);
    }
    let opening = 0;
    async function openAlbum(id, i = 0, fromImg = null, upload = false) {
      const request = ++opening;
      const a = byId(id);
      // A press that can't open the album always says so, with a way to try again, and leaves the album and status for us in the log (MOM-086)
      const failed = (err) => {
        console.error('[albums] could not open', id, err?.status ?? '', err?.code ?? '');
        Momento.toast('Couldn’t open this album', err?.status && err.status !== 404 ? err.message : err?.code === 'offline' ? err.message : 'It may have been deleted, or you’re no longer in it.', { action: { label: 'Try again', run: () => openAlbum(id, i, fromImg, upload) } });
      };
      if (!a) { failed(null); return; }
      try { await fetchAlbum(a); }
      catch (err) { if (request === opening) failed(err); return; }
      if (request !== opening) return;
      // A photo can be named by its address (from the "Just added" list, or Bookmarked) instead of its position:
      // the album opens and that photo is shown full size
      let peek = -1;
      if (typeof i === 'string') {
        const pid = (i.match(/\/photos\/([^/?#]+)/) || [])[1];
        peek = (a.photoItems || []).findIndex((p) => p.id === pid);
        i = Math.max(0, peek);
      }
      M.a = a; M.i = i; M.shareOpen = false;
      // Seen: this album's notifications (new photos, reactions, joins) are marked read, and the bell updates
      momentoApi('/api/notifications/read', momentoJson('POST', { album: a.id }))
        .then((r) => { if (r?.marked) document.dispatchEvent(new CustomEvent('momento:notifications')); }, () => {});
      // Opened from a notification about new photos: just those (fillAlbum applies it)
      M.focus = pendingFocus?.album === id ? pendingFocus : null;
      pendingFocus = null;
      albumSel.stop(); closeMenu();
      document.getElementById('albumTitle').textContent = a.name;
      fillAlbum(a);
      document.getElementById('albumNote').textContent = '';
      if (!uploading) setUpload('off');
      if (upload && !canAdd(a)) document.getElementById('albumNote').textContent = noAddReason(a);
      else if (upload) {
        // Straight to the photo picker (browsers allow it shortly after a click); the hint covers the rest
        document.getElementById('albumNote').textContent = 'Choose Add photos below to upload.';
        try { albumFiles.click(); } catch {}
      }
      showModal(albumModal);
      // The first photos are fetched while the grid is looked at, so the one tapped first is usually in already (not on Data saver)
      if (!navigator.connection?.saveData) (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(() => { for (let n = 0; n < 3; n++) cacheImg(a.photoItems?.[n]?.viewUrl || a.photoItems?.[n]?.url); });
      syncAddress();
      document.dispatchEvent(new CustomEvent('momento:album', { detail: a }));
      startAlbumLive(a);
      albumModal.querySelector('.album-scroll').scrollTop = 0;
      paintMore();
      if (!still && !abMore.hidden) abMore.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 600, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'backwards' });
      if (!still) {
        const SOFT = 'cubic-bezier(.22, 1, .36, 1)';
        cardIn(albumCard);
        // The photos settle in just behind the window
        [...thumbsEl.children].slice(0, 24).forEach((t, n) => t.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: (phoneSheet.matches ? 200 : 120) + n * 14, easing: SOFT, fill: 'backwards' }));
      }
      if (peek >= 0) openPhoto(peek, thumbsEl.children[peek]?.querySelector('img'));
    }
    // ---- Staying put on reload: the address says which album (and which photo) is open ----
    // albums.html?album=<id>&photo=<id> reopens the same album and photo after a reload; closing them takes
    // them off the address again. (Inside another page's window the outer page keeps track instead)
    function syncAddress() {
      if (root.classList.contains('is-embed')) return;
      const u = new URL(location.href);
      const a = albumModal.open && M.a ? M.a : null;
      if (a) u.searchParams.set('album', a.id); else ['album', 'photos', 'by'].forEach((k) => u.searchParams.delete(k));
      const ph = a && viewer.open ? a.photoItems?.[M.i]?.id : null;
      if (ph) u.searchParams.set('photo', ph); else u.searchParams.delete('photo');
      if (u.href !== location.href) history.replaceState(history.state, '', u);
    }
    // Closing (X, Esc or a click on the page behind): the window and its backdrop fade out together
    async function closeAlbum() {
      if (M.closing || !albumModal.open) return;
      M.closing = true;
      await softClose(albumModal, albumCard);
    }
    albumModal.addEventListener('close', () => {
      syncAddress();
      albumCard.getAnimations().forEach((a) => a.cancel());
      albumSel.stop(); closeMenu(); closePulse();
      M.closing = false;
      if (useCursor) root.classList.add('has-cursor');
    });
    // Esc steps back one thing at a time: the menu, then Select, then the window itself
    albumModal.addEventListener('cancel', (e) => {
      e.preventDefault();
      if (!pulseEl.hidden) closePulse(true);
      else if (!menuEl.hidden) closeMenu(true);
      else if (albumSel.on) endSelect();   // (hands focus back to Select: audit 13)
      else closeAlbum();
    });
    albumModal.addEventListener('pointerdown', (e) => { albumModal._downOutside = e.target === albumModal; }); albumModal.addEventListener('click', (e) => { if (e.target === albumModal && albumModal._downOutside) closeAlbum(); });
    albumModal.querySelector('[data-close]').addEventListener('click', closeAlbum);
    // Phones: pull the album down to close it, by its header, or by the photos once they're scrolled to the top
    function pullToClose(card, scroller, close, blocked = () => false) {
      let d = null;
      const begin = (y, fromScroll) => { if (!phoneSheet.matches || still || blocked()) return; d = { y, y0: y, t: performance.now(), dy: 0, fromScroll, on: !fromScroll }; };
      const move = (y, e) => {
        if (!d) return;
        const dy = y - d.y0;
        if (!d.on) {
          // From the photos: only once they're at the top and the finger moves down; otherwise it's a scroll
          if (scroller.scrollTop > 0 || dy < -4) { d = null; return; }
          if (dy < 8) return;
          d.on = true; d.y0 = y; card.getAnimations().forEach((a) => a.cancel());
          return;
        }
        if (e.cancelable) e.preventDefault();
        d.dy = Math.max(0, y - d.y0); d.v = (y - d.y) / Math.max(1, performance.now() - d.t); d.y = y; d.t = performance.now();
        card._pulled = d.dy;
        card.style.transform = `translateY(${d.dy}px)`;
      };
      const end = () => {
        if (!d) return;
        const { dy, v = 0, on } = d; d = null;
        if (!on) return;
        if (dy > 110 || (v > .55 && dy > 24)) { close(); return; }
        const from = card.style.transform;
        card.style.transform = ''; card._pulled = 0;
        if (from) card.animate([{ transform: from }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22, 1, .36, 1)' });
      };
      const head = card.querySelector('.ab-head');
      for (const [el, fromScroll] of [[head, false], [scroller, true]]) {
        if (!el) continue;
        el.addEventListener('touchstart', (e) => { if (e.touches.length === 1 && !e.target.closest('button, input, a, .ab-menu, .ab-pulse')) begin(e.touches[0].clientY, fromScroll); else d = null; }, { passive: true });
        el.addEventListener('touchmove', (e) => { if (e.touches.length === 1) move(e.touches[0].clientY, e); else d = null; }, { passive: false });
        el.addEventListener('touchend', end); el.addEventListener('touchcancel', () => { if (d) { d.dy = 0; d.v = 0; } end(); });
      }
    }
    // "Scroll to see more photos": while there's a good deal more below and you haven't started scrolling
    const abMore = document.getElementById('abScrollHint'), abScroll = albumModal.querySelector('.album-scroll');
    let moreFrame = 0;
    function paintMore() {
      moreFrame = 0;
      const below = abScroll.scrollHeight - abScroll.clientHeight - abScroll.scrollTop;
      const room = abScroll.scrollHeight - abScroll.clientHeight > 160 && !albumCard.classList.contains('is-empty');
      abMore.hidden = !room;
      // (on a small phone, or with an upload's results showing, it would sit on the sort and filter buttons, not on photos)
      const onPhotos = abMore.offsetTop >= thumbsEl.offsetTop;
      abMore.classList.toggle('is-gone', !room || !onPhotos || abScroll.scrollTop > 60 || below < 120 || albumSel.on);
    }
    abScroll.addEventListener('scroll', () => { if (!moreFrame) moreFrame = requestAnimationFrame(paintMore); }, { passive: true });
    const moreSize = new ResizeObserver(() => { if (albumModal.open) paintMore(); });
    // (everything in the panel: the games card and the filters arrive after the photos and push them down)
    for (const el of [abScroll, ...abScroll.children]) moreSize.observe(el);
    albumModal.addEventListener('close', () => { abMore.hidden = true; });
    abMore.addEventListener('click', () => abScroll.scrollBy({ top: abScroll.clientHeight * .75, behavior: still ? 'auto' : 'smooth' }));
    pullToClose(albumCard, albumModal.querySelector('.album-scroll'), closeAlbum, () => albumSel.on || !menuEl.hidden || !pulseEl.hidden || M.closing);
    // The photo starts loading as soon as the pointer rests on its tile (a mouse) or presses it (a finger), before the tap lands
    let tileT = 0;
    const tileWarm = (e, high) => {
      const t = e.target.closest?.('.ab-tile');
      if (!t || t.dataset.n == null) return;
      const n = +t.dataset.n;
      clearTimeout(tileT);
      tileT = setTimeout(() => { const u = M.a?.photoItems?.[n]; if (u && (u.viewUrl || u.url)) cacheImg(u.viewUrl || u.url, high ? 'high' : 'low'); }, high ? 0 : 70);
    };
    thumbsEl.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') tileWarm(e, false); });
    thumbsEl.addEventListener('pointerdown', (e) => tileWarm(e, true));
    // Arrow keys move between photos in the grid
    thumbsEl.addEventListener('keydown', (e) => {
      const tile = e.target.closest('.ab-tile');
      if (!tile || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      const tiles = [...thumbsEl.querySelectorAll('.ab-tile')], at = tiles.indexOf(tile);
      const cols = getComputedStyle(thumbsEl).gridTemplateColumns.split(' ').length;
      const to = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: at - cols, ArrowDown: at + cols, Home: 0, End: tiles.length - 1 }[e.key];
      if (!tiles[to]) return;
      e.preventDefault();
      tiles[to].focus();
    });
    // The photos of an album: tap to see one full size; Select (or a long press) picks several. One helper
    // does the picking for every grid, so the album and Recently deleted behave alike
    function makeSelect(grid, onChange) {
      const s = { on: false, ids: new Set(), anchor: null, open: null, down: null, drag: null, quiet: false };
      const tiles = () => [...grid.querySelectorAll('[data-id]')];
      const tileOf = (el) => { const t = el?.closest?.('[data-id]'); return t && grid.contains(t) ? t : null; };
      s.paint = () => {
        const have = new Set();
        for (const t of tiles()) {
          const on = s.ids.has(t.dataset.id);
          if (on) have.add(t.dataset.id);
          t.classList.toggle('is-picked', on);
          if (s.on) t.setAttribute('aria-pressed', on); else t.removeAttribute('aria-pressed');
        }
        s.ids = have;   // photos that have gone are forgotten
        grid.classList.toggle('is-selecting', s.on);
        onChange(s);
      };
      s.start = (id) => { s.on = true; if (id) { s.ids.add(id); s.anchor = id; } s.paint(); };
      s.stop = () => { if (!s.on && !s.ids.size) return; s.on = false; s.ids.clear(); s.anchor = null; s.paint(); };
      s.toggle = (id) => { s.ids.has(id) ? s.ids.delete(id) : s.ids.add(id); s.anchor = id; s.paint(); };
      s.all = () => { const all = tiles(); if (all.length && s.ids.size === all.length) s.ids.clear(); else all.forEach((t) => s.ids.add(t.dataset.id)); s.paint(); };
      const span = (a, b) => { const ids = tiles().map((t) => t.dataset.id), i = ids.indexOf(a), j = ids.indexOf(b); return i < 0 || j < 0 ? [] : ids.slice(Math.min(i, j), Math.max(i, j) + 1); };
      grid.addEventListener('click', (e) => {
        const t = tileOf(e.target);
        if (!t) return;
        if (s.quiet) { s.quiet = false; return; }   // the press that just started Select, or a drag, isn't a tap
        const id = t.dataset.id;
        if (!s.on) { s.open?.(t); return; }
        if (e.shiftKey && s.anchor) { span(s.anchor, id).forEach((x) => s.ids.add(x)); s.paint(); }
        else s.toggle(id);
      });
      grid.addEventListener('pointerdown', (e) => {
        s.quiet = false;
        const t = e.button > 0 ? null : tileOf(e.target);
        if (!t) return;
        const d = s.down = { id: t.dataset.id, x: e.clientX, y: e.clientY, moved: false, timer: 0 };
        // Touch: holding a photo starts Select with that photo picked
        if (e.pointerType !== 'mouse' && !s.on) d.timer = setTimeout(() => { if (s.down === d && !d.moved) { s.quiet = true; d.fresh = true; s.start(d.id); navigator.vibrate?.(10); } }, 450);
      });
      grid.addEventListener('pointermove', (e) => {
        const d = s.down;
        if (!d) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) > 8) { d.moved = true; clearTimeout(d.timer); }
        if (!d.moved || !s.on) return;
        // Dragging across photos picks (or un-picks) a run of them. On touch, only a sideways drag does: up and down still scrolls
        if (!s.drag) {
          if (e.pointerType !== 'mouse' && Math.abs(dy) > Math.abs(dx)) { s.down = null; return; }
          s.drag = { from: d.id, mode: d.fresh || !s.ids.has(d.id), base: new Set(s.ids) };
        }
        const over = tileOf(document.elementFromPoint(e.clientX, e.clientY));
        if (!over) return;
        const next = new Set(s.drag.base);
        for (const id of span(s.drag.from, over.dataset.id)) s.drag.mode ? next.add(id) : next.delete(id);
        s.ids = next; s.anchor = over.dataset.id; s.paint();
        s.quiet = true;
      });
      const end = () => { if (s.down) clearTimeout(s.down.timer); s.down = null; s.drag = null; };
      grid.addEventListener('pointerup', end);
      grid.addEventListener('pointercancel', end);
      grid.addEventListener('contextmenu', (e) => { if (e.pointerType !== 'mouse' && tileOf(e.target)) e.preventDefault(); });
      return s;
    }
    const albumSel = makeSelect(thumbsEl, () => syncSelect());
    albumSel.open = (t) => openPhoto(+t.dataset.n, t.querySelector('img'));
    // What the window shows for an album: its line, thumbnails, an empty state, and whether it can be deleted or left
    // A short label for albums with event times: when photos can be added (the full sentence is the tooltip)
    function openLabel(a) {
      if (a.anytimeUploads) return '';
      if (!a.startsAt || !a.endsAt) return '';
      const t = (d) => new Date(d).toLocaleTimeString(timeLocale(), { hour: 'numeric', minute: '2-digit' });
      const dd = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      const zone = a.zone?.radiusM ? ` · ${a.zone.radiusM >= 1000 ? +(a.zone.radiusM / 1000).toFixed(1) + ' km' : a.zone.radiusM + ' m'}` : '';
      if (a.status === 'live') return `Open until ${t(a.endsAt)}${zone}`;
      if (a.status === 'new' || a.status === 'upcoming') return `Opens ${dd(a.opensAt || a.startsAt)}, ${t(a.opensAt || a.startsAt)}${zone}`;
      return '';
    }
    // The album's photo grid (audit D1). It used to be thrown away and rebuilt for every sort, filter, new page of photos
    // and live update, which froze the page for a third of a second at 1,000 photos. Now each photo keeps its tile
    // (looked up by photo id): tiles are made only for new photos or ones that changed, the ones that are gone are
    // removed, and the rest are moved into place (moving a tile doesn't reload its picture).
    const tileMarkup = (p) => {
      // A speech-bubble badge with the number of comments, on photos that have any
      const talk = +p.commentCount > 0 ? `<span class="ab-talk" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12Z"/></svg>${+p.commentCount}</span>` : '';
      return `<img ${smallImg(p, pic(p.url, 400, 400))} alt="" loading="lazy" decoding="async">${talk}<span class="ab-check" aria-hidden="true"></span>`;
    };
    const tileTemplate = document.createElement('template');
    function syncTiles(a) {
      const items = a.photoItems || [];
      const have = new Map();
      for (const t of thumbsEl.children) have.set(t.dataset.id, t);
      const want = new Set(items.map((p) => p.id));
      for (const [id, t] of have) if (!want.has(id)) { t.remove(); have.delete(id); }
      let cursor = thumbsEl.firstElementChild;
      items.forEach((p, n) => {
        const inner = tileMarkup(p);
        const label = `Photo ${n + 1}${p.by ? ', added by ' + p.by : ''}${+p.commentCount > 0 ? ', ' + plural(+p.commentCount, 'comment', 'comments') : ''}`;
        let t = have.get(p.id);
        if (!t || t._inner !== inner) {
          tileTemplate.innerHTML = '<button class="ab-tile" type="button"></button>';
          const fresh = tileTemplate.content.firstElementChild;
          fresh.innerHTML = inner;
          fresh.dataset.id = p.id;
          fresh._inner = inner;
          if (t) { fresh.hidden = t.hidden; if (cursor === t) cursor = t.nextElementSibling; t.replaceWith(fresh); }
          t = fresh;
        }
        if (t.dataset.n !== String(n)) t.dataset.n = n;
        if (t._label !== label) { t.setAttribute('aria-label', label); t._label = label; }
        if (cursor === t) cursor = t.nextElementSibling;
        else thumbsEl.insertBefore(t, cursor);
      });
    }
    function fillAlbum(a) {
      const empty = !a.pics.length;
      paintSaveChip(a);
      // One line for when, where and who hosts it; one for the numbers (and when photos can be added)
      document.getElementById('albumStats').textContent = a.photos
        // (guests counts everyone in the album, the host too: said without the host, QA MOM-054)
        ? [`${num(a.photos)} ${a.photos === 1 ? 'photo' : 'photos'}`, a.guests > 1 && `${a.guests - 1} ${a.guests === 2 ? 'guest' : 'guests'}`, a.mine && `${num(a.mine)} yours`].filter(Boolean).join(' · ')
        : 'No photos yet';
      const isHost = a.role === 'host' && !!a.code;
      // The host's code, link and QR sit above the photos when asked for (Share album), and always while the album is empty
      document.getElementById('albumCode').hidden = !(isHost && (M.shareOpen || empty));
      document.getElementById('albumCodeText').textContent = isHost ? a.code : '';
      document.getElementById('abShare').hidden = !isHost;
      document.getElementById('abSettings').hidden = a.role !== 'host';
      document.getElementById('albumLink').hidden = !isHost;
      document.getElementById('albumQr').hidden = !isHost;
      document.getElementById('albumSub').textContent = [`${fmtDate(a.date)} ${a.date.slice(0, 4)}`, a.place, a.role === 'host' ? 'Hosted by you' : a.hostName ? `Hosted by ${a.hostName}` : '', a.group ? `Shared with ${a.group.name}` : ''].filter(Boolean).map(tr).join(' · ');
      syncTiles(a);   // (only the tiles that changed are made again: audit D1)
      albumSel.paint();
      if (M.focus && M.focus.album === a.id) applyFocus(M.focus); else clearFocus();
      document.getElementById('abSelect').hidden = empty;
      albumCard.classList.toggle('is-empty', empty);
      document.getElementById('albumEmpty').hidden = !empty;
      document.getElementById('albumEmptyText').textContent = a.role === 'host'
        ? (a.code ? `Share the code ${a.code} with guests so they can join, or add the first photos yourself.` : `Add the first photos yourself, or share the ${isEventAlbum(a) ? 'event' : 'album'}’s code with guests.`)
        : 'Be the first to add photos from the night.';
      document.getElementById('albumDownload').hidden = !a.photos;
      paintPulse(a);
      // Everyone has a bin: the host sees every deleted photo, a guest the ones they deleted themselves
      document.getElementById('abBinHere').hidden = false;
      document.getElementById('abBinCount').textContent = a.trashCount ? String(a.trashCount) : '';
      albumRemove.hidden = false;
      // Albums with event times take photos in their window; the host can add at any time
      const can = canAdd(a);
      // Still clickable when the album isn't taking photos, so a press can say why (see noAddReason)
      for (const id of ['albumAdd', 'albumCamera']) document.getElementById(id).setAttribute('aria-disabled', String(!can));
      const win = document.getElementById('albumWindow');
      win.textContent = openLabel(a);
      win.title = Momento.event?.windowText(a) || '';
      win.hidden = !win.textContent;
      // Photos you hid from your own view (only you stop seeing them) are listed under Recently deleted
      const unhide = document.getElementById('albumUnhide');
      unhide.hidden = !a.hiddenCount;
      unhide.querySelector('span').textContent = a.hiddenCount ? `Hidden by you (${a.hiddenCount})` : 'Hidden by you';
      // An event says so (Delete event, Event settings, Share event); a plain photo album says album
      const word = isEventAlbum(a) ? 'event' : 'album';
      albumRemove.textContent = a.role === 'host' ? `Delete ${word}` : `Leave ${word}`;
      setLabel('abSettings', word === 'event' ? 'Event settings' : 'Album settings');
      setLabel('abShare', word === 'event' ? 'Share event' : 'Share album');
      paintPhotoTools(a);   // sort and filter (below)
    }

    // ---- Sort and filter the photos in the open album ----
    // Done here on this device (nothing is sent): the order reorders the album's photo list itself, so the grid, the
    // full-size viewer, Select and downloads all follow it; the server's own order is kept on each photo (_o) to fall
    // back on. The filter hides the other tiles and the viewer steps through the shown ones only (M.only), like a
    // notification's "just these photos". The order is remembered on this device; the filter is per visit.
    const SORTS = [
      ['newest', 'Newest first'], ['oldest', 'Oldest first'], ['name', 'File name'], ['size', 'Largest first'],
      ['reactions', 'Most reactions'],
    ];   // (one person's photos: the Added by menu beside it)
    const FILTERS = [['all', 'All'], ['mine', 'Yours'], ['saved', 'Bookmarked'], ['reacted', 'With reactions']];
    const SORT_KEY = 'momento-photo-sort';
    let photoSort = 'newest', photoFilter = 'all', photoWho = '';
    try { const s = localStorage.getItem(SORT_KEY); if (SORTS.some(([k]) => k === s)) photoSort = s; } catch (e) {}
    const abTools = document.getElementById('abTools'), sortBtn = document.getElementById('abSortBtn');
    const sortMenu = document.getElementById('abSortMenu'), sortLabel = document.getElementById('abSortLabel');
    const filtersEl = document.getElementById('abFilters'), whoWrap = document.getElementById('abWhoWrap');
    const whoBtn = document.getElementById('abWhoBtn'), whoMenu = document.getElementById('abWhoMenu'), whoLabel = document.getElementById('abWhoLabel');
    const shownEl = document.getElementById('abShown');
    const photoReactions = (p) => Object.values(p.reactions || {}).reduce((t, n) => t + (+n || 0), 0);
    const fileNameOf = (p) => String(p.name || p.fileName || p.filename || '');
    const timeOf = (p) => Date.parse(p.at || p.addedAt || p.createdAt || '') || 0;
    // "File name" and "Largest first" only when the server sends names and sizes
    const sortable = (a, key) => key === 'name' ? (a.photoItems || []).some((p) => fileNameOf(p)) : key === 'size' ? (a.photoItems || []).some((p) => +p.size > 0) : true;
    const COMPARE = {
      newest: (x, y) => (timeOf(y.p) - timeOf(x.p)) || (x.p._o - y.p._o),
      oldest: (x, y) => (timeOf(x.p) - timeOf(y.p)) || (y.p._o - x.p._o),
      name: (x, y) => fileNameOf(x.p).localeCompare(fileNameOf(y.p), undefined, { numeric: true, sensitivity: 'base' }) || (x.p._o - y.p._o),
      size: (x, y) => ((+y.p.size || 0) - (+x.p.size || 0)) || (x.p._o - y.p._o),
      reactions: (x, y) => (photoReactions(y.p) - photoReactions(x.p)) || (x.p._o - y.p._o),
    };
    // Puts the album's photos (and their thumbnails, which go with them) in the chosen order
    const isEventAlbum = (a) => (a?.kind || (a?.startsAt ? 'event' : 'album')) === 'event';
    // A menu item's words, after its icon
    const setLabel = (id, text) => {
      const el = document.getElementById(id);
      const node = el && [...el.childNodes].reverse().find((n) => n.nodeType === 3 && n.textContent.trim());
      if (node) node.textContent = text;
    };
    function sortPhotos(a) {
      const items = a.photoItems || [];
      if (!items.length) return;
      items.forEach((p, i) => { if (p._o === undefined) p._o = i; });
      const key = sortable(a, photoSort) ? photoSort : 'newest';
      const rows = items.map((p, i) => ({ p, pic: a.pics[i] })).sort(COMPARE[key]);
      a.photoItems = rows.map((r) => r.p);
      a.pics = rows.map((r) => r.pic);
    }
    const matches = (p) => (photoFilter === 'all' || (photoFilter === 'mine' && p.mine) || (photoFilter === 'saved' && p.bookmarked) || (photoFilter === 'reacted' && photoReactions(p) > 0))
      && (!photoWho || String(p.by || '') === photoWho);
    const filtering = () => photoFilter !== 'all' || !!photoWho;
    function paintPhotoTools(a) {
      const items = a.photoItems || [];
      abTools.hidden = items.length < 2;
      const key = sortable(a, photoSort) ? photoSort : 'newest';
      sortLabel.textContent = SORTS.find(([k]) => k === key)[1];
      // These controls are rebuilt on every change: put keyboard focus back on the same one afterwards (audit Track 6)
      const focusedKey = (() => { const f = document.activeElement; if (!f || !(filtersEl.contains(f) || sortMenu.contains(f))) return null; return f.dataset.filter ? ['filter', f.dataset.filter] : f.dataset.sort ? ['sort', f.dataset.sort] : null; })();
      sortMenu.innerHTML = SORTS.filter(([k]) => sortable(a, k)).map(([k, label]) =>
        `<button class="ab-item" type="button" role="menuitemradio" aria-checked="${k === key}" data-sort="${k}">${label}</button>`).join('');
      filtersEl.innerHTML = FILTERS.map(([k, label]) => `<button class="ab-btn ab-chip" type="button" aria-pressed="${k === photoFilter}" data-filter="${k}">${label}</button>`).join('');
      if (focusedKey) (focusedKey[0] === 'filter' ? filtersEl : sortMenu).querySelector(`[data-${focusedKey[0]}="${focusedKey[1]}"]`)?.focus({ preventScroll: true });
      // Added by: everyone who has photos here (you first), once there are at least two people
      const people = [...new Set(items.map((p) => String(p.by || '')).filter(Boolean))].sort((x, y) => (x === 'You' ? -1 : y === 'You' ? 1 : x.localeCompare(y)));
      if (photoWho && !people.includes(photoWho)) photoWho = '';
      whoLabel.textContent = photoWho || 'Everyone';
      whoBtn.classList.toggle('is-set', !!photoWho);
      whoMenu.innerHTML = ['', ...people].map((n) =>
        `<button class="ab-item" type="button" role="menuitemradio" aria-checked="${n === photoWho}" data-who="${esc(n)}">${n ? esc(n) : 'Everyone'}</button>`).join('');
      whoWrap.hidden = people.length < 2;
      applyPhotoFilter();
    }
    function applyPhotoFilter() {
      const a = M.a;
      if (!a) return;
      const tiles = [...thumbsEl.children];
      // A notification's "just these photos" view takes precedence until its Show all photos
      if (M.focus && M.focus.album === a.id && M.only && !filtering()) { shownEl.hidden = true; return; }
      if (!filtering()) {
        if (!(M.focus && M.focus.album === a.id)) { tiles.forEach((t) => { if (t.hidden) t.hidden = false; }); M.only = null; }
        shownEl.hidden = true;
        return;
      }
      const keep = [];
      (a.photoItems || []).forEach((p, n) => { const on = matches(p); if (tiles[n] && tiles[n].hidden === on) tiles[n].hidden = !on; if (on) keep.push(n); });
      M.only = keep;
      shownEl.hidden = false;
      shownEl.querySelector('span').textContent = keep.length
        ? `Showing ${plural(keep.length, 'photo', 'photos')} of ${num(a.photoItems.length)}`
        : 'No photos match these choices.';
    }
    function resetPhotoFilter() { photoFilter = 'all'; photoWho = ''; if (M.a) paintPhotoTools(M.a); }
    const gridSoon = afterPaint();
    function setFilter(next) {
      if (M.focus) { M.focus = null; document.getElementById('abFocus')?.remove(); }
      if ('filter' in next) photoFilter = next.filter;
      if ('who' in next) photoWho = next.who;
      // Only the filter changed: the chips stay as they are (their pressed state moves) rather than being rebuilt, and the grid follows
      if ('filter' in next && !('who' in next) && filtersEl.querySelector('[data-filter]')) {
        filtersEl.querySelectorAll('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === photoFilter)));
        gridSoon(applyPhotoFilter);   // (the pill first, the photos a frame later: MOM-088)
        return;
      }
      paintPhotoTools(M.a);
    }
    filtersEl.addEventListener('click', (e) => { const b = e.target.closest('[data-filter]'); if (b) setFilter({ filter: b.dataset.filter }); });
    document.getElementById('abShownClear').addEventListener('click', () => { resetPhotoFilter(); thumbsEl.querySelector('.ab-tile')?.focus({ preventScroll: true }); });
    // The Sort and Added by menus (the album window's own glass menu): the button opens it, a choice closes it; arrows,
    // Home and End move, Escape or a press outside closes it. Opening one closes the other
    const menus = [];
    function glassMenu(btn, menu, onPick) {
      const items = () => [...menu.querySelectorAll('.ab-item')];
      const setOpen = (open, focusChosen) => {
        if (open) menus.forEach((m) => { if (m.menu !== menu) m.setOpen(false); });
        menu.hidden = !open;
        btn.setAttribute('aria-expanded', String(open));
        if (open && focusChosen) (menu.querySelector('[aria-checked="true"]') || items()[0])?.focus();
      };
      btn.addEventListener('click', (e) => setOpen(menu.hidden, e.detail === 0));
      btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true, true); } });
      menu.addEventListener('click', (e) => {
        const b = e.target.closest('.ab-item');
        if (!b || !M.a) return;
        setOpen(false);
        btn.focus();
        onPick(b);
      });
      menu.addEventListener('keydown', (e) => {
        const list = items(), at = list.indexOf(document.activeElement);
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); btn.focus(); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus(); }
        else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); list[e.key === 'Home' ? 0 : list.length - 1]?.focus(); }
        else if (e.key === 'Tab') setOpen(false);
      });
      document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) setOpen(false); });
      menus.push({ menu, setOpen });
    }
    glassMenu(sortBtn, sortMenu, (b) => {
      photoSort = b.dataset.sort;
      try { localStorage.setItem(SORT_KEY, photoSort); } catch (err) {}
      sortPhotos(M.a);
      M.i = 0;
      fillAlbum(M.a);
      if (!still) [...thumbsEl.children].slice(0, 24).forEach((t, n) => t.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: n * 12, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'backwards' }));
    });
    glassMenu(whoBtn, whoMenu, (b) => setFilter({ who: b.dataset.who }));

    const canAdd = (a) => !!a?.open;
    // Why photos can't be added right now, in words
    function noAddReason(a) {
      if (!a) return '';
      const at = (d) => new Date(d).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      const soon = a.status === 'new' || a.status === 'upcoming';
      if (soon && (a.opensAt || a.startsAt)) return `Photos can be added from ${at(a.opensAt || a.startsAt)}.`;
      if (soon) return 'Photos can be added once the event starts.';
      return 'This album has closed to new photos. You can still look at it and download everything.';
    }
    function tryAdd() {
      if (uploading) return false;
      if (canAdd(M.a)) return true;
      document.getElementById('albumNote').textContent = noAddReason(M.a);
      return false;
    }
    document.getElementById('albumAdd').addEventListener('click', () => { if (tryAdd()) albumFiles.click(); });
    // Momento's own camera: the photos go straight into the upload, never into the device's gallery
    document.getElementById('albumCamera').addEventListener('click', async () => {
      if (!M.a || !Momento.event || !tryAdd()) return;
      // "Back to camera" in the upload confirmation reopens the camera with the photos still there
      for (let keep = []; ;) {
        const files = await Momento.event.camera(keep);
        if (!files.length) return;
        const res = await uploadFiles(files, { fromCamera: true });
        if (!res?.back) return;
        keep = res.files;
      }
    });
    // fetch can't report upload progress, so photos go up with XMLHttpRequest (same cookie, same errors)
    // A stalled connection (venue Wi-Fi that stops answering) never errors by itself: when nothing has moved for
    // STALL_MS while sending, or the server hasn't answered UPLOAD_ANSWER_MS after the last byte, the upload is
    // dropped and counts as a connection problem (so it's tried again)
    const STALL_MS = 60000, UPLOAD_ANSWER_MS = 180000;
    function sendWithProgress(path, body, onProgress, headers = {}) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        let watch = 0, stalled = false;
        const arm = (ms) => { clearTimeout(watch); watch = setTimeout(() => { stalled = true; xhr.abort(); }, ms); };
        xhr.open('POST', window.MOMENTO_API + path);
        for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
        xhr.withCredentials = true;
        xhr.responseType = 'json';
        xhr.upload.addEventListener('progress', (e) => { arm(STALL_MS); if (e.lengthComputable) onProgress(e.loaded / e.total); });
        xhr.upload.addEventListener('load', () => { arm(UPLOAD_ANSWER_MS); onProgress(1); });
        xhr.addEventListener('load', () => {
          clearTimeout(watch);
          const data = xhr.response || {};
          if (xhr.status >= 200 && xhr.status < 300) return resolve(data);
          const said = data.error || 'The upload failed. Please try again.';
          const err = new Error(Momento.i18n?.t ? Momento.i18n.t(said) : said);   // (in the page's language, like momentoApi's)
          err.status = xhr.status; err.code = data.code; err.data = data;
          reject(err);
        });
        xhr.addEventListener('error', () => { clearTimeout(watch); reject(new Error('The connection dropped during the upload.')); });
        xhr.addEventListener('abort', () => {
          clearTimeout(watch);
          reject(stalled ? new Error('The connection stopped responding during the upload.') : Object.assign(new Error('The upload was cancelled.'), { cancelled: true }));
        });
        arm(STALL_MS);
        xhr.send(body);
      });
    }
    // ---- Direct uploads: each photo straight to Momento's photo storage, not through the server ----
    //   POST /api/albums/:id/uploads { files: [{ name, size, sha256 }] } → a signed link per photo
    //   PUT the photo to its link (the storage checks it against its SHA-256)
    //   POST /api/albums/:id/uploads/process { tickets } → the same answer as POST /photos
    // Used whenever the server offers it (/api/config uploads.direct). If the very first one can't reach the storage
    // (its settings don't allow this site yet), or the server says it's off, photos go the old way for the rest of
    // the visit. Camera RAW files (too big to fingerprint comfortably on a phone) always go the old way.
    let direct = null;   // null: not known yet, true: worked at least once, false: the old way only
    async function sha256Hex(file) {
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      return Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('');
    }
    function putWithProgress(link, file, onProgress) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        let watch = 0, stalled = false;
        const arm = (ms) => { clearTimeout(watch); watch = setTimeout(() => { stalled = true; xhr.abort(); }, ms); };
        xhr.open(link.method || 'PUT', link.url);
        for (const [k, v] of Object.entries(link.headers || {})) xhr.setRequestHeader(k, v);
        xhr.upload.addEventListener('progress', (e) => { arm(STALL_MS); if (e.lengthComputable) onProgress(e.loaded / e.total); });
        xhr.upload.addEventListener('load', () => { arm(UPLOAD_ANSWER_MS); onProgress(1); });
        // Any failure here counts as a connection problem (no status), so the batch is tried again with fresh links
        const fail = (message, storage = false) => { clearTimeout(watch); reject(Object.assign(new Error(message), { storage })); };
        xhr.addEventListener('load', () => (xhr.status >= 200 && xhr.status < 300 ? (clearTimeout(watch), resolve()) : fail('The photo storage refused the upload.')));
        xhr.addEventListener('error', () => fail('The connection dropped during the upload.', true));
        xhr.addEventListener('abort', () => (stalled ? fail('The connection stopped responding during the upload.') : (clearTimeout(watch), reject(Object.assign(new Error('The upload was cancelled.'), { cancelled: true })))));
        arm(STALL_MS);
        xhr.send(file);
      });
    }
    async function sendDirect(albumId, b, onProgress) {
      const hashes = await Promise.all(b.map(sha256Hex));
      const base = '/api/albums/' + encodeURIComponent(albumId) + '/uploads';
      const asked = await momentoApi(base, momentoJson('POST', { files: b.map((f, i) => ({ name: f.name, size: f.size, sha256: hashes[i] })) }));
      const total = b.reduce((t, f) => t + f.size, 0) || 1, loaded = b.map(() => 0);
      for (const i of asked.skipped || []) loaded[i] = b[i].size;
      try {
        await Promise.all((asked.uploads || []).map((u) => putWithProgress(u, b[u.i], (p) => {
          loaded[u.i] = b[u.i].size * p; onProgress(loaded.reduce((t, n) => t + n, 0) / total);
        })));
      } catch (err) {
        // The very first direct upload couldn't reach the storage at all: most likely its settings don't allow this
        // site yet, so this visit uses the old way (the caller sends this batch again that way)
        if (err.storage && direct === null && navigator.onLine !== false) { direct = false; return null; }
        throw err;
      }
      direct = true;
      const extra = { skipped: (asked.skipped || []).length, tooBig: asked.tooBig || [] };
      if (!(asked.uploads || []).length) return { photos: [], checks: [], ...extra };
      const d = await momentoApi(base + '/process', momentoJson('POST', { tickets: asked.uploads.map((u) => u.ticket) }));
      return { ...d, skipped: (d.skipped || 0) + extra.skipped, tooBig: [...(d.tooBig || []), ...extra.tooBig] };
    }
    const uploadEl = document.getElementById('upload'), uploadLabel = document.getElementById('uploadLabel');
    const uploadPct = document.getElementById('uploadPct'), uploadTrack = document.getElementById('uploadTrack'), uploadFill = document.getElementById('uploadFill');
    let uploadHide = 0;
    // After a finished upload the bar and the note under it stay 5 seconds, then fade away (a failed one stays put).
    // A new upload, or a different message in the note, keeps them.
    function fadeUploadSoon(note) {
      clearTimeout(uploadHide);
      const said = note.textContent;
      uploadHide = setTimeout(async () => {
        if (uploading) return;
        const els = [uploadEl, ...(said && note.textContent === said ? [note] : [])].filter((el) => !el.hidden);
        if (!still) await Promise.all(els.map((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease', fill: 'forwards' }).finished.catch(() => {})));
        els.forEach((el) => el.getAnimations().forEach((x) => x.cancel()));
        if (uploading) return;
        setUpload('off');
        if (said && note.textContent === said) note.textContent = '';
      }, 5000);
    }
    function setUpload(state, p = 0, label = '') {
      clearTimeout(uploadHide);
      uploadEl.hidden = state === 'off';
      uploadEl.classList.toggle('is-processing', state === 'processing');
      uploadEl.classList.toggle('is-failed', state === 'failed');
      const pct = Math.round(p * 100);
      uploadFill.style.transform = `scaleX(${p})`;
      uploadPct.textContent = state === 'processing' ? '' : `${pct}%`;
      uploadTrack.setAttribute('aria-valuenow', pct);
      if (label) uploadLabel.textContent = label;
    }
    // Does this photo carry a GPS location? Reads the start of the file and looks for an Exif (TIFF) block
    // whose first directory points to a non-empty GPS directory. Works for JPEG, HEIC, PNG and WebP.
    async function hasGps(file) {
      try {
        const buf = new Uint8Array(await file.slice(0, 262144).arrayBuffer());
        const dv = new DataView(buf.buffer);
        for (let i = 0; i + 8 < buf.length; i++) {
          const le = buf[i] === 0x49 && buf[i + 1] === 0x49 && buf[i + 2] === 0x2A && buf[i + 3] === 0;
          const be = buf[i] === 0x4D && buf[i + 1] === 0x4D && buf[i + 2] === 0 && buf[i + 3] === 0x2A;
          if (!le && !be) continue;
          const u16 = (o) => dv.getUint16(o, le), u32 = (o) => dv.getUint32(o, le);
          const ifd = i + u32(i + 4);
          if (ifd + 2 > buf.length) continue;
          const n = u16(ifd);
          if (!n || n > 500 || ifd + 2 + n * 12 > buf.length) continue;
          for (let e = 0; e < n; e++) {
            const at = ifd + 2 + e * 12;
            if (u16(at) !== 0x8825) continue;
            const gps = i + u32(at + 8);
            return gps + 2 > buf.length || u16(gps) > 0;   // past what was read: assume it has one
          }
          return false;
        }
      } catch (e) {}
      return false;
    }
    // ---- Upload limits: up to 50 MB a photo; camera RAW files (much bigger by nature) only have a high safety
    // ceiling. The server says its numbers in /api/config; these are the same, until that answers ----
    const RAW_EXTS = ['3fr', 'arw', 'cr2', 'cr3', 'crw', 'dcr', 'dng', 'erf', 'fff', 'iiq', 'kdc', 'mef', 'mos', 'mrw', 'nef', 'nrw', 'orf', 'pef', 'raf', 'raw', 'rw2', 'rwl', 'sr2', 'srf', 'srw', 'x3f'];
    let LIMITS = { maxPhotoMB: 50, maxRawMB: 300 };
    momentoApi('/api/config').then((c) => {
      const u = c?.uploads;
      if (u && Number(u.maxPhotoMB) > 0) LIMITS = { maxPhotoMB: Number(u.maxPhotoMB), maxRawMB: Number(u.maxRawMB) || LIMITS.maxRawMB };
      if (u && u.direct !== true) direct = false;   // this server takes photos only the old way
    }, () => {});
    const isRawFile = (f) => RAW_EXTS.includes(String(f?.name || '').split('.').pop().toLowerCase());
    Momento.isRawFile = isRawFile;
    Momento.uploadLimits = () => LIMITS;
    // The photo picker shows every format Momento takes, named as well as by type: RAW files and (on many computers)
    // HEIC/HEIF, AVIF and JPEG XL have no image/ type, so they'd be greyed out. On a phone it still opens the gallery.
    const PHOTO_EXTS = ['jpg', 'jpeg', 'png', 'heic', 'heif', 'webp', 'avif', 'gif', 'tif', 'tiff', 'jxl', 'bmp'];
    albumFiles.accept = 'image/*,' + [...PHOTO_EXTS, ...RAW_EXTS].map((e) => '.' + e).join(',');

    let uploading = false;
    albumFiles.addEventListener('change', () => { const files = [...albumFiles.files]; albumFiles.value = ''; uploadFiles(files); });
    // Any number of photos: sent as small uploads (up to 3 photos or ~24 MB each), three at a time side by side, so a
    // big selection goes up quickly and stays inside the server's 600 uploads an hour (1,000 photos is about 340).
    // Nothing is lost to one bad moment: an upload that keeps failing is split and each photo tried on its own; with
    // no connection it waits for one (and that waiting doesn't use up its tries); and whatever still couldn't be sent
    // is kept here, listed, with "Retry the rest" (no need to choose the photos again or refresh anything).
    // Resolves to { back: true, files } when "Back to camera" was pressed in the confirmation ({ fromCamera })
    // ({ again } is "Retry the rest": the same album, already confirmed, so it goes straight to sending)
    const BATCH_PHOTOS = 3, BATCH_MB = 24, SIDE_BY_SIDE = 3, TRIES = 4;
    let lastFailed = null;   // { album, files, asked: { location } }: what "Retry the rest" sends, and the answer already given
    async function uploadFiles(files, { fromCamera = false, again = null } = {}) {
      const a = M.a;
      if (!a || !files.length || uploading) return;
      const note = document.getElementById('albumNote');
      const MB = 1048576;
      const limitOf = (f) => (isRawFile(f) ? LIMITS.maxRawMB : LIMITS.maxPhotoMB) * MB;
      const left = files.filter((f) => f.size > limitOf(f));
      files = files.filter((f) => f.size <= limitOf(f));
      const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
      const listNames = (names) => names.length <= 3 ? names.join(', ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
      const bigLine = (names) => `${listNames(names)} ${names.length === 1 ? 'is' : 'are'} over ${LIMITS.maxPhotoMB} MB, so ${names.length === 1 ? 'it was' : 'they were'} left out (the limit is ${LIMITS.maxPhotoMB} MB a photo; camera RAW files can be bigger).`;
      if (!files.length) { note.textContent = bigLine(left.map((f) => f.name)); return; }
      // Ask first (and get the guest's location when the album has a zone): assets/event.js. "Retry the rest" was
      // asked already.
      const ok = again || (Momento.event ? await Momento.event.confirmUpload(a, files, { fromCamera }) : { location: '' });
      if (ok?.cancelled) return M.a === a && !uploading ? { back: true, files: [...ok.files, ...left] } : undefined;
      if (!ok || M.a !== a || uploading) return;
      if (ok.files) files = ok.files;   // (any left out in the confirmation stay out)
      if (!files.length) return;
      uploading = true; lastFailed = null;
      const add = document.getElementById('albumAdd'); add.disabled = true; document.getElementById('albumCamera').disabled = true;
      note.textContent = left.length ? bigLine(left.map((f) => f.name)) : '';
      const count = plural(files.length, 'photo', 'photos');
      const total = files.reduce((t, f) => t + f.size, 0) || 1;
      const mb = (b) => (b / MB).toFixed(b < 10 * MB ? 1 : 0) + ' MB';
      setUpload('sending', 0, `Uploading ${count}`);
      uploadEl.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
      // Checked alongside the upload, so the note only mentions location when a photo had one
      let hadGps = false;
      const gpsCheck = Promise.all(files.map(hasGps)).then((r) => { hadGps = r.some(Boolean); });
      // Into small uploads
      const batches = [];
      for (let cur = [], bytes = 0, i = 0; i < files.length; i++) {
        const f = files[i];
        if (cur.length && (cur.length >= BATCH_PHOTOS || bytes + f.size > BATCH_MB * MB)) { batches.push(cur); cur = []; bytes = 0; }
        cur.push(f); bytes += f.size;
        if (i === files.length - 1) batches.push(cur);
      }
      const sent = new Map(files.map((f) => [f, 0]));   // bytes of each photo sent so far
      const r = { added: 0, queued: 0, dupes: 0, blocked: 0, unsure: 0, explicit: 0, declined: [], kept: [], removed: 0, tooBig: [], failed: [], errors: [], notSent: [], stopped: '' };
      let stop = false, lastRefresh = 0, offline = false;
      const paint = () => {
        const done = [...sent.values()].reduce((t, n) => t + n, 0), p = Math.min(1, done / total);
        if (offline) setUpload('sending', p, `Waiting for a connection… ${mb(total * p)} of ${mb(total)} sent`);
        else if (p >= 1) setUpload('processing', 1, hadGps ? `Finishing ${count}, removing location data…` : `Finishing ${count}…`);
        else setUpload('sending', p, `Uploading ${count}, ${mb(total * p)} of ${mb(total)}`);
      };
      const headers = ok.location ? { 'X-Momento-Location': ok.location } : {};
      const wait = (ms) => new Promise((res) => setTimeout(res, ms));
      // No connection: wait for one (the browser says when it's back; checked again every 15 s in case it doesn't)
      const online = async () => {
        while (!stop && navigator.onLine === false) {
          offline = true; paint();
          await Promise.race([new Promise((res) => addEventListener('online', res, { once: true })), wait(15000)]);
        }
        if (offline) { offline = false; paint(); }
      };
      const setSent = (b, n) => { for (const f of b) sent.set(f, n === 'all' ? f.size : f.size * n); paint(); };
      // Worth trying again: the connection dropped or stalled, the server was briefly busy or erred
      // (upload-missing: a direct upload's photos didn't reach the storage; sent again with fresh links)
      const passing = (err) => !err.status || err.status >= 500 || (err.status === 429 && (err.code === 'upload-busy' || err.code === 'busy')) || err.code === 'upload-missing';
      let consentResent = null;   // the agreement sent again, once for this upload (see consent-required below)
      async function sendBatch(b) {
        let retried = false, consentRetried = false;
        for (let attempt = 0; !stop; attempt++) {
          await online();
          if (stop) break;
          try {
            // Straight to storage when the server offers it (not for camera RAW files); otherwise, or when that turns
            // out not to work here, through the server as before
            const tryDirect = direct !== false && window.crypto?.subtle && !b.some(isRawFile);
            let d = tryDirect ? await sendDirect(a.id, b, (p) => setSent(b, Math.min(1, p))).catch((err) => {
              if (err.code === 'direct-upload-off' || (err.status === 404 && !err.code)) { direct = false; return null; }
              throw err;
            }) : null;
            if (!d) {
              setSent(b, 0);
              const form = new FormData();
              b.forEach((file) => form.append('photos', file));
              d = await sendWithProgress('/api/albums/' + a.id + '/photos', form, (p) => setSent(b, Math.min(1, p)), headers);
            }
            r.added += d.photos?.length || 0; r.blocked += d.blocked || 0; r.removed += d.banned || 0;
            // A photo sent again after a dropped connection may have arrived the first time: the server then skips it
            // as a copy, but for this guest it simply went up
            if (retried) r.added += d.skipped || 0; else r.dupes += d.skipped || 0;
            r.queued += (d.checks || []).filter((c) => ['checking', 'publish'].includes(c.state)).length;
            for (const c of d.checks || []) if (c.state === 'rejected') { if (c.explicit) { r.explicit++; r.declined.push(c.name); } else { r.unsure++; r.kept.push(c.name); } }
            r.tooBig.push(...(d.tooBig || [])); r.failed.push(...(d.failed || []));
            setSent(b, 'all');
            // The photos show up in the album while the rest are still going (not while one is open full size)
            if (!viewer.open && Date.now() - lastRefresh > 2000) { lastRefresh = Date.now(); fetchAlbum(a).then(() => { if (!viewer.open) photosChanged(a, 0); }, () => {}); }
            return;
          } catch (err) {
            setSent(b, 0);
            if (err.cancelled || stop) break;
            if (passing(err)) {
              retried = retried || !err.status;
              // Offline: not a real try, just wait for the connection
              if (navigator.onLine === false) { attempt--; continue; }
              if (attempt + 1 < TRIES) { await wait(800 * 2 ** attempt + Math.random() * 400); continue; }
              // Still failing: each photo on its own, so one stubborn photo or a flaky connection can't sink the rest
              if (b.length > 1) { for (const f of b) await sendBatch([f]); return; }
              r.notSent.push(...b);
              r.reason ||= err.message;
              return;
            }
            // Agreed here, but the record didn't reach the server (the connection dropped as the box was ticked):
            // send the agreement again and this batch with it, rather than asking again
            // (batches going up side by side share the one attempt)
            if (err.code === 'consent-required' && !consentRetried && (consentResent || Momento.event?.hasConsent?.(a))) {
              consentRetried = true;
              consentResent ||= Momento.event.recordConsent(a);
              if ((await consentResent) === true) { attempt--; continue; }
            }
            setSent(b, 'all');
            if (err.code === 'too-big') r.tooBig.push(...(err.data?.tooBig || b.map((f) => f.name)));
            else if (err.code === 'unreadable') { r.failed.push(...(err.data?.failed || b.map((f) => f.name))); r.tooBig.push(...(err.data?.tooBig || [])); }
            else if (err.code === 'nsfw') r.blocked += err.data?.decisionIds?.length || b.length;
            else if (err.code === 'removed-content') r.removed += b.length;
            else if (err.code === 'consent-required') {
              // The server has no record of the agreement for this album: ask for it again (Retry the rest shows it)
              Momento.event?.forgetConsent?.(a);
              r.notSent.push(...b);
              r.errors.push(err.message || 'Tick the box to agree, then upload again.');
              stop = true; r.stopped = 'consent';
            } else {
              // The album closed, this account may not add photos, or it's sent a lot this hour: the rest stay here
              // unsent (tried again later with "Retry the rest", when that can help)
              r.notSent.push(...b);
              r.errors.push(err.message);
              if ([401, 403, 404, 429].includes(err.status)) { stop = true; r.stopped = err.status === 429 ? 'later' : 'never'; }
            }
            return;
          }
        }
        if (stop) r.notSent.push(...b.filter((f) => !r.notSent.includes(f)));
      }
      try {
        let next = 0;
        await Promise.all(Array.from({ length: SIDE_BY_SIDE }, async () => { while (next < batches.length) { const b = batches[next++]; if (stop) r.notSent.push(...b); else await sendBatch(b); } }));
        const lines = [];
        if (left.length || r.tooBig.length) lines.push(bigLine([...left.map((f) => f.name), ...r.tooBig]));
        if (r.failed.length) lines.push(`${listNames(r.failed)} couldn’t be read. Try exporting ${r.failed.length === 1 ? 'it' : 'them'} as JPEG.`);
        if (r.dupes) lines.push(`${plural(r.dupes, 'photo was', 'photos were')} already in the album.`);
        if (r.unsure) lines.push(`${listNames(r.kept)} ${r.unsure === 1 ? 'was' : 'were'} kept private: the automatic check thinks ${r.unsure === 1 ? 'it may show' : 'they may show'} nudity. If that’s wrong, press Request review below.`);
        if (r.explicit) lines.push(`${listNames(r.declined)} ${r.explicit === 1 ? 'was' : 'were'} declined: ${r.explicit === 1 ? 'it looks' : 'they look'} like ${r.explicit === 1 ? 'it contains' : 'they contain'} nudity, which isn’t allowed on Momento.`);
        if (r.blocked && !r.unsure && !r.explicit) lines.push(`${plural(r.blocked, 'photo was', 'photos were')} declined by the automatic check.`);
        if (r.removed) lines.push(`${plural(r.removed, 'photo was', 'photos were')} removed from Momento before and can’t be added again.`);
        // What didn't go up, by name, and why; kept so it can be sent again with one tap
        const unsent = [...new Set(r.notSent)];
        if (unsent.length) {
          const why = r.errors[0] || r.reason || 'The connection kept dropping.';
          lines.push(`${listNames(unsent.map((f) => f.name))} didn’t upload. ${why}`);
          if (r.stopped !== 'never') lastFailed = { album: a, files: unsent, asked: r.stopped === 'consent' ? null : { location: ok.location || '' } };
        } else if (r.errors.length) lines.push(r.errors[0]);
        const sentOk = r.added || r.queued;
        if (unsent.length) setUpload('failed', 1, sentOk ? `${plural(r.added + r.queued, 'photo', 'photos')} uploaded, ${unsent.length} didn’t` : 'Nothing was uploaded');
        else if (r.queued) setUpload('done', 1, r.added ? `${plural(r.added, 'photo', 'photos')} uploaded; the rest appear in a moment` : 'Uploaded: your photos appear in a moment');
        else if (r.added) setUpload('done', 1, `${plural(r.added, 'photo', 'photos')} uploaded`);
        else if (r.unsure) { setUpload('done', 1, 'Uploaded: kept private'); uploadPct.textContent = ''; }
        else { setUpload('failed', 1, r.explicit ? 'Not added' : 'Nothing was uploaded'); uploadPct.textContent = ''; }
        if (unsent.length) uploadPct.textContent = '';
        await loadAlbums().catch(() => {});
        await fetchAlbum(a).catch(() => {});
        photosChanged(a, 0);
        await gpsCheck;
        if (hadGps && r.added) lines.push(r.added === 1 ? 'Location data was removed from this photo.' : 'Location data was removed from these photos.');
        // Each sentence in the page's language (joined into one line they'd never match a phrase)
        note.textContent = lines.map((l) => (Momento.i18n?.t ? Momento.i18n.t(l) : l)).join(' ');
        if (lastFailed) addRetry(note);
        else if (r.added || r.queued || r.unsure) fadeUploadSoon(note);
      } catch (err) {
        // Something unexpected on this page: nothing that wasn't confirmed as sent is forgotten
        setUpload('failed', 1, 'Upload didn’t finish');
        uploadPct.textContent = '';
        const unsent = files.filter((f) => sent.get(f) < f.size || r.notSent.includes(f));
        note.textContent = unsent.length ? `${listNames(unsent.map((f) => f.name))} didn’t upload. ${err.message}` : err.message;
        if (unsent.length) { lastFailed = { album: a, files: unsent, asked: { location: ok.location || '' } }; addRetry(note); }
        try { await fetchAlbum(a); photosChanged(a, 0); } catch {}
      } finally { uploading = false; add.disabled = false; document.getElementById("albumCamera").disabled = false; }
    }
    // "Retry the rest": sends only the photos that didn't go up, to the same album, without asking again
    function addRetry(note) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'note-retry';
      b.textContent = lastFailed.files.length === 1 ? 'Retry this photo' : `Retry the rest (${lastFailed.files.length})`;
      b.addEventListener('click', () => {
        const f = lastFailed;
        if (!f || M.a !== f.album || uploading) return;
        uploadFiles(f.files, { again: f.asked });
      });
      note.append(' ', b);
    }
    // Leaving the album (or opening another) forgets what wasn't sent; the files only live in this page
    document.addEventListener('momento:album', () => { if (lastFailed && M.a !== lastFailed.album) lastFailed = null; });
    // A link to share: hosts get a join link (it carries the album code); guests get a link back to the album
    const albumLinkFor = (a) => {
      const url = new URL('albums', location.href);
      url.search = ''; url.hash = '';
      url.searchParams.set(a.code ? 'join' : 'album', a.code || a.id);
      return url.href;
    };
    async function copyText(text) {
      try { await navigator.clipboard.writeText(text); return true; } catch {}
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;left:0;top:0';
      albumModal.append(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch {}
      ta.remove();
      return ok;
    }
    document.getElementById('albumCodeCopy').addEventListener('click', async (e) => {
      const a = M.a, b = e.currentTarget;
      if (!a?.code) return;
      // The button is an icon, so the answer comes as a toast
      Momento.toast(await copyText(a.code) ? 'Code copied' : 'Copy failed', a.code);
    });
    document.getElementById('albumLink').addEventListener('click', async () => {
      const a = M.a;
      if (!a || a.role !== 'host' || !a.code) return;
      // The share link (https://momento.hexarch.org/s/CODE), so chat apps show the album's own preview card
      const link = Momento.inviteLink?.(a.code) || albumLinkFor(a);
      if (await copyText(link)) Momento.toast('Album link copied', a.code ? `Anyone with the link can join ${a.name} with the code ${a.code}.` : `People already in ${a.name} can open it with this link.`);
      else document.getElementById('albumNote').textContent = 'Copy this link: ' + link;
    });
    // After photos are added, deleted or brought back: redraw the window (if it shows this album), its card and the totals
    function photosChanged(a, at) {
      if (albumModal.open && M.a === a) {
        fillAlbum(a);
        if (a.pics.length) show(Math.max(0, Math.min(at, a.pics.length - 1)));   // (flips the full-size photo on to the next one, too)
        else if (viewer.open) closeViewer();
      }
      refreshCard(a);
      render(false); sumUp(false); renderLive();
    }
    const afterPhotos = async (a, at) => { await loadAlbums(); await fetchAlbum(a); photosChanged(a, at); };

    // ---- Live updates: while an album is open it asks the server every 3 seconds whether anything changed (photos
    // added or deleted, reactions, comments: GET /api/albums/:id/version, a short stamp) and redraws in place when it
    // has. Paused while you upload or select photos and while the page is in the background. The full-size photo you
    // are looking at stays where it is; only its reactions and comments refresh. Quietly: no note, nothing to press.
    // Load on the server (audit F4): every 3 seconds while you're using the page, every 15 after a minute without a
    // touch, key or scroll, every 30 after five; and after a failed check (offline, or asked too often) it waits
    // longer each time, up to a minute. The stamp answer carries an ETag, so an unchanged album is a bodyless 304.
    const ALBUM_LIVE_MS = 3000;
    let albumLiveTimer = 0, albumLiveFor = null, albumLiveVersion = null, albumLiveFails = 0, lastActive = Date.now();
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((t) => addEventListener(t, () => {
      const wasIdle = Date.now() - lastActive > 60000;
      lastActive = Date.now();
      if (wasIdle && albumLiveFor && albumModal.open) { clearTimeout(albumLiveTimer); albumLiveTimer = setTimeout(albumLiveTick, 300); }   // back: check now
    }, { passive: true, capture: true }));
    const liveDelay = () => {
      if (albumLiveFails) return Math.min(60000, ALBUM_LIVE_MS * 2 ** albumLiveFails);
      const idle = Date.now() - lastActive;
      return idle > 300000 ? 30000 : idle > 60000 ? 15000 : ALBUM_LIVE_MS;
    };
    function startAlbumLive(a) { albumLiveFor = a; albumLiveVersion = null; albumLiveFails = 0; clearTimeout(albumLiveTimer); albumLiveTimer = setTimeout(albumLiveTick, 1000); }
    async function albumLiveTick() {
      clearTimeout(albumLiveTimer);
      const a = M.a;
      if (!albumModal.open || !a || a !== albumLiveFor) return;
      if (!document.hidden && !uploading && !albumSel.on && !M.closing) {
        try {
          const { version } = await momentoApi('/api/albums/' + encodeURIComponent(a.id) + '/version');
          // The first stamp after a load: anything added between the load and now would count as "already seen",
          // so ask for changes since the load (cheap, and only when the server does ?since=)
          const catchUp = !albumLiveVersion && a._since != null && a._complete;
          if (M.a === a && albumModal.open && ((albumLiveVersion && version !== albumLiveVersion) || catchUp)) await albumLiveRefresh(a);
          albumLiveVersion = version;
          albumLiveFails = 0;
        } catch { albumLiveFails = Math.min(albumLiveFails + 1, 5); }
      }
      if (albumModal.open && M.a === a) albumLiveTimer = setTimeout(albumLiveTick, liveDelay());
    }
    // Back on the page after it was in the background: check straight away rather than at the next tick
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && albumLiveFor && albumModal.open && M.a === albumLiveFor) { clearTimeout(albumLiveTimer); albumLiveTimer = setTimeout(albumLiveTick, 300); }
    });
    async function albumLiveRefresh(a) {
      const onId = viewer.open ? current()?.id : null;
      if ((await fetchChanges(a)) === false) return;   // nothing new: no redraw
      if (M.a !== a || !albumModal.open) return;
      redrawKeepingPlace(a, onId);
    }
    // Redraws the open album after its photos changed under you: the full-size photo you're on stays on screen
    function redrawKeepingPlace(a, onId) {
      if (onId) {
        const at = a.photoItems.findIndex((p) => p.id === onId);
        if (at < 0) photosChanged(a, M.i);   // the photo you were looking at was deleted: on to the next one
        else {
          M.i = at;
          fillAlbum(a); refreshCard(a);
          renderSocial(); paintTalk(current()); paintFilm();
          if (!sliding && !g) { vwPaint(); paintSides(); }
          if (!document.getElementById('vwComments')?.hidden) loadComments(current());
        }
      } else photosChanged(a, M.i);
    }

    // ---- Select: pick photos, then download, hide or delete them together ----
    const abHead = document.getElementById('abHead'), abSelHead = document.getElementById('abSelHead');
    const abBar = document.getElementById('abBar'), abSelBar = document.getElementById('abSelBar');
    const abCount = document.getElementById('abCount'), abAll = document.getElementById('abAll');
    const abDl = document.getElementById('abDl'), abHide = document.getElementById('abHide'), abDel = document.getElementById('abDel');
    // The host can delete any photo in their album; everyone can delete the photos they added. Other people's
    // photos can be hidden from your own view
    const canDel = (a, p) => a?.role === 'host' || !!p?.mine;
    const canHide = (a, p) => !p.mine;
    const picked = () => (M.a?.photoItems || []).filter((p) => albumSel.ids.has(p.id));
    function syncSelect() {
      const on = albumSel.on, wasOn = !abSelHead.hidden;
      abHead.hidden = on; abSelHead.hidden = !on; abBar.hidden = on; abSelBar.hidden = !on;
      albumCard.classList.toggle('is-selecting', on);
      // Selecting works on the whole album, so photos hidden by a notification's filter come back first
      // (nothing can be picked, downloaded or deleted without being seen)
      if (on && (M.only || filtering())) { if (filtering()) resetPhotoFilter(); showAllPhotos(); }
      const items = picked(), n = items.length, total = M.a?.photoItems?.length || 0;
      abCount.textContent = n ? `${plural(n, 'photo', 'photos')} selected` : 'Select photos';
      abAll.textContent = n && n === total ? 'Deselect all' : 'Select all';
      const deletable = items.filter((p) => canDel(M.a, p)).length;
      abDel.hidden = M.a?.role !== 'host' && !(M.a?.photoItems || []).some((p) => p.mine);
      abDl.disabled = !n;
      abDel.disabled = !deletable;
      const hideable = items.filter((p) => canHide(M.a, p)).length;
      // Your own photos can't be hidden from yourself: no button when the album holds only yours, and when only
      // yours are picked it says why it's off (QA MOM-051)
      abHide.hidden = !(M.a?.photoItems || []).some((p) => !p.mine);
      abHide.title = n && !hideable ? 'Delete your own photos instead.' : '';
      abHide.disabled = !hideable;
      abHide.querySelector('span').textContent = hideable && hideable < n ? `Hide ${hideable}` : 'Hide';
      // The header swaps while selecting, so keep focus on something that's still there
      if (on && !wasOn && albumModal.open) abCancel.focus({ preventScroll: true });
    }
    const abCancel = document.getElementById('abCancel');
    // Leaving Select after an action hides the bar the focus was on: land on the Select button instead of <body>
    function endSelect() {
      albumSel.stop();
      const f = document.activeElement;
      if (document.getElementById('viewer')?.open) return;
      if (!f || f === document.body || f.closest?.('[hidden]')) document.getElementById('abSelect')?.focus({ preventScroll: true });
    }
    document.getElementById('abSelect').addEventListener('click', () => albumSel.start());
    abCancel.addEventListener('click', () => { albumSel.stop(); document.getElementById('abSelect').focus({ preventScroll: true }); });
    abAll.addEventListener('click', () => albumSel.all());
    abDel.addEventListener('click', () => binPhotos(picked(), abDel));
    abHide.addEventListener('click', () => hidePhotos(picked(), abHide));
    abDl.addEventListener('click', async () => {
      const items = picked();
      if (!items.length) return;
      if (items.length > 10 && !await Momento.confirm({ from: abDl, title: `Download ${items.length} photos?`, body: 'Your browser may ask you to allow several downloads.', ok: 'Download', danger: false })) return;
      endSelect();
      downloadPhotos(items);
    });
    // A download the server sends as a file (a whole album's zip, one photo) is opened by the top page. An album shown in
    // the album window lives in a frame, and the server refuses to be shown inside a frame: the frame showed "This content
    // is blocked" and nothing downloaded until the page was reloaded (which opened the album on its own). The top page's
    // address doesn't change: the file arrives as a download (a big album sends you back to My albums with a note).
    function saveFile(url) {
      let w = window;
      try { if (window.top !== window && window.top.location.origin === location.origin) w = window.top; } catch {}
      w.location.href = url;
    }
    // One photo after another, saved as files without leaving the page
    async function downloadPhotos(items) {
      for (const p of items) {
        const url = p.downloadUrl || window.MOMENTO_API + '/api/photos/' + p.id + '/download';
        try {
          const own = url.startsWith('/') || (window.MOMENTO_API && url.startsWith(window.MOMENTO_API));
          const r = await fetch(url, own ? { credentials: 'include' } : {});
          if (!r.ok) throw new Error('download failed');
          const blob = await r.blob(), link = document.createElement('a');
          link.href = URL.createObjectURL(blob);
          link.download = `${p.id}.${(blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')}`;
          document.body.append(link); link.click(); link.remove();
          setTimeout(() => URL.revokeObjectURL(link.href), 5000);
        } catch (err) { window.open(url, '_blank', 'noopener'); }
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    // Hide (other people's photos, from your own view) and delete (your own, or any as the host). Both can be undone
    async function hidePhotos(items, from) {
      const a = M.a, others = items.filter((p) => canHide(a, p));
      if (!a || !others.length) return false;
      const n = others.length, at = M.i;
      if (!await Momento.confirm({ from, title: n === 1 ? 'Hide this photo?' : `Hide ${n} photos?`, body: 'Only you stop seeing them. Everyone else in the album still does. You can show them again from Recently deleted.', ok: 'Hide', danger: false })) return false;
      try { await momentoApi('/api/albums/' + a.id + '/hidden', momentoJson('POST', { photoIds: others.map((p) => p.id), hidden: true })); }
      catch (err) { Momento.toast('Couldn’t hide', err.message); return false; }
      endSelect();
      try { await afterPhotos(a, at); } catch (err) { Momento.toast('Couldn’t refresh the album', err.message); }
      Momento.toast(n === 1 ? 'Photo hidden' : `${n} photos hidden`, 'Only you stop seeing it.', { action: { label: 'Undo', run: () => undoPhotos(a, [], others) } });
      return true;
    }
    async function binPhotos(items, from) {
      const a = M.a;
      items = items.filter((p) => canDel(a, p));   // the host deletes any; others only their own
      if (!a || !items.length) return false;
      const n = items.length, at = M.i;
      if (!await Momento.confirm({ from, title: n === 1 ? 'Delete this photo?' : `Delete ${n} photos?`, body: 'They stay in Recently deleted for 30 days, then they’re deleted for good. Everyone in the album stops seeing them.', ok: 'Delete' })) return false;
      try { await momentoApi('/api/trash', momentoJson('POST', { photoIds: items.map((p) => p.id) })); }
      catch (err) { Momento.toast('Couldn’t delete', err.message); return false; }
      endSelect();
      try { await afterPhotos(a, at); } catch (err) { Momento.toast('Couldn’t refresh the album', err.message); }
      Momento.toast(n === 1 ? 'Photo deleted' : `${n} photos deleted`, 'Kept in Recently deleted for 30 days.', { danger: true, action: { label: 'Undo', run: () => undoPhotos(a, items, []) } });
      return true;
    }
    async function undoPhotos(a, del, others) {
      try {
        if (del.length) await momentoApi('/api/trash/restore', momentoJson('POST', { photoIds: del.map((p) => p.id) }));
        if (others.length) await momentoApi('/api/albums/' + a.id + '/hidden', momentoJson('POST', { photoIds: others.map((p) => p.id), hidden: false }));
        await afterPhotos(a, M.i);
        Momento.toast('Photos are back', a.name);
      } catch (err) { Momento.toast('Couldn’t undo', err.message); }
    }

    // ---- The ⋯ menu: share, download everything, Recently deleted, hidden photos, delete or leave the album ----
    const menuEl = document.getElementById('abMenu'), menuBtn = document.getElementById('abMore');
    function closeMenu(refocus) {
      if (menuEl.hidden) return;
      menuEl.hidden = true; menuBtn.setAttribute('aria-expanded', 'false');
      if (refocus) menuBtn.focus({ preventScroll: true });
    }
    function openMenu() {
      closePulse();
      menuEl.hidden = false; menuBtn.setAttribute('aria-expanded', 'true');
      if (!still) menuEl.animate([{ opacity: 0, transform: 'translateY(-6px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.22, 1, .36, 1)' });
      menuEl.querySelector('.ab-item:not([hidden])')?.focus({ preventScroll: true });
    }
    menuBtn.addEventListener('click', () => (menuEl.hidden ? openMenu() : closeMenu(true)));
    menuEl.addEventListener('click', (e) => { if (e.target.closest('.ab-item')) closeMenu(e.detail === 0 && !document.querySelector('dialog[open]')); });
    menuEl.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') { closeMenu(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const items = [...menuEl.querySelectorAll('.ab-item:not([hidden])')], at = items.indexOf(document.activeElement);
      items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    });
    document.addEventListener('pointerdown', (e) => { if (!menuEl.hidden && !menuEl.contains(e.target) && !menuBtn.contains(e.target)) closeMenu(); }, true);
    document.getElementById('abSettings').addEventListener('click', () => { if (M.a) Momento.albumSettings?.open(M.a.id, menuBtn); });
    document.getElementById('abShare').addEventListener('click', () => {
      const code = document.getElementById('albumCode');
      M.shareOpen = code.hidden;
      code.hidden = !M.shareOpen && !!M.a?.pics.length;
      if (!code.hidden) albumModal.querySelector('.album-scroll').scrollTop = 0;
    });
    document.getElementById('abBinHere').addEventListener('click', () => openBin({ album: M.a?.id, tab: 'deleted' }));
    document.getElementById('albumUnhide').addEventListener('click', () => openBin({ album: M.a?.id, tab: 'hidden' }));
    document.getElementById('albumDownload').addEventListener('click', () => {
      if (!M.a) return;
      saveFile(window.MOMENTO_API + '/api/albums/' + M.a.id + '/download');
      Momento.toast('Preparing your download');
    });
    albumRemove.addEventListener('click', () => Momento.removeAlbum(M.a, albumRemove));
    // ---- Likes and emoji reactions ----
    // One reaction per person per photo: pick another to switch, pick yours again to take it back
    const pbTally = document.getElementById('pbTally');
    // Every emoji you can react with (assets/emoji.js), the original twelve first; just those twelve if it didn't load
    const REACT_NAME = window.MomentoEmoji
      ? Object.fromEntries(MomentoEmoji.all.map((it) => [it.e, it.name]))
      : { '😍': 'Love it', '😂': 'Haha', '🔥': 'Fire', '👏': 'Applause', '🥹': 'So sweet', '😮': 'Wow', '🎉': 'Celebrate', '🥳': 'Party', '❤️': 'Heart', '🙌': 'Hooray', '✨': 'Sparkles', '🤩': 'Starstruck' };
    const REACTIONS = Object.keys(REACT_NAME);
    // Any single emoji is a reaction, also one typed or pasted from the phone's emoji keyboard (the server checks
    // the same way); the named ones come from assets/emoji.js
    const graphemes = window.Intl?.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
    const isEmoji = (e) => typeof e === 'string' && e.length > 0 && e.length <= 32
      && (!graphemes || [...graphemes.segment(e)].length === 1)
      && /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3/u.test(e);
    const nameOf = (e) => REACT_NAME[e] || e;
    // When someone reacted: "just now", "5 min ago", "3 h ago", "Yesterday, 21:04", "12 Nov, 21:04"
    const reactedWhen = (iso) => {
      const t = Date.parse(iso);
      if (!Number.isFinite(t)) return '';
      const mins = Math.round((Date.now() - t) / 60000), d = new Date(t);
      if (mins < 1) return 'Just now';
      if (mins < 60) return `${mins} min ago`;
      if (mins < 6 * 60) return `${Math.round(mins / 60)} h ago`;
      const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      const day = new Date(); day.setHours(0, 0, 0, 0);
      if (t >= day.getTime()) return `Today, ${time}`;
      if (t >= day.getTime() - 86400000) return `Yesterday, ${time}`;
      return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) }) + ', ' + time;
    };
    const VW_SMILE = document.getElementById('vwFace').innerHTML;
    const reactTotal = (p) => Object.values(p.reactions || {}).reduce((s, n) => s + n, 0);
    let openPick = null, reactBusy = false, dismissedAt = 0;
    const justDismissed = () => performance.now() - dismissedAt < 450;
    const current = () => M.a?.photoItems?.[M.i];
    // Once the album is live its cover is the photo with the most likes plus reactions (the newest wins a tie),
    // worked out here too so the badge moves the moment someone likes or reacts. None while the host's own
    // cover is showing: always while upcoming, and from then on if they chose to keep it
    const scoreOf = (p) => (p.likes || 0) + reactTotal(p);
    const coverOf = (a) => {
      if (!a || (a.hasHostCover && (a.keepHostCover || a.status === 'new'))) return null;
      return (a.photoItems || []).reduce((best, p) => (scoreOf(p) > (best ? scoreOf(best) : 0) ? p : best), null);
    };
    function renderSocial() {
      const p = current();
      if (!p) return;
      const mine = p.reaction || null;
      // Everyone's reactions, most popular first; tap one to add (or take back) yours
      const counts = Object.entries(p.reactions || {}).filter(([e, n]) => n > 0 && isEmoji(e)).sort((x, y) => y[1] - x[1] || REACTIONS.indexOf(x[0]) - REACTIONS.indexOf(y[0]));
      pbTally.replaceChildren(...counts.map(([e, n]) => {
        const chip = document.createElement('button');
        chip.type = 'button'; chip.className = 'pb-chip'; chip.dataset.e = e;
        chip.setAttribute('aria-pressed', e === mine);
        chip.setAttribute('aria-haspopup', 'dialog');
        chip.setAttribute('aria-expanded', openPick?.el === pbWho && who.tab === e);
        chip.setAttribute('aria-label', `${nameOf(e)}, ${plural(n, 'reaction', 'reactions')}${e === mine ? ', including yours' : ''}. See who reacted`);
        chip.innerHTML = '<span class="e" aria-hidden="true"></span><span></span>';
        chip.firstChild.textContent = e; chip.lastChild.textContent = num(n);
        return chip;
      }));
      if (openPick && openPick.for !== p.id) closePicker(false);
      else if (openPick?.el === pbWho) { openPick.trigger = pbTally.querySelector(`.pb-chip[data-e="${CSS.escape(who.tab)}"]`) || document.getElementById('vwReact'); paintWho(); }
      const cover = coverOf(M.a);
      document.getElementById('pbCover').hidden = !(cover && cover.id === p.id);
      if (viewer.open) vwPaint();
    }
    // Bookmark: keep a photo for yourself (it shows on the Bookmarked tab). Private, so no count
    let markBusy = false;
    async function setBookmark(want) {
      const p = current();
      if (!p || markBusy || isBookmarked(p) === want) return;
      markBusy = true;
      const before = p.bookmarked;
      p.bookmarked = want;
      vwPaint();
      if (want && !still) vwMark.querySelector('svg').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35) translateY(-2px)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.34, 1.56, .64, 1)' });
      try {
        p.bookmarked = await bookmarks.set(p.id, want);
        Momento.toast(p.bookmarked ? 'Photo bookmarked' : 'Bookmark removed', p.bookmarked ? 'Find it on the Bookmarked tab in My albums.' : '');
        likedPhotos = null;   // the Bookmarked tab fetches its list again next time
      } catch (err) { p.bookmarked = before; Momento.toast('That didn’t go through', err.message); }
      finally { markBusy = false; if (current() === p) vwPaint(); }
    }

    // ---- Full size ----
    const viewer = document.getElementById('viewer'), vwStage = document.getElementById('vwStage'), vwImg = document.getElementById('vwImg');
    const vwPrevImg = document.getElementById('vwPrevImg'), vwNextImg = document.getElementById('vwNextImg'), vwBg = document.getElementById('vwBg');
    const vwMark = document.getElementById('vwMark'), vwHint = document.getElementById('vwHint');
    const SOFT_EASE = 'cubic-bezier(.22, 1, .36, 1)';
    const SLIDE_GAP = 24;   // the dark gap between two photos while you swipe
    let vwHinted = false, sliding = false;
    function vwPaint() {
      const p = current();
      if (!p) return;
      const countEl = document.getElementById('vwCount');
      const k = M.only ? M.only.indexOf(M.i) : -1;
      const num = document.createElement('span'); num.className = 'vw-num';
      num.innerHTML = '<b></b> <span></span>';
      num.firstChild.textContent = k >= 0 ? k + 1 : M.i + 1; num.lastChild.textContent = `of ${k >= 0 ? M.only.length : M.a.pics.length}`;
      countEl.replaceChildren(num);
      if (p.by) {
        const av = document.createElement('span'); av.className = 'vw-av'; av.setAttribute('aria-hidden', 'true');
        av.textContent = (String(p.by).trim()[0] || '·').toUpperCase(); av.style.setProperty('--c', avColor(p.by));
        const s = document.createElement('small'); s.textContent = `Added by ${p.by}`;
        countEl.append(av, s);
      }
      const marked = isBookmarked(p);
      vwMark.setAttribute('aria-pressed', marked);
      vwMark.setAttribute('aria-label', marked ? 'Remove this photo’s bookmark' : 'Bookmark this photo');
      vwMark.title = marked ? 'Bookmarked' : 'Bookmark';
      const vwReact = document.getElementById('vwReact'), vwFace = document.getElementById('vwFace'), total = reactTotal(p);
      if (p.reaction) vwFace.textContent = p.reaction; else vwFace.innerHTML = VW_SMILE;
      vwReact.classList.toggle('has-mine', !!p.reaction);
      vwReact.querySelector('.vw-react-label').textContent = p.reaction ? 'Reacted' : 'React';
      vwReact.setAttribute('aria-label', `${p.reaction ? `Your reaction: ${REACT_NAME[p.reaction] || p.reaction}. Change or remove it` : 'React to this photo'}, ${plural(total, 'reaction', 'reactions')} so far`);
      paintTalk(p);
      // "Album cover" on the photo that's the cover now (moving between photos doesn't run renderSocial)
      const cover = coverOf(M.a);
      document.getElementById('pbCover').hidden = !(cover && cover.id === p.id);
      // The arrows (computers only) stop at the first and last photo, like a swipe does
      const prevBtn = document.getElementById('vwPrev'), nextBtn = document.getElementById('vwNext'), held = document.activeElement;
      // A hidden button can't keep focus (it would drop to <body> and the arrow keys would stop): hand it to the other one
      const hadFocus = document.activeElement === prevBtn ? nextBtn : document.activeElement === nextBtn ? prevBtn : null;
      prevBtn.hidden = stepTarget(-1) == null; nextBtn.hidden = stepTarget(1) == null;
      if (hadFocus && !hadFocus.hidden) hadFocus.focus({ preventScroll: true });
      else if (hadFocus && viewer.open && (!document.activeElement || document.activeElement === document.body || !viewer.contains(document.activeElement))) {
        (viewer.querySelector('#vwClose') || viewer).focus?.({ preventScroll: true });
      }
      // Hiding the arrow that has the keyboard would drop focus to the page, and the viewer's keys would stop working
      if ((held === prevBtn || held === nextBtn) && held.hidden) {
        const other = held === prevBtn ? nextBtn : prevBtn;
        (other.hidden ? document.getElementById('viewer') : other).focus({ preventScroll: true });
      }
      // Delete is for photos you added (or any, as the host); Hide is for other people's photos
      document.getElementById('vwDel').hidden = !canDel(M.a, p);
      document.getElementById('vwHide').hidden = !canHide(M.a, p);
      document.getElementById('vwReport').hidden = !canHide(M.a, p);
    }
    // The photo d steps away (1 = next, -1 = previous), among just a notification's photos when that's what's
    // showing. null past the first or last one, unless `wrap` (the keyboard goes round)
    function stepTarget(d, wrap = false) {
      const list = M.only && M.only.includes(M.i) ? M.only : null, n = list ? list.length : (M.a?.pics.length || 0);
      if (n < 2) return null;
      const j = (list ? list.indexOf(M.i) : M.i) + d;
      if (!wrap && (j < 0 || j >= n)) return null;
      const at = (j + n) % n;
      return list ? list[at] : at;
    }
    const thumbAt = (i) => { const p = M.a?.photoItems?.[i]; return p ? (p.thumbnailUrl || pic(p.url, 400, 400)) : ''; };
    // The glow behind the photo: the new one fades in on the layer that isn't showing
    let ambAt = 0;
    function setAmbient(url) {
      const layers = vwBg.querySelectorAll('.vw-amb'), on = layers[ambAt];
      if (!url || on.getAttribute('src') === url) return;
      ambAt = 1 - ambAt;
      const next = layers[ambAt];
      next.onload = () => { next.classList.add('is-on'); on.classList.remove('is-on'); };
      next.src = url;
    }
    // The strip along the bottom: one small photo for each (or for just a notification's photos)
    const vwFilm = document.getElementById('vwFilm');
    // at: the photo to mark (a swipe marks where it's going as it starts, so the strip glides along with it)
    // Every photo in the album has one small picture here (or just a notification's / a filter's photos). The buttons
    // are kept between redraws, keyed by photo id (audit D5): a photo added, deleted or re-sorted moves or makes just its
    // own button instead of rebuilding the whole strip, so the pictures always match the album and a big album doesn't stall.
    let filmCur = null;
    function paintFilm(at = M.i) {
      const items = M.a?.photoItems || [];
      const only = M.only && M.only.includes(M.i) ? M.only : null;
      const list = only || items.map((_, n) => n);
      const albumId = M.a?.id || '';
      if (list.length < 2) { vwFilm.replaceChildren(); vwFilm.dataset.key = ''; filmCur = null; return; }
      if (vwFilm.dataset.key !== albumId) { vwFilm.replaceChildren(); vwFilm.dataset.key = albumId; filmCur = null; }
      const have = new Map();
      for (const b of vwFilm.children) have.set(b.dataset.id, b);
      const keep = new Set();
      for (const n of list) { const id = items[n]?.id; if (id) keep.add(id); }
      for (const [id, b] of have) if (!keep.has(id)) { if (b === filmCur) filmCur = null; b.remove(); have.delete(id); }
      let cursor = vwFilm.firstElementChild, cur = null, k = 0;
      for (const n of list) {
        const p = items[n];
        if (!p) continue;
        k++;
        let b = have.get(p.id);
        const src = p.miniUrl || thumbAt(n);   // the strip pictures are 26-32px: the mini is plenty
        if (!b) {
          b = document.createElement('button');
          b.type = 'button'; b.dataset.id = p.id;
          // The ones near where you are load straight away (no blank boxes while swiping); far ones as you get there
          const img = document.createElement('img'); img.alt = ''; img.decoding = 'async';
          if (Math.abs(n - at) > 20) img.loading = 'lazy';
          b.append(img);
        }
        const img = b.firstElementChild;
        if (b._src !== src) { img.src = src; b._src = src; }
        if (b.dataset.n !== String(n)) b.dataset.n = n;
        const label = `Photo ${k} of ${list.length}`;
        if (b._label !== label) { b.setAttribute('aria-label', label); b._label = label; }
        if (n === at) cur = b;
        if (cursor === b) cursor = b.nextElementSibling;
        else vwFilm.insertBefore(b, cursor);
      }
      // Only the old and the new current photo change their mark (not every button)
      if (filmCur && filmCur !== cur && filmCur.isConnected) filmCur.removeAttribute('aria-current');
      if (cur && cur.getAttribute('aria-current') !== 'true') cur.setAttribute('aria-current', 'true');
      filmCur = cur;
      if (cur) {
        const left = cur.offsetLeft + cur.offsetWidth / 2 - vwFilm.clientWidth / 2;
        // (the glide is ours: a wheel turned over the strip earlier mustn't make it read a half-way spot as your choice)
        if (!filmTouch) { filmUser = false; clearTimeout(filmT); }
        // First paint of an album jumps straight there; after that it glides along
        vwFilm.scrollTo({ left, behavior: vwFilm._shown && !still ? 'smooth' : 'auto' });
        vwFilm._shown = true;
      }
    }
    // The photo starts loading, at high priority, the moment the pointer is on its picture in the strip (a mouse) or presses it (a
    // finger), before the tap lands, so a jump finds it already on its way
    const filmWarm = (e) => {
      const b = e.target.closest?.('button');
      if (!b || b.dataset.n == null) return;
      const u = urlAt(+b.dataset.n);
      if (u) cacheImg(u, 'high');
    };
    vwFilm.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') filmWarm(e); });
    vwFilm.addEventListener('pointerdown', filmWarm);
    // A tap on the strip while a photo is still sliding in is not lost: it goes there the moment that slide lands
    let jumpAfter = null;
    vwFilm.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      filmUser = false;   // a tap picks the photo itself; the strip's glide to it isn't a swipe
      const n = +b.dataset.n;
      if (sliding) { jumpAfter = b.dataset.id; return; }
      if (n === M.i) return;
      if (n === stepTarget(1)) slideTo(1); else if (n === stepTarget(-1)) slideTo(-1); else show(n);
      hideSwipeHint(true);
    });
    // Swiping the strip itself: it snaps to one photo, and when it comes to rest that photo is shown. Only a
    // scroll you made counts (the strip gliding along after a photo change is ours, and is ignored)
    let filmTouch = false, filmUser = false, filmT = 0;
    function filmSettle() {
      clearTimeout(filmT);
      if (filmTouch || !filmUser || !viewer.open || sliding || viewer._closing) return;
      filmUser = false;
      const mid = vwFilm.getBoundingClientRect().left + vwFilm.clientWidth / 2;
      let best = null, bestD = Infinity;
      for (const b of vwFilm.children) { const r = b.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - mid); if (d < bestD) { bestD = d; best = b; } }
      if (!best) return;
      const n = +best.dataset.n;
      if (n !== M.i) { show(n); hideSwipeHint(true); navigator.vibrate?.(4); }
      else paintFilm();   // back on the same photo: centre it exactly
    }
    vwFilm.addEventListener('touchstart', () => { filmTouch = true; filmUser = true; clearTimeout(filmT); }, { passive: true });
    const filmLift = () => { filmTouch = false; clearTimeout(filmT); filmT = setTimeout(filmSettle, 180); };
    vwFilm.addEventListener('touchend', filmLift, { passive: true });
    vwFilm.addEventListener('touchcancel', filmLift, { passive: true });
    vwFilm.addEventListener('wheel', () => { filmUser = true; }, { passive: true });
    vwFilm.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') filmUser = true; });
    vwFilm.addEventListener('scroll', () => { if (!filmUser) return; clearTimeout(filmT); filmT = setTimeout(filmSettle, 140); }, { passive: true });
    vwFilm.addEventListener('scrollend', () => { if (filmUser) filmSettle(); });
    // "Swipe to see more photos": on the first few visits, until you've moved between photos once
    const vwSwipe = document.getElementById('vwSwipe');
    let swipeTimer = 0;
    const swipeLearned = () => { try { return localStorage.getItem('momento.swiped') === '1'; } catch { return false; } };
    function showSwipeHint() {
      clearTimeout(swipeTimer);
      if (swipeLearned() || finePointer || stepTarget(1) == null && stepTarget(-1) == null) { vwSwipe.hidden = true; return; }
      vwSwipe.hidden = false; vwSwipe.classList.remove('is-gone');
      if (!still) vwSwipe.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 500, easing: SOFT_EASE, fill: 'backwards' });
      swipeTimer = setTimeout(() => hideSwipeHint(false), 4200);
    }
    function hideSwipeHint(learned) {
      clearTimeout(swipeTimer);
      if (learned) try { localStorage.setItem('momento.swiped', '1'); } catch {}
      if (vwSwipe.hidden) return;
      vwSwipe.classList.add('is-gone');
      setTimeout(() => { vwSwipe.hidden = true; }, 420);
    }
    // The zoom (see "Zoom" below) and the gesture under way on the photo
    const Z = { s: 1, x: 0, y: 0, fit: null, max: 6, raf: 0, tick: 0, anim: null, fling: null };
    let gz = null, g = null, lastTap = null, tapTimer = 0;
    const fingers = new Map();
    // The viewer opens each photo as the 1600px "view" picture (a third of the size of the full one, so a swipe lands quickly even on
    // a slow connection); zooming in swaps in the full-size one (sharpen). An older server sends no viewUrl: then it is the full one
    const urlAt = (i) => { const p = M.a?.photoItems?.[i]; return p ? (p.viewUrl || p.url || pic(M.a.pics[i], 1600, 1000)) : ''; };
    const sideOff = () => innerWidth + SLIDE_GAP;
    // Photos already fetched and decoded, kept (the last few dozen) so moving back and forth never waits or
    // flickers. A photo that's ready swaps in on the very next frame
    const imgCache = new Map();
    // The photo on screen loads at the browser's high priority; everything else (the photos either side, the small
    // pictures) at low, and the neighbours only start once the photo on screen has loaded (`gate`), so they can never
    // slow it down: they used to start together with it and share the connection
    let gate = Promise.resolve();
    function cacheImg(url, priority = 'low') {
      if (!url) return null;
      let c = imgCache.get(url);
      if (c) {
        imgCache.delete(url); imgCache.set(url, c);
        // a neighbour that is wanted now: ask again at high priority (the browser raises the request already under way)
        if (priority === 'high' && c.priority !== 'high' && !c.ready) { c.priority = 'high'; const again = new Image(); again.fetchPriority = 'high'; again.src = url; }
        return c;
      }
      const img = new Image(); img.decoding = 'async'; img.fetchPriority = priority; img.src = url;
      c = { img, ready: false, priority };
      c.p = img.decode().then(() => { c.ready = true; }, () => { c.ready = img.complete && img.naturalWidth > 0; });
      imgCache.set(url, c);
      while (imgCache.size > 400) imgCache.delete(imgCache.keys().next().value);
      return c;
    }
    const isReady = (url) => { const c = url && imgCache.get(url); return !!c && (c.ready || (c.img.complete && c.img.naturalWidth > 0)); };
    // Where the three photos sit, dx pixels into a swipe (a zoomed photo keeps its own place)
    function place(dx) {
      const off = sideOff();
      if (!isZoomed()) vwImg.style.transform = dx ? `translate3d(${dx}px, 0, 0)` : '';
      vwPrevImg.style.transform = `translate3d(${dx - off}px, 0, 0)`;
      vwNextImg.style.transform = `translate3d(${dx + off}px, 0, 0)`;
    }
    // The photos either side, ready for a swipe. Only the finished photo is ever drawn: until it has loaded the side is empty
    // (no old photo, no small or soft stand-in), and the photo appears the moment it is in
    function fillSide(el, i) {
      if (i == null) { el.removeAttribute('src'); el.dataset.want = ''; return; }
      const url = urlAt(i);
      if (el.dataset.want === url && el.getAttribute('src')) return;
      el.dataset.want = url;
      el.decoding = 'async';
      el.removeAttribute('src');   // an <img> goes on showing its last picture until the new one is decoded: never that
      const sharp = () => { if (el.dataset.want !== url) return; el.style.width = ''; el.style.height = ''; el.style.opacity = ''; el.src = url; };
      if (isReady(url)) { sharp(); return; }
      el.style.width = ''; el.style.height = '';
      el.style.opacity = '0';
      gate.then(() => { if (el.dataset.want === url) cacheImg(url).p.then(sharp); });
    }
    function paintSides() {
      fillSide(vwPrevImg, stepTarget(-1));
      fillSide(vwNextImg, stepTarget(1));
      place(0);
    }
    // Puts photo i on the main image. Only the finished photo is ever drawn: when it is already loaded it is there on the next
    // frame; otherwise nothing is shown (not the last photo, not a small or soft picture of this one) and it fades in the
    // moment it has loaded and decoded
    let vwSeq = 0;
    function setPhoto(i, alt) {
      const seq = ++vwSeq, url = urlAt(i);
      const full = cacheImg(url, 'high');
      gate = isReady(url) ? Promise.resolve() : full.p;
      // another photo than the one showing: empty it first, so the old picture is never drawn in its place
      const id = M.a?.photoItems?.[i]?.id || url;
      if (vwImg.dataset.id !== String(id)) { vwImg.removeAttribute('src'); vwImg.dataset.id = id; }
      const show = (late) => {
        if (seq !== vwSeq) return;
        vwImg.style.width = ''; vwImg.style.height = ''; vwImg.style.opacity = ''; vwImg.src = url; vwImg.alt = alt;
        if (isZoomed()) zRefit();
        sharpenSoon();
        if (late) { setAmbient(thumbAt(i)); if (!still) vwImg.animate({ opacity: [0, 1] }, { duration: 160, easing: 'ease-out' }); }
      };
      if (isReady(url)) { show(false); return; }
      vwImg.removeAttribute('src');
      vwImg.style.width = ''; vwImg.style.height = '';
      vwImg.style.opacity = '0'; vwImg.alt = alt;
      full.p.then(() => show(true));
    }
    // The next two photos either way load in the background too, so moving along never waits
    // Which way you are going (1 forward, -1 back), so what is ahead of you loads before what is behind you
    let travel = 1, lastAt = -1;
    function prefetchAround() {
      const ahead = travel, behind = -travel;
      const one = (d, full = true) => {
        const t = stepTarget(d);
        if (t == null) return;
        if (full) cacheImg(urlAt(t));
      };
      // the photo next to this one, in your direction, starts at once, beside the one on screen; the one behind waits its turn
      one(ahead);
      gate.then(() => {
        one(behind);
        // then, once the one on screen is in: the photos in the order you are likely to reach them: up to six ahead and three behind
        for (const d of [ahead * 2, ahead * 3, behind * 2, ahead * 4, ahead * 5, behind * 3, ahead * 6]) one(d);
        warmAlbum();
      });
    }
    // The rest of the album, nearest photos first, three at a time, once the photo on screen is in: a jump along the strip then
    // finds a sharp photo already there. Sparing on a phone's data (data saver, a slow or mobile connection): just the nearest few.
    let warmQueue = [], warming = 0;
    function warmPump() {
      while (viewer.open && warming < 3 && warmQueue.length) {
        const t = warmQueue.shift(), url = urlAt(t);
        if (!url || isReady(url)) continue;
        warming++;
        cacheImg(url).p.then(() => { warming--; warmPump(); });
      }
    }
    function warmAlbum() {
      if (!viewer.open) return;
      const c = navigator.connection;
      const frugal = !!c && (!!c.saveData || /(^|-)(2g|3g)$/.test(c.effectiveType || '') || c.type === 'cellular');
      const cap = frugal ? 8 : 60, order = [];
      for (let d = 1; order.length < cap; d++) {
        const a = stepTarget(travel * d), b = stepTarget(-travel * d);
        if (a == null && b == null) break;
        if (a != null) order.push(a);
        if (b != null) order.push(b);
      }
      warmQueue = order;
      warmPump();
    }
    // While photos are flying past, the soft glow behind them changes once they stop, not on every one
    let lastLoadAt = 0, ambT = 0;
    function vwLoad(fade) {
      const p = current();
      if (!p) return;
      unzoom();
      // This photo's own reactions (not the last photo's), its React button and its cover badge
      renderSocial();
      if (!viewer.open) vwPaint();
      if (lastAt >= 0 && M.i !== lastAt) travel = M.i > lastAt ? 1 : -1;
      lastAt = M.i;
      setPhoto(M.i, `Photo ${M.i + 1}${p.by ? ', added by ' + p.by : ''}`);
      paintSides();
      const now = performance.now(), quick = now - lastLoadAt < 350;
      lastLoadAt = now;
      clearTimeout(ambT);
      // (the glow is the colour of the photo on screen: for a photo still on its way it changes when the photo appears)
      if (!isReady(urlAt(M.i))) { /* setPhoto does it when the photo is in */ }
      else if (quick && viewer.open) ambT = setTimeout(() => setAmbient(thumbAt(M.i)), 180); else setAmbient(thumbAt(M.i));
      paintFilm();
      prefetchAround();
      prefetchWho(p);
      if (viewer.open) syncAddress(); else setTimeout(syncAddress, 0);   // (the viewer opens right after this)
      // (nothing of the new photo to show yet: the fade would bring the old photo back for a moment, so there is none)
      if (!fade || still || vwImg.style.opacity === '0') return;
      // A jump (the strip along the bottom): a quick soft fade, never a wait
      vwImg.getAnimations().forEach((a) => a.cancel());
      vwImg.animate([{ opacity: .35, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: SOFT_EASE });
    }
    // Slide to the next (1) or previous (-1) photo, carrying on from dx pixels into a swipe. False at either end.
    // `quick`: more slides are waiting (fast swipes, a held arrow key), so this one goes faster
    const besideSoon = afterPaint();
    function slideTo(d, fromDx = 0, speed = 0, quick = false) {
      const t = stepTarget(d);
      if (t == null || sliding) return false;
      if (still) { show(t); return true; }
      // It slides at once, never holding the photo you are on while the next one loads. If the next photo is still on its way, the
      // request is raised to high priority (its side stays empty until the finished photo is in: no old photo, no soft stand-in)
      if (!isReady(urlAt(t))) cacheImg(urlAt(t), 'high');
      sliding = true;
      const tid = M.a.photoItems?.[t]?.id;   // followed by its id: someone's new upload mid-slide moves every number along
      fillSide(d > 0 ? vwNextImg : vwPrevImg, t);   // (already there, unless the album just changed)
      // The buttons, reactions and count change with the photo as it starts to move, not once it has landed (and a tap on
      // them mid-slide is for the photo coming in)
      M.i = t;
      const off = sideOff(), side = d > 0 ? vwNextImg : vwPrevImg, left = Math.abs(-d * off - fromDx);
      // Quicker when the finger was moving fast, never slower than a calm 340ms
      const duration = quick ? 190 : clamp(speed ? left / Math.max(Math.abs(speed) * 1.6, .9) : 340, 160, 340);
      const go = (el, a) => el.animate([{ transform: `translate3d(${a}px, 0, 0)` }, { transform: `translate3d(${a - d * off - fromDx}px, 0, 0)` }], { duration, easing: quick ? 'cubic-bezier(.3, .7, .4, 1)' : 'cubic-bezier(.2, .9, .3, 1)', fill: 'forwards' });
      const runs = [go(vwImg, fromDx), go(vwPrevImg, fromDx - off), go(vwNextImg, fromDx + off)];
      // The buttons, reactions and strip follow one drawn frame later, so the photo's first step is never held up by them (MOM-089)
      besideSoon(() => { if (M.i !== t) return; renderSocial(); paintFilm(t); });
      hideSwipeHint(true);
      runs[0].finished.then(() => {
        // The main photo takes over exactly what slid in (the same picture, at the same size), then everything
        // snaps back home unseen
        vwSeq++;
        vwImg.style.width = side.style.width; vwImg.style.height = side.style.height; vwImg.style.opacity = side.style.opacity;
        const src = side.getAttribute('src');
        const land = () => {
          const at = tid ? M.a?.photoItems?.findIndex((p) => p.id === tid) : -1;
          M.i = at >= 0 ? at : Math.min(t, (M.a?.pics.length || 1) - 1);
          side.dataset.want = '';
          runs.forEach((a) => a.cancel());
          sliding = false;
          vwLoad(false);
          runQueuedSlide();
        };
        // (the animations hold the main picture off to the side until the new photo is decoded: the old one never shows again)
        // (waits for the decode however long it takes: giving up early could show the photo you just left)
        if (src) { vwImg.dataset.id = tid || ''; vwImg.src = src; Promise.race([vwImg.decode().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]).then(land); }
        else { vwImg.style.opacity = '0'; land(); }
      }, () => { sliding = false; queuedSlide = 0; });
      navigator.vibrate?.(4);
      return true;
    }
    // Swipes and arrow presses made while a slide is still running add up, and carry straight on once it lands.
    // Three or more waiting: it jumps straight there rather than making you watch every photo go by
    let queuedSlide = 0;
    const queueSlide = (d) => { queuedSlide = clamp(queuedSlide + d, -30, 30); };
    function runQueuedSlide() {
      if (jumpAfter != null) {
        const n = M.a?.photoItems?.findIndex((p) => p.id === jumpAfter) ?? -1;
        jumpAfter = null; queuedSlide = 0;
        if (viewer.open && !viewer._closing && n >= 0 && n !== M.i) { show(n); hideSwipeHint(true); }
        return;
      }
      const q = queuedSlide;
      queuedSlide = 0;
      if (!q || !viewer.open || viewer._closing || sliding) return;
      const d = Math.sign(q);
      if (Math.abs(q) >= 3) {
        const at = M.i;
        let t = at;
        for (let k = 0; k < Math.abs(q); k++) { M.i = t; const n = stepTarget(d); if (n == null) break; t = n; }
        M.i = at;
        if (t !== at) { show(t); hideSwipeHint(true); }
        return;
      }
      if (slideTo(d, 0, 0, true)) queuedSlide = q - d;
    }
    // Back into place after a swipe that didn't go far enough (or ran into the first or last photo)
    function settleX(fromDx) {
      place(0);
      if (still || !fromDx) return;
      const off = sideOff(), o = { duration: 420, easing: 'cubic-bezier(.25, 1.25, .5, 1)' };
      vwImg.animate([{ transform: `translate3d(${fromDx}px, 0, 0)` }, { transform: 'none' }], o);
      vwPrevImg.animate([{ transform: `translate3d(${fromDx - off}px, 0, 0)` }, { transform: `translate3d(${-off}px, 0, 0)` }], o);
      vwNextImg.animate([{ transform: `translate3d(${fromDx + off}px, 0, 0)` }, { transform: `translate3d(${off}px, 0, 0)` }], o);
    }
    function openViewer(from = null) {
      if (!M.a || !M.a.pics.length || viewer.open) return;
      viewer.classList.remove('is-zoomed', 'is-bare', 'is-pulling', 'has-sheet');
      vwBg.style.opacity = '';
      vwLoad(false);
      vwHint.hidden = vwHinted; vwHinted = true;
      if (!finePointer) vwHint.textContent = 'Pinch to zoom. Double-tap to react with a ❤️';
      viewer.showModal();
      vwFilm._shown = false; paintFilm();
      showSwipeHint();
      viewer.focus({ preventScroll: true });   // nothing is highlighted when the viewer opens (no ring on a button), and the keys still work (audit 13)
      if (still) return;
      // The dark fades up, the bars follow, and the photo grows out of the album's photo into place
      vwBg.animate({ opacity: [0, 1] }, { duration: 320, easing: 'ease-out' });
      for (const el of viewer.querySelectorAll('.vw-top, .vw-foot, .vw-film')) el.animate({ opacity: [0, 1] }, { duration: 120, easing: 'ease-out' });
      const go = () => {
        const a = from?.getBoundingClientRect(), b = vwImg.getBoundingClientRect();
        if (!a || !a.width || !b.width) { vwImg.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: SOFT_EASE }); return; }
        vwImg.animate([
          { transform: `translate(${a.left + a.width / 2 - (b.left + b.width / 2)}px, ${a.top + a.height / 2 - (b.top + b.height / 2)}px) scale(${Math.max(a.width / b.width, a.height / b.height)})`, borderRadius: '22px' },
          { transform: 'none', borderRadius: '6px' },
        ], { duration: 480, easing: SOFT_EASE });
      };
      vwImg.complete && vwImg.naturalWidth ? go() : vwImg.addEventListener('load', go, { once: true });
    }
    // Closing: the photo shrinks back into its place in the album while the dark fades away. From a pull
    // down, it carries on from wherever your finger let go
    function closeViewer() {
      if (!viewer.open || viewer._closing) return;
      closePicker(false);
      if (still) { viewer.close(); return; }
      viewer._closing = true;
      const tile = thumbsEl.children[M.i], tImg = tile && !tile.hidden ? tile.querySelector('img') : null;
      tile?.scrollIntoView({ block: 'nearest' });
      const from = vwImg.style.transform || 'none', fromBg = +(vwBg.style.opacity || 1);
      vwImg.getAnimations().forEach((a) => a.cancel());
      vwImg.style.transform = '';
      const a = tImg?.getBoundingClientRect(), b = vwImg.getBoundingClientRect();
      const box = albumModal.querySelector('.album-scroll')?.getBoundingClientRect();
      const seen = a && b.width && box && a.bottom > box.top && a.top < box.bottom;
      const ease = 'cubic-bezier(.32, .72, 0, 1)', duration = 380;
      const to = seen
        ? `translate(${a.left + a.width / 2 - (b.left + b.width / 2)}px, ${a.top + a.height / 2 - (b.top + b.height / 2)}px) scale(${Math.max(a.width / b.width, a.height / b.height)})`
        : `translateY(${from === 'none' ? 60 : innerHeight * .5}px) scale(.8)`;
      const jobs = [
        vwImg.animate(seen
          ? [{ transform: from, opacity: 1, borderRadius: '6px' }, { transform: to, opacity: 1, borderRadius: '4px', offset: .85 }, { transform: to, opacity: 0, borderRadius: '4px' }]
          : [{ transform: from, opacity: 1 }, { transform: to, opacity: 0 }], { duration, easing: ease, fill: 'forwards' }).finished,
        vwBg.animate({ opacity: [fromBg, 0] }, { duration: duration - 60, easing: 'ease-out', fill: 'forwards' }).finished,
      ];
      for (const el of viewer.querySelectorAll('.vw-top, .vw-foot, .vw-nav, .vw-film, .vw-swipe')) el.animate({ opacity: [getComputedStyle(el).opacity, 0] }, { duration: 160, easing: 'ease-out', fill: 'forwards' });
      Promise.all(jobs).catch(() => {}).then(() => {
        viewer.close();
        viewer.getAnimations({ subtree: true }).forEach((x) => x.cancel());
        vwBg.style.opacity = ''; viewer.classList.remove('is-bare', 'is-pulling');
        viewer._closing = false;
      });
    }
    // Arrow keys and the arrow buttons: slide along, going round from the last photo to the first
    const vwStep = (d) => {
      if (sliding) { queueSlide(d); return; }   // (pressed again mid-slide: it carries on once this one lands)
      if (slideTo(d)) return;
      const t = stepTarget(d, true);
      if (t != null) show(t);
    };
    document.getElementById('vwClose').addEventListener('click', closeViewer);
    document.getElementById('vwDel').addEventListener('click', (e) => { const p = current(); if (p) binPhotos([p], e.currentTarget); });
    document.getElementById('vwHide').addEventListener('click', (e) => { const p = current(); if (p) hidePhotos([p], e.currentTarget); });
    document.getElementById('vwReport').addEventListener('click', (e) => { const p = current(); if (p) reportPhoto(p, e.currentTarget); });
    // ---- Report a photo (Terms: "Reporting a photo"): a reason and an optional note go to the server, the photo
    // leaves the reporter's view straight away, and enough reports hide it for everyone until staff decide ----
    function reportPhoto(p, from) {
      const a = M.a;
      if (!a || !canHide(a, p)) return;
      const d = document.createElement('dialog');
      d.className = 'ev-ask';
      d.setAttribute('aria-labelledby', 'rpTitle');
      d.innerHTML = `<form method="dialog" style="display:grid;gap:.7rem">
        <h2 id="rpTitle">Report this photo?</h2>
        <p>Tell us what's wrong. You won't see it again, and we'll take a look.</p>
        <label class="acct-field rp-field"><span>Reason</span>
          <select name="reason">
            <option value="" disabled selected hidden>Choose a reason</option>
            <option value="nudity">Nudity or sexual content</option>
            <option value="abuse">Violence, hate or harassment</option>
            <option value="privacy">I'm in it and didn't agree to it</option>
            <option value="copyright">It's my photo or work (copyright)</option>
            <option value="other">Something else</option>
          </select></label>
        <label class="acct-field rp-field"><span>More detail (optional)</span>
          <textarea name="note" maxlength="1000" rows="3" placeholder="Anything that helps us check it"></textarea></label>
        <p class="rp-err" role="alert"></p>
        <div class="mq-row"><button class="mq-btn is-light" type="button" data-no>Cancel</button><button class="mq-btn" type="submit" data-yes>Report</button></div>
      </form>`;
      document.body.append(d);
      const form = d.querySelector('form'), err = d.querySelector('.rp-err'), yes = d.querySelector('[data-yes]');
      const done = () => { if (d.open) d.close(); d.remove(); from?.focus?.(); };
      d.querySelector('[data-no]').addEventListener('click', done);
      d.addEventListener('cancel', (e) => { e.preventDefault(); done(); });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const reason = form.reason.value;
        // (the select is hidden behind Momento's glass dropdown: focus its button)
        if (!reason) { err.textContent = 'Choose a reason.'; (form.reason.nextElementSibling || form.reason).focus(); return; }
        if (yes.disabled) return;
        yes.disabled = true; yes.textContent = 'Reporting…';
        try {
          const r = await momentoApi('/api/photos/' + encodeURIComponent(p.id) + '/report', momentoJson('POST', { reason, note: form.note.value.trim() }));
          done();
          Momento.toast('Photo reported', r.message || 'Thanks for telling us. You won’t see this photo any more.');
          try { await afterPhotos(a, M.i); } catch {}
        } catch (e2) { err.textContent = e2.message; yes.disabled = false; yes.textContent = 'Report'; }
      });
      d.showModal();
      requestAnimationFrame(() => (form.reason.nextElementSibling || form.reason).focus());   // the dropdown is added a moment later
    }
    // Back in the grid, the photo you were looking at is the one in view
    viewer.addEventListener('close', () => syncAddress());
    viewer.addEventListener('close', () => { thumbsEl.children[M.i]?.scrollIntoView({ block: 'nearest' }); thumbsEl.children[M.i]?.focus({ preventScroll: true }); });
    document.getElementById('vwPrev').addEventListener('click', () => vwStep(-1));
    document.getElementById('vwNext').addEventListener('click', () => vwStep(1));
    document.getElementById('vwDownload').addEventListener('click', () => { const p = current(); if (p) saveFile(p.downloadUrl || window.MOMENTO_API + '/api/photos/' + p.id + '/download'); });
    vwMark.addEventListener('click', () => setBookmark(!isBookmarked(current())));
    viewer.addEventListener('cancel', (e) => { e.preventDefault(); if (isZoomed()) unzoom(true); else closeViewer(); });
    viewer.addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, .rx-picker, .rx-who')) return;   // typing a search, or moving through the emoji
      // Zoomed, the arrow keys look around the photo; otherwise left and right move between photos
      const PAN = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (PAN && isZoomed() && zMeasure()) { e.preventDefault(); const [x, y] = zClampXY(Z.s, Z.x + PAN[0] * 120, Z.y + PAN[1] * 120); zAnimTo(Z.s, x, y, 180); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); vwStep(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); vwStep(-1); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(zTarget() * 1.5, undefined, undefined, true); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); setZoom(zTarget() / 1.5, undefined, undefined, true); }
      else if (e.key === '0') { e.preventDefault(); unzoom(true); }
    });
    // Zoom: the photo keeps its fitted size and is scaled and moved with a transform, so zooming and looking
    // around never re-lays out the page and stays smooth. Every way in zooms around the spot under the pointer
    // (or between your fingers), from the fitted size up to Z.max:
    //   a pinch on a phone (as many times as you like, in or out), a trackpad pinch on a Mac or a laptop
    //   (Safari's own pinch too), Ctrl or ⌘ + the wheel, the mouse wheel, a click, the − and + buttons, + − 0.
    // Zoomed: drag (a finger, the mouse, a trackpad scroll or the arrow keys) to look around. It glides on a
    // little after a flick, gives a little at the edges, and never leaves the photo's edge inside the screen
    const vwZoomIn = document.getElementById('vwZoomIn'), vwZoomOut = document.getElementById('vwZoomOut'), vwZoomFit = document.getElementById('vwZoomFit');
    const zoomLevel = () => Z.s;
    function isZoomed() { return Z.s > 1.01; }
    // The photo's fitted size and centre on screen (transforms don't change these, so this is cheap and exact)
    function zMeasure() {
      const w = vwImg.offsetWidth, h = vwImg.offsetHeight;
      if (!w || !h) return false;
      const sr = vwStage.getBoundingClientRect();
      Z.fit = { w, h, cx: sr.left + vwImg.offsetLeft + w / 2, cy: sr.top + vwImg.offsetTop + h / 2 };
      Z.max = clamp(((vwImg.naturalWidth || w) / w) * 2, 6, 10);
      return true;
    }
    // How far the photo may move at scale s. Where it is wider (or taller) than the screen, its edges stay at or beyond
    // the screen's; where it isn't, it stays in its own centred place (it can't be dragged about on the dark)
    function zBounds(s) {
      const f = Z.fit, W = f.w * s, H = f.h * s, vw = innerWidth, vh = innerHeight;
      return {
        x0: W > vw ? Math.min(0, vw - f.cx - W / 2) : 0, x1: W > vw ? Math.max(0, W / 2 - f.cx) : 0,
        y0: H > vh ? Math.min(0, vh - f.cy - H / 2) : 0, y1: H > vh ? Math.max(0, H / 2 - f.cy) : 0,
      };
    }
    // Zooming back out, close to the fitted size counts as fitted: it goes home by itself
    const nearFit = (s, from) => (s < from && s < 1.3 ? 1 : s);
    const zClampXY = (s, x, y) => { const b = zBounds(s); return [clamp(x, b.x0, b.x1), clamp(y, b.y0, b.y1)]; };
    // Past an edge it gives a little, like a rubber band
    const give = (v, lo, hi) => (v < lo ? lo - (lo - v) / (1 + (lo - v) / 160) : v > hi ? hi + (v - hi) / (1 + (v - hi) / 160) : v);
    // Where the photo goes so that the spot under (px, py) stays under it at scale s
    function zAround(s, px, py) {
      const f = Z.fit, qx = (px - f.cx - Z.x) / Z.s, qy = (py - f.cy - Z.y) / Z.s;
      return [px - f.cx - s * qx, py - f.cy - s * qy];
    }
    function zDraw() {
      cancelAnimationFrame(Z.raf); Z.raf = 0;
      const moved = Z.s > 1.001 || Math.abs(Z.x) > .5 || Math.abs(Z.y) > .5;
      vwImg.style.transform = moved ? `translate3d(${Z.x}px, ${Z.y}px, 0) scale(${Z.s})` : '';
      const z = isZoomed();
      if (viewer.classList.contains('is-zoomed') !== z) {
        viewer.classList.toggle('is-zoomed', z); vwStage.classList.toggle('is-zoomed', z);
        if (z) { vwHint.hidden = true; if (openPick) closePicker(false); sharpen(false); }
      }
      paintZoom();
    }
    // A photo showing its 1600px picture gets the full-size one put in its place once that is fetched and decoded (the same shape,
    // so nothing moves): at once when someone zooms in, and, on a big sharp screen only (its short side is 1750 device pixels or more), a moment
    // after the photo has settled, never on Data saver or a slow connection. The photo itself is never held up by it.
    let sharpT = 0;
    function sharpen(always = true) {
      const i = M.i, p = M.a?.photoItems?.[i];
      if (!p || !p.viewUrl || !p.url || p.viewUrl === p.url) return;
      const abs = (u) => new URL(u, location.href).href;
      if (vwImg.currentSrc !== abs(p.viewUrl)) return;
      cacheImg(p.url, 'high').p.then(() => {
        if (M.i === i && !sliding && (always || isZoomed()) && vwImg.currentSrc === abs(p.viewUrl) && isReady(p.url)) vwImg.src = p.url;
      });
    }
    function sharpenSoon() {
      clearTimeout(sharpT);
      const c = navigator.connection;
      if (c?.saveData || /(^|-)[23]g$/.test(c?.effectiveType || '') || Math.min(innerWidth, innerHeight) * (devicePixelRatio || 1) < 1750) return;   // (a phone's 1600px is plenty)
      sharpT = setTimeout(() => sharpen(true), 700);
    }
    const zQueue = () => { if (!Z.raf) Z.raf = requestAnimationFrame(zDraw); };
    // While the photo moves it's kept on its own layer; once it rests it's drawn again, sharp at the new size
    const zMoving = (on) => vwStage.classList.toggle('is-moving', on);
    function zStop() { Z.anim = null; Z.fling = null; cancelAnimationFrame(Z.tick); Z.tick = 0; }
    function zTick(now) {
      Z.tick = 0;
      if (Z.anim) {
        const a = Z.anim, t = Math.min(1, (now - a.t0) / a.dur), e = easeOut(t);
        Z.s = lerp(a.s0, a.s1, e); Z.x = lerp(a.x0, a.x1, e); Z.y = lerp(a.y0, a.y1, e);
        if (t >= 1) Z.anim = null;
      } else if (Z.fling) {
        // Gliding on after a flick, slowing down; at an edge it stops quickly and settles back
        const f = Z.fling, dt = Math.min(32, now - f.t);
        f.t = now;
        Z.x += f.vx * dt; Z.y += f.vy * dt;
        const b = zBounds(Z.s), out = Z.x < b.x0 || Z.x > b.x1 || Z.y < b.y0 || Z.y > b.y1;
        const decay = Math.pow(out ? .6 : .95, dt / 16);
        f.vx *= decay; f.vy *= decay;
        if (Math.hypot(f.vx, f.vy) < .03) { Z.fling = null; zDraw(); zSettle(); return; }
      }
      zDraw();
      if (Z.anim || Z.fling) Z.tick = requestAnimationFrame(zTick); else zMoving(false);
    }
    function zAnimTo(s, x, y, dur = 280) {
      zStop();
      if (still) { Z.s = s; Z.x = x; Z.y = y; zDraw(); zMoving(false); return; }
      Z.anim = { s0: Z.s, x0: Z.x, y0: Z.y, s1: s, x1: x, y1: y, t0: performance.now(), dur };
      zMoving(true);
      Z.tick = requestAnimationFrame(zTick);
    }
    function zFling(vx, vy) {
      zStop();
      Z.fling = { vx: clamp(vx, -4, 4), vy: clamp(vy, -4, 4), t: performance.now() };
      zMoving(true);
      Z.tick = requestAnimationFrame(zTick);
    }
    // After a pinch or a drag: back within the limits (zoom and edges), smoothly
    function zSettle(px = innerWidth / 2, py = innerHeight / 2, zoomedOut = false) {
      if (!Z.fit && !zMeasure()) return;
      if (Z.s < 1.02 || (zoomedOut && Z.s < 1.3)) { zAnimTo(1, 0, 0); return; }
      const s = Math.min(Z.s, Z.max);
      let [x, y] = s !== Z.s ? zAround(s, px, py) : [Z.x, Z.y];
      [x, y] = zClampXY(s, x, y);
      if (Math.abs(s - Z.s) < .001 && Math.abs(x - Z.x) < .5 && Math.abs(y - Z.y) < .5) { Z.s = s; Z.x = x; Z.y = y; zDraw(); zMoving(false); return; }
      zAnimTo(s, x, y, 300);
    }
    // The layout changed under a zoomed photo (a new window size, the sharp photo arriving): measure again
    function zRefit() { if (!zMeasure()) return; [Z.x, Z.y] = zClampXY(Z.s, Z.x, Z.y); zDraw(); }
    const zTarget = () => (Z.anim ? Z.anim.s1 : Z.s);
    function paintZoom() {
      const lv = zoomLevel(), text = lv > 1.01 ? `${Math.round(lv * 10) / 10}×` : 'Fit';
      if (vwZoomFit.textContent !== text) vwZoomFit.textContent = text;
      const outOff = lv <= 1.01, inOff = lv >= Z.max - .01;
      if (vwZoomOut.disabled !== outOff) vwZoomOut.disabled = outOff;
      // "Fit" does nothing while the photo already fits: Tab passes over it (it was the first stop, with a ring, as soon as the viewer opened)
      const fitTab = outOff ? -1 : 0; if (vwZoomFit.tabIndex !== fitTab) vwZoomFit.tabIndex = fitTab;
      if (vwZoomIn.disabled !== inOff) vwZoomIn.disabled = inOff;
    }
    function setZoom(lv, x = innerWidth / 2, y = innerHeight / 2, animate = false) {
      if (!zMeasure()) return;
      const from = zTarget();
      Z.anim = null; Z.fling = null;
      const s = nearFit(clamp(lv, 1, Z.max), from);
      let [tx, ty] = zAround(s, x, y);
      [tx, ty] = zClampXY(s, tx, ty);
      if (animate) zAnimTo(s, tx, ty);
      else { zStop(); Z.s = s; Z.x = tx; Z.y = ty; zDraw(); }
    }
    vwZoomIn.addEventListener('click', () => setZoom(zTarget() * 1.5, undefined, undefined, true));
    vwZoomOut.addEventListener('click', () => setZoom(zTarget() / 1.5, undefined, undefined, true));
    vwZoomFit.addEventListener('click', () => unzoom(true));
    function unzoom(animate = false) {
      gz = null;
      if (animate && !still && (isZoomed() || Z.anim)) { if (Z.fit || zMeasure()) { zAnimTo(1, 0, 0); return; } }
      zStop();
      const was = Z.s !== 1 || Z.x || Z.y;
      Z.s = 1; Z.x = 0; Z.y = 0;
      cancelAnimationFrame(Z.raf); Z.raf = 0;
      if (was) vwImg.style.transform = '';
      viewer.classList.remove('is-zoomed'); vwStage.classList.remove('is-zoomed', 'is-dragging', 'is-moving');
      paintZoom();
    }
    // A click (or the first of a pinch's steps from the keys) on the fitted photo: 2.5×, on the spot you picked
    function zoomAt(x, y) { setZoom(2.5, x, y, true); }

    // The wheel. A trackpad pinch (Chrome, Edge, Firefox) and Ctrl or ⌘ + the wheel always zoom. A mouse wheel
    // zooms too. A two-finger trackpad scroll zooms in from the fitted size, and looks around once zoomed.
    // Everything that arrives within one frame is added up and drawn once
    let wheel = null, wheelRaf = 0, wheelKind = { t: 0, mouse: false }, wheelIdle = 0;
    function isMouseWheel(e, dx, dy) {
      if (e.deltaMode !== 0) return true;   // Firefox counts a mouse wheel in lines
      const now = performance.now();
      if (now - wheelKind.t < 250) { wheelKind.t = now; return wheelKind.mouse; }   // one burst keeps one kind
      // A trackpad scrolls in small, uneven steps (in Chrome and Safari its wheelDelta is exactly −3× its delta);
      // a mouse wheel in whole notches of about 100
      const trackpad = dx !== 0 || Math.abs(dy) < 40 || !Number.isInteger(dy) || (e.wheelDeltaY && e.wheelDeltaY === -3 * e.deltaY);
      wheelKind = { t: now, mouse: !trackpad };
      return !trackpad;
    }
    vwStage.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (viewer._closing || gz || fingers.size) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
      const dx = e.deltaX * unit, dy = e.deltaY * unit;
      const pinch = e.ctrlKey || e.metaKey, mouse = !pinch && isMouseWheel(e, e.deltaX, e.deltaY);
      const w = wheel || (wheel = { f: 1, dx: 0, dy: 0, px: e.clientX, py: e.clientY });
      w.px = e.clientX; w.py = e.clientY;
      if (!pinch && !mouse && isZoomed()) { w.dx += dx; w.dy += dy; }
      else w.f *= Math.exp(-clamp(dy, -120, 120) * (pinch ? .012 : mouse ? .0024 : .006));
      if (!wheelRaf) wheelRaf = requestAnimationFrame(wheelApply);
    }, { passive: false });
    function wheelApply() {
      wheelRaf = 0;
      const w = wheel;
      wheel = null;
      if (!w || !viewer.open || !zMeasure()) return;
      Z.anim = null; Z.fling = null;
      if (w.f !== 1) {
        const s = nearFit(clamp(Z.s * w.f, 1, Z.max), Z.s);
        [Z.x, Z.y] = zClampXY(s, ...zAround(s, w.px, w.py));
        Z.s = s;
      }
      if (w.dx || w.dy) [Z.x, Z.y] = zClampXY(Z.s, Z.x - w.dx, Z.y - w.dy);
      zMoving(true);
      zDraw();
      clearTimeout(wheelIdle);
      wheelIdle = setTimeout(() => { if (!Z.anim && !Z.fling && !g) zMoving(false); }, 180);
    }
    // Safari's trackpad pinch arrives as its own gesture events (not as the wheel)
    viewer.addEventListener('gesturestart', (e) => {
      e.preventDefault();
      if (fingers.size || viewer._closing || !zMeasure()) return;   // (on a phone a pinch is handled as two fingers)
      zStop();
      gz = { s0: Z.s, x0: Z.x, y0: Z.y, px: e.clientX, py: e.clientY };
      zMoving(true);
    });
    viewer.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      if (!gz) return;
      const f = Z.fit, s = clamp(gz.s0 * e.scale, .85, Z.max * 1.15);
      const qx = (gz.px - f.cx - gz.x0) / gz.s0, qy = (gz.py - f.cy - gz.y0) / gz.s0;
      const b = zBounds(s);
      Z.s = s; Z.x = give(gz.px - f.cx - s * qx, b.x0, b.x1); Z.y = give(gz.py - f.cy - s * qy, b.y0, b.y1);
      zQueue();
    });
    viewer.addEventListener('gestureend', (e) => {
      e.preventDefault();
      if (!gz) return;
      const at = gz;
      gz = null;
      zSettle(at.px, at.py, Z.s < at.s0);
    });

    // Gestures on the photo. Touch: swipe sideways to move between photos (the next one rides in with your
    // finger), pull down to close, pinch to zoom (again and again, in or out), drag a zoomed photo to look
    // around, tap to hide or show the bars, tap twice for a ❤️.
    // Mouse: drag works the same; a click zooms in (or back out), a click on the dark closes
    const DOUBLE_MS = 280;
    const toggleBars = () => viewer.classList.toggle('is-bare');
    function startPinch() {
      if (!zMeasure()) { g = null; return; }
      zStop(); clearTimeout(tapTimer); lastTap = null;
      const [a, b] = [...fingers.values()];
      g = { pinch: true, d0: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, s0: Z.s, x0: Z.x, y0: Z.y };
      g.cx = g.mx; g.cy = g.my;
      zMoving(true);
    }
    function startPan(x, y, type, target, moved = false) {
      zStop();
      g = { pan: true, x, y, ox: Z.x, oy: Z.y, moved, type, target, lx: x, ly: y, lt: performance.now(), vx: 0, vy: 0 };
      zMoving(true);
    }
    vwStage.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || viewer._closing) return;
      // A new touch (no other finger down): forget any finger whose lift was missed, so a swipe is never mistaken
      // for a pinch (that left swiping stuck until the page was reloaded)
      if (e.isPrimary) fingers.clear();
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // Every finger is followed to wherever it lifts, even off the photo (over the strip or the bars)
      try { vwStage.setPointerCapture(e.pointerId); } catch {}
      // Mid-slide: the photos keep gliding, and a quick swipe now is remembered and runs the moment they land
      if (sliding) { if (fingers.size === 1) g = { queue: true, x: e.clientX, y: e.clientY, dx: 0, lx: e.clientX, lt: performance.now(), vx: 0 }; return; }
      if (fingers.size === 2) {
        // A second finger: this is a pinch. Whatever the first finger was doing is put back
        if (g?.axis === 'x') settleX(g.px ?? g.dx); else if (g?.axis === 'y') settleY(g);
        vwStage.classList.remove('is-dragging');
        startPinch();
        return;
      }
      if (fingers.size > 2) return;
      // Zoomed: one finger (or the mouse) moves the photo around
      if (isZoomed()) { startPan(e.clientX, e.clientY, e.pointerType, e.target); return; }
      const now = performance.now();
      g = { x: e.clientX, y: e.clientY, axis: null, dx: 0, dy: 0, type: e.pointerType, target: e.target, lx: e.clientX, ly: e.clientY, lt: now, vx: 0, vy: 0 };
    });
    vwStage.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!g) return;
      if (g.queue) { const t = performance.now(); g.vx = .7 * ((e.clientX - g.lx) / Math.max(1, t - g.lt)) + .3 * g.vx; g.lx = e.clientX; g.lt = t; g.dx = e.clientX - g.x; return; }
      if (g.pinch) {
        if (fingers.size < 2) return;
        const [a, b] = [...fingers.values()];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        // Beyond the fitted size or the most it zooms, it only gives a little
        let s = g.s0 * (Math.hypot(a.x - b.x, a.y - b.y) / g.d0);
        if (s < 1) s = 1 - (1 - s) / (1 + (1 - s) * 2.5);
        else if (s > Z.max) s = Z.max * (1 + (s / Z.max - 1) / (1 + (s / Z.max - 1) * 4));
        // The spot that was between your fingers stays between them, wherever they go
        const f = Z.fit, qx = (g.mx - f.cx - g.x0) / g.s0, qy = (g.my - f.cy - g.y0) / g.s0;
        const bd = zBounds(Math.max(1, s));
        Z.s = s; Z.x = give(mx - f.cx - s * qx, bd.x0, bd.x1); Z.y = give(my - f.cy - s * qy, bd.y0, bd.y1);
        g.cx = mx; g.cy = my;
        zQueue();
        return;
      }
      if (g.pan) {
        const now = performance.now(), dt = Math.max(1, now - g.lt);
        g.vx = .7 * ((e.clientX - g.lx) / dt) + .3 * g.vx; g.vy = .7 * ((e.clientY - g.ly) / dt) + .3 * g.vy;
        g.lx = e.clientX; g.ly = e.clientY; g.lt = now;
        const dx = e.clientX - g.x, dy = e.clientY - g.y;
        if (!g.moved) {
          if (Math.hypot(dx, dy) < 6) return;
          g.moved = true; clearTimeout(tapTimer); lastTap = null;
          vwStage.classList.add('is-dragging');
        }
        const b = zBounds(Z.s);
        Z.x = give(g.ox + dx, b.x0, b.x1); Z.y = give(g.oy + dy, b.y0, b.y1);
        zQueue();
        return;
      }
      const now = performance.now(), dt = Math.max(1, now - g.lt);
      g.vx = .7 * ((e.clientX - g.lx) / dt) + .3 * g.vx; g.vy = .7 * ((e.clientY - g.ly) / dt) + .3 * g.vy;
      g.lx = e.clientX; g.ly = e.clientY; g.lt = now;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.axis) {
        if (Math.hypot(dx, dy) < 8) return;
        g.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        clearTimeout(tapTimer); lastTap = null;
        g.wasBare = viewer.classList.contains('is-bare');
        [vwImg, vwPrevImg, vwNextImg].forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
        if (openPick) closePicker(false);
      }
      g.dx = dx; g.dy = dy;
      if (g.axis === 'x') {
        // Past the first or last photo it gives a little, like a rubber band
        const can = stepTarget(dx < 0 ? 1 : -1) != null;
        g.px = can ? dx : dx / (1 + Math.abs(dx) / 120);   // where the photo actually is: settling starts from here, not the finger
        place(g.px);
      } else {
        // Pulling down: the photo follows (and shrinks a touch) as the dark thins out; up only gives a little
        const y = dy > 0 ? dy : dy / (1 + Math.abs(dy) / 80), p = clamp(Math.max(0, dy) / (innerHeight * .45), 0, 1);
        vwImg.style.transform = `translate3d(${dx * .5}px, ${y}px, 0) scale(${1 - p * .22})`;
        vwBg.style.opacity = String(1 - p * .85);
        viewer.classList.add('is-pulling', 'is-bare');
      }
    });
    function settleY(s) {
      const from = vwImg.style.transform, fromBg = +(vwBg.style.opacity || 1);
      vwImg.style.transform = ''; vwBg.style.opacity = '';
      viewer.classList.remove('is-pulling');
      if (!s.wasBare) viewer.classList.remove('is-bare');
      if (still || !from) return;
      vwImg.animate([{ transform: from }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.25, 1.2, .5, 1)' });
      vwBg.animate({ opacity: [fromBg, 1] }, { duration: 300, easing: 'ease-out' });
    }
    // A tap. Two close together on the photo: react with a heart. One waits a moment to be sure it isn't the
    // first of two, then (touch) hides or shows the bars, or (mouse) zooms in on the photo, back out when it's
    // zoomed, or closes on the dark
    function tapAt(e, s) {
      if (justDismissed()) return;
      const now = performance.now(), x = e.clientX, y = e.clientY, onImg = s.target === vwImg, touch = s.type !== 'mouse';
      clearTimeout(tapTimer);
      if (lastTap && now - lastTap.t < DOUBLE_MS && Math.hypot(x - lastTap.x, y - lastTap.y) < 40 && lastTap.onImg && onImg) {
        lastTap = null;
        doubleTap(x, y);
        return;
      }
      lastTap = { t: now, x, y, onImg };
      tapTimer = setTimeout(() => {
        lastTap = null;
        if (!viewer.open) return;
        if (touch) toggleBars();
        else if (isZoomed()) unzoom(true);
        else if (onImg) zoomAt(x, y); else closeViewer();
      }, onImg || touch ? DOUBLE_MS : 0);
    }
    function endGesture(e) {
      fingers.delete(e.pointerId);
      const s = g;
      if (!s) return;
      if (s.pinch) {
        // One finger still down on a zoomed photo: it carries on moving it
        const out = Z.s < s.s0;
        if (fingers.size === 1 && Z.s > 1.01 && !(out && Z.s < 1.3)) { const p = [...fingers.values()][0]; startPan(p.x, p.y, 'touch', null, true); return; }
        g = null;
        zSettle(s.cx, s.cy, out);
        return;
      }
      if (s.pan) {
        g = null;
        vwStage.classList.remove('is-dragging');
        if (s.moved) {
          const fresh = performance.now() - s.lt < 80;
          if (e.type === 'pointerup' && !still && fresh && Math.hypot(s.vx, s.vy) > .15) zFling(s.vx, s.vy); else zSettle();
          return;
        }
        zMoving(false);
        if (e.type === 'pointerup' && s.target !== null) tapAt(e, s);
        return;
      }
      g = null;
      if (s.queue) {
        if (e.type === 'pointerup' && (Math.abs(s.dx) > 30 || Math.abs(s.vx) > .3)) queueSlide(s.dx < 0 ? 1 : -1);
        if (!sliding) runQueuedSlide();
        return;
      }
      const px = s.px ?? s.dx;
      if (e.type === 'pointercancel') { if (s.axis === 'x') settleX(px); else if (s.axis === 'y') settleY(s); return; }
      if (s.axis === 'x') {
        const d = s.dx < 0 ? 1 : -1, flick = Math.abs(s.vx) > .35 && Math.sign(s.vx) === Math.sign(s.dx);
        if ((Math.abs(s.dx) > innerWidth * .22 || flick) && slideTo(d, s.dx, flick ? s.vx : 0)) return;
        settleX(px);
        return;
      }
      if (s.axis === 'y') {
        if (s.dy > 0 && (s.dy > innerHeight * .14 || (s.vy > .45 && s.dy > 30))) closeViewer();
        else settleY(s);
        return;
      }
      tapAt(e, s);
    }
    vwStage.addEventListener('pointerup', endGesture);
    vwStage.addEventListener('pointercancel', endGesture);
    // A safety net: a finger lifted anywhere is no longer down (after the photo's own handler has had it)
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => {
      if (!fingers.delete(e.pointerId) || fingers.size || !g || g.pinch || e.target === vwStage || vwStage.contains(e.target)) return;
      if (g.axis === 'x') settleX(g.px ?? g.dx); else if (g.axis === 'y') settleY(g); else if (g.pan) { vwStage.classList.remove('is-dragging'); zSettle(); }
      g = null;
    });
    vwStage.addEventListener('dblclick', (e) => e.preventDefault());
    // A drag here is always a swipe or a look around, never the browser dragging something off the page (it took the
    // swipe away: a mouse drag beside the photo selected text, and the next drag carried that text instead)
    vwStage.addEventListener('dragstart', (e) => e.preventDefault());
    vwStage.addEventListener('contextmenu', (e) => { if (e.pointerType && e.pointerType !== 'mouse') e.preventDefault(); });
    // A double-tap gives the photo a ❤️ reaction. It never takes one away: if you've already reacted, your
    // reaction stays and just pops again
    function doubleTap(x, y) {
      const p = current();
      if (!p) return;
      const add = !p.reaction;
      burst(add ? '❤️' : p.reaction, x, y);
      if (add) toggleReaction('❤️', false);
      navigator.vibrate?.(12);
    }
    function burst(emoji, x, y) {
      const el = document.getElementById('vwBurst');
      el.textContent = emoji;
      el.style.left = x + 'px'; el.style.top = y + 'px';
      el.getAnimations().forEach((a) => a.cancel());
      el.animate(still
        ? [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .7 }, { opacity: 0 }]
        : [
          { opacity: 0, transform: 'scale(.3) rotate(-12deg)' },
          { opacity: 1, transform: 'scale(1.18) rotate(4deg)', offset: .22 },
          { opacity: 1, transform: 'scale(.96) rotate(0deg)', offset: .38 },
          { opacity: 1, transform: 'scale(1)', offset: .62 },
          { opacity: 0, transform: 'translateY(-60px) scale(.85)' },
        ], { duration: 900, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    }
    viewer.addEventListener('close', () => { clearTimeout(tapTimer); lastTap = null; g = null; gz = null; fingers.clear(); sliding = false; queuedSlide = 0; clearTimeout(ambT); unzoom(); place(0); hideSwipeHint(false); });
    // Only a real change of width (a phone turned round, a window resized) resets things: the keyboard
    // opening for the emoji search changes the height, and mustn't close anything
    let lastW = innerWidth;
    addEventListener('resize', () => {
      if (innerWidth === lastW) return;
      lastW = innerWidth;
      if (viewer.open) { if (isZoomed()) zRefit(); place(0); }
      closePicker(false);
    });

    // Reactions: React opens every emoji, with a search, above the button (or as a sheet on a phone). It shuts
    // on Esc, a tap elsewhere, a pull down on its handle, or when you move to another photo
    const emojiEl = document.getElementById('vwEmoji'), rxSearch = document.getElementById('rxSearch'), rxNone = document.getElementById('rxNone');
    function fillPicker(el) {
      const E = window.MomentoEmoji;
      const groups = E ? E.groups.map((name) => [name, E.all.filter((it) => it.group === name)]) : [['Popular', REACTIONS.map((e) => ({ e, name: REACT_NAME[e] }))]];
      el.replaceChildren(...groups.map(([name, list]) => {
        const sec = document.createElement('section');
        sec.className = 'rx-sec';
        const h = document.createElement('h4'); h.textContent = name; h.id = 'rxg-' + name.toLowerCase();
        const grid = document.createElement('div');
        grid.className = 'rx-grid'; grid.setAttribute('role', 'group'); grid.setAttribute('aria-labelledby', h.id);
        grid.append(...list.map(({ e, name: label }) => {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'rx'; b.dataset.e = e; b.textContent = e;
          b.setAttribute('aria-label', label); b.title = label;
          return b;
        }));
        sec.append(h, grid);
        return sec;
      }));
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest('.rx');
        if (!b) return;
        const p = current(), e = b.dataset.e, adding = p && p.reaction !== e;
        closePicker(true);
        if (!p) return;
        toggleReaction(e, true);
        if (adding) { const r = vwImg.getBoundingClientRect(); burst(e, r.left + r.width / 2, r.top + r.height / 2); }
      });
      // Arrows move through the emoji (left, right, and a row up or down); up from the top row goes back to the search
      el.addEventListener('keydown', (ev) => {
        if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(ev.key)) return;
        ev.preventDefault(); ev.stopPropagation();
        const all = [...el.querySelectorAll('.rx:not([hidden])')], at = all.indexOf(document.activeElement);
        if (!all.length) return;
        const gridEl = el.classList.contains('is-searching') ? el : all[0].parentElement;
        const cols = Math.max(1, getComputedStyle(gridEl).gridTemplateColumns.split(' ').length);
        const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[ev.key];
        let to = ev.key === 'Home' ? 0 : ev.key === 'End' ? all.length - 1 : at + step;
        if (to < 0 && ev.key === 'ArrowUp') { rxSearch.focus(); return; }
        to = clamp(to, 0, all.length - 1);
        all[to].focus();
        all[to].scrollIntoView({ block: 'nearest' });
      });
    }
    const picker = document.getElementById('vwPicker'), reactButton = document.getElementById('vwReact');
    fillPicker(emojiEl);
    // Search: by name or a word for it ("love", "party", "cat"); Enter picks the first one found
    function filterEmoji() {
      const q = rxSearch.value.trim(), E = window.MomentoEmoji;
      // (an emoji typed into the search finds itself)
      const hits = q && isEmoji(q) && REACT_NAME[q] ? new Set([q]) : q && E ? new Set(E.search(q).map((it) => it.e)) : null;
      emojiEl.classList.toggle('is-searching', !!hits);
      for (const sec of emojiEl.querySelectorAll('.rx-sec')) {
        let any = false;
        for (const b of sec.querySelectorAll('.rx')) { const on = !hits || hits.has(b.dataset.e); b.hidden = !on; any ||= on; }
        sec.hidden = !any;
      }
      // An emoji typed or pasted from the keyboard reacts with exactly that emoji, listed or not
      emojiEl.querySelector('.rx-typed')?.remove();
      if (isEmoji(q) && !REACT_NAME[q]) {
        const sec = document.createElement('section');
        sec.className = 'rx-sec rx-typed';
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'rx rx-typed-btn'; b.dataset.e = q;
        b.innerHTML = '<span class="e" aria-hidden="true"></span><span>React with this emoji</span>';
        b.firstChild.textContent = q; b.setAttribute('aria-label', `React with ${q}`);
        sec.append(b);
        emojiEl.prepend(sec);
        emojiEl.classList.add('is-searching');
      }
      const typed = !!emojiEl.querySelector('.rx-typed');
      rxNone.hidden = !hits || hits.size > 0 || typed;
      if (hits && !hits.size && !typed) rxNone.textContent = `No emoji for “${q}”. Try another word, or type the emoji itself.`;
      emojiEl.scrollTop = 0;
    }
    rxSearch.addEventListener('input', filterEmoji);
    rxSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') return;   // closes the picker (the document's Esc handler)
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); emojiEl.querySelector('.rx:not([hidden])')?.click(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); emojiEl.querySelector('.rx:not([hidden])')?.focus(); }
    });
    // The keyboard (for the search) covers the bottom of a phone screen: the sheet rides up above it
    const vv = window.visualViewport;
    const syncKeyboard = () => {
      if (!vv) return;
      viewer.style.setProperty('--kb', Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) + 'px');
      viewer.style.setProperty('--vvh', Math.round(vv.height) + 'px');
    };
    vv?.addEventListener('resize', syncKeyboard); vv?.addEventListener('scroll', syncKeyboard);
    const asSheet = () => phoneSheet.matches;
    // On a computer, a panel sits just above the button that opened it, kept inside the screen. (On a phone the
    // CSS makes it a sheet along the bottom and these are overridden)
    function placePanel(el, trigger, align = 'center') {
      el.style.transform = '';
      if (asSheet()) return;
      const r = trigger.getBoundingClientRect(), w = el.offsetWidth;
      const want = align === 'center' ? r.left + r.width / 2 - w / 2 : r.left - 6;
      el.style.left = clamp(want, 12, Math.max(12, innerWidth - w - 12)) + 'px';
      el.style.top = 'auto';
      el.style.bottom = Math.max(12, innerHeight - r.top + 10) + 'px';
    }
    function panelIn(el) {
      el._out = null;
      el.getAnimations().forEach((a) => a.cancel());
      el.hidden = false;
      viewer.classList.toggle('has-sheet', asSheet());
      syncKeyboard();
      if (still) return;
      if (asSheet()) el.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 420, easing: SHEET_IN });
      else el.animate([{ opacity: 0, transform: 'translateY(8px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.34, 1.3, .64, 1)' });
    }
    function panelOut(el) {
      viewer.classList.remove('has-sheet');
      if (still || el.hidden || !viewer.open) { el.hidden = true; el.style.transform = ''; return; }
      const sheet = asSheet(), from = el.style.transform || 'none';
      el.getAnimations().forEach((a) => a.cancel());
      const run = el.animate(sheet ? [{ transform: from }, { transform: 'translateY(100%)' }] : [{ opacity: 1, transform: from }, { opacity: 0, transform: 'translateY(6px) scale(.97)' }],
        { duration: sheet ? 260 : 150, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' });
      el._out = run;
      run.finished.then(() => { if (el._out !== run) return; el.hidden = true; el.style.transform = ''; run.cancel(); }, () => {});
    }
    function openPicker(el, trigger, hover = false) {
      const p = current();
      if (!p) return;
      if (openPick) closePicker(false);
      openPick = { el, trigger, for: p.id, hover };
      if (rxSearch.value) { rxSearch.value = ''; filterEmoji(); }
      el.querySelectorAll('.rx').forEach((b) => b.setAttribute('aria-pressed', b.dataset.e === p.reaction));
      el.hidden = false;
      placePanel(el, trigger);
      panelIn(el);
      trigger.setAttribute('aria-expanded', 'true');
      // Your reaction in view, if it's further down
      const mine = emojiEl.querySelector('.rx[aria-pressed="true"]');
      emojiEl.scrollTop = 0;
      if (mine && mine.offsetTop > emojiEl.clientHeight - 40) mine.scrollIntoView({ block: 'center' });
      if (!still) emojiEl.querySelectorAll('.rx-sec:first-child .rx').forEach((b, n) => b.animate([{ opacity: 0, transform: 'translateY(6px) scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 60 + n * 22, easing: 'cubic-bezier(.34, 1.56, .64, 1)', fill: 'backwards' }));
      // A computer goes straight to the search; a phone waits to be asked, so the keyboard doesn't jump up
      if (!hover) (finePointer ? rxSearch : el).focus({ preventScroll: true });
    }
    function closePicker(returnFocus) {
      if (!openPick) return;
      const { el, trigger } = openPick;
      openPick = null;
      trigger.setAttribute('aria-expanded', 'false');
      if (el.contains(document.activeElement)) document.activeElement.blur();
      panelOut(el);
      if (returnFocus && trigger.isConnected) trigger.focus({ preventScroll: true });
    }
    reactButton.addEventListener('click', () => {
      if (openPick?.trigger === reactButton && !openPick.hover) closePicker(true);
      else openPicker(picker, reactButton);
    });
    let leaveTimer;
    reactButton.addEventListener('pointerenter', (e) => {
      clearTimeout(leaveTimer);
      if (e.pointerType === 'mouse' && openPick?.trigger !== reactButton) openPicker(picker, reactButton, true);
    });
    reactButton.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); openPicker(picker, reactButton); } });
    // Clicking into the search (or anywhere in it) keeps a hover-opened picker open
    picker.addEventListener('pointerdown', () => { if (openPick?.el === picker) openPick.hover = false; });
    picker.addEventListener('pointerenter', () => clearTimeout(leaveTimer));
    for (const el of [reactButton, picker]) el.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(leaveTimer);
      leaveTimer = setTimeout(() => { if (openPick?.hover) closePicker(false); }, 260);
    });
    // Phones: pull a sheet down by its handle to close it
    for (const sheet of [picker, document.getElementById('pbWho'), document.getElementById('vwComments')]) {
      const grab = sheet.querySelector('.rx-grab');
      let d = null;
      grab.addEventListener('pointerdown', (e) => { d = { y: e.clientY, t: performance.now(), dy: 0, v: 0 }; grab.setPointerCapture(e.pointerId); sheet.getAnimations().forEach((a) => a.cancel()); });
      grab.addEventListener('pointermove', (e) => {
        if (!d) return;
        const now = performance.now(), dy = Math.max(0, e.clientY - d.y);
        d.v = (dy - d.dy) / Math.max(1, now - d.t); d.dy = dy; d.t = now;
        sheet.style.transform = `translateY(${dy}px)`;
      });
      const end = () => {
        if (!d) return;
        const { dy, v } = d; d = null;
        if (dy > 80 || (v > .5 && dy > 16)) { closePicker(false); return; }
        const from = sheet.style.transform; sheet.style.transform = '';
        if (from && !still) sheet.animate([{ transform: from }, { transform: 'none' }], { duration: 320, easing: SOFT_EASE });
      };
      grab.addEventListener('pointerup', end); grab.addEventListener('pointercancel', end);
    }
    // Who reacted: tap a chip to see everyone behind it (and the other emoji, one tab each)
    const pbWho = document.getElementById('pbWho'), whoTabs = document.getElementById('pbWhoTabs'), whoList = document.getElementById('pbWhoList');
    const AV = ['#CBE1D7', '#C6DEDA', '#EBDCCB', '#CBE1D7', '#BBD3C9'];
    const avColor = (name) => AV[[...String(name)].reduce((t, ch) => t + ch.charCodeAt(0), 0) % AV.length];
    const who = { tab: 'all', people: null, req: 0 };
    function paintWho() {
      const p = current();
      if (!p) return;
      const counts = Object.entries(p.reactions || {}).filter(([e, n]) => n > 0 && isEmoji(e)).sort((x, y) => y[1] - x[1]);
      if (!counts.length) { closePicker(true); return; }
      if (who.tab !== 'all' && !counts.some(([e]) => e === who.tab)) who.tab = 'all';
      const tab = (key, label, n) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'rx-who-tab'; b.dataset.tab = key;
        b.setAttribute('aria-pressed', who.tab === key);
        b.setAttribute('aria-label', `${key === 'all' ? 'Everyone' : nameOf(key)}, ${plural(n, 'reaction', 'reactions')}`);
        b.innerHTML = `<span class="e" aria-hidden="true"></span><span aria-hidden="true"></span>`;
        b.firstChild.textContent = label; b.lastChild.textContent = num(n);
        if (key === 'all') b.firstChild.className = '';
        return b;
      };
      whoTabs.replaceChildren(tab('all', 'All', reactTotal(p)), ...counts.map(([e, n]) => tab(e, e, n)));
      if (!who.people) { whoList.innerHTML = '<li><span class="note">Loading…</span></li>'; return; }
      const rows = who.people.filter((r) => who.tab === 'all' || r.emoji === who.tab)
        .sort((x, y) => (y.mine ? 1 : 0) - (x.mine ? 1 : 0));
      if (!rows.length) { whoList.innerHTML = '<li><span class="note">No one yet.</span></li>'; return; }
      whoList.replaceChildren(...rows.map((r) => personRow(r, true)));
    }
    function personRow(r, allowRemove = false) {
        const li = document.createElement('li');
        if (r.mine) li.className = 'is-mine';
        li.innerHTML = '<span class="rx-av" aria-hidden="true"></span><span class="rx-who-text"><span class="rx-name"></span><time class="rx-when"></time></span><span></span><span class="rx-e"></span>';
        const av = li.querySelector('.rx-av'), name = r.mine ? 'You' : r.by;
        av.textContent = (String(name).trim()[0] || '·').toUpperCase(); av.style.setProperty('--c', avColor(name));
        const pic = r.avatarUrl || (r.mine && Momento.account?.get()?.avatarUrl);
        if (pic) { const img = document.createElement('img'); img.src = pic; img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove(); av.append(img); }
        li.querySelector('.rx-name').textContent = name;
        const when = li.querySelector('.rx-when'), said = reactedWhen(r.at);
        if (said) { when.textContent = said; when.dateTime = r.at; when.title = new Date(r.at).toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' }); } else when.remove();
        const e = li.querySelector('.rx-e'); e.textContent = r.emoji || '♥'; e.setAttribute('aria-label', r.emoji ? nameOf(r.emoji) : 'Like'); e.setAttribute('role', 'img');
        if (allowRemove && r.mine) {
          const undo = document.createElement('button');
          undo.type = 'button'; undo.className = 'rx-undo'; undo.textContent = 'Remove';
          undo.setAttribute('aria-label', 'Remove your reaction');
          undo.addEventListener('click', () => toggleReaction(r.emoji, false));
          li.children[2].replaceWith(undo);
        }
        return li;
    }
    // Who reacted, kept per photo: shown at once when it's opened again, and fetched in the background as soon
    // as you land on a photo with reactions, so the list is usually ready before you tap
    const whoCache = new Map(), whoLoading = new Map();
    function fetchWho(id) {
      if (whoLoading.has(id)) return whoLoading.get(id);
      const job = momentoApi('/api/photos/' + encodeURIComponent(id) + '/reactions')
        .then((r) => { const people = r.people || []; whoCache.set(id, people); return people; })
        .finally(() => whoLoading.delete(id));
      whoLoading.set(id, job);
      return job;
    }
    function prefetchWho(p) { if (p?.id && reactTotal(p) > 0 && !whoCache.has(p.id)) fetchWho(p.id).catch(() => {}); }
    async function loadWho() {
      const p = current();
      if (!p) return;
      const req = ++who.req;
      const cached = whoCache.get(p.id);
      who.people = cached || null; paintWho();
      try {
        const people = await fetchWho(p.id);
        if (req !== who.req || openPick?.el !== pbWho) return;
        if (cached && JSON.stringify(cached) === JSON.stringify(people)) return;   // nothing changed: no repaint
        who.people = people;
      } catch (err) {
        if (req !== who.req || cached) return;
        whoList.replaceChildren(); const li = document.createElement('li'); li.innerHTML = '<span class="note"></span>';
        li.firstChild.textContent = 'Couldn’t load who reacted. ' + err.message; whoList.append(li); return;
      }
      paintWho();
    }
    function openWho(chip) {
      const p = current();
      if (!p) return;
      if (openPick) closePicker(false);
      who.tab = chip.dataset.e;
      openPick = { el: pbWho, trigger: chip, for: p.id };
      chip.setAttribute('aria-expanded', 'true');
      pbWho.hidden = false;
      loadWho();
      placePanel(pbWho, chip, 'start');
      panelIn(pbWho);
      (whoTabs.querySelector('[aria-pressed="true"]') || whoTabs.firstChild)?.focus({ preventScroll: true });
    }
    // ---- Comments on a photo (up to 50 characters each; the server's /api/photos/:id/comments) ----
    // The Comments button opens a panel: everyone's comments, oldest first, and a box to add yours with a live
    // counter (0/50). Yours (or any, as the host) can be deleted. Posting shows the comment at once and takes it
    // back if the server says no.
    const talkBtn = document.getElementById('vwTalk'), cmPanel = document.getElementById('vwComments'), cmList = document.getElementById('cmList');
    const cmForm = document.getElementById('cmForm'), cmText = document.getElementById('cmText'), cmLeft = document.getElementById('cmLeft');
    const cmSend = document.getElementById('cmSend'), cmErr = document.getElementById('cmErr'), cmEmpty = document.getElementById('cmEmpty');
    const cmOff = document.getElementById('cmOff'), cmCount = document.getElementById('cmCount');
    const CM_MAX = 50;
    const cmChars = (s) => [...s].length;
    function paintTalk(p) {
      const n = +p.commentCount || 0;
      document.getElementById('vwTalkLabel').textContent = n ? String(n) : 'Comment';
      document.getElementById('vwTalk').setAttribute('aria-label', n ? `${plural(n, 'comment', 'comments')}. Read or add one` : 'Add a comment');
    }
    function cmAgo(at) {
      const s = Math.max(0, (Date.now() - new Date(at)) / 1000);
      return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min` : s < 86400 ? `${Math.floor(s / 3600)} h` : new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    }
    function cmRow(c) {
      const li = document.createElement('li');
      li.className = 'cm-item' + (c.mine ? ' is-mine' : '') + (c.pending ? ' is-pending' : '');
      li.dataset.id = c.id;
      const av = document.createElement('span'); av.className = 'rx-av'; av.setAttribute('aria-hidden', 'true');
      av.textContent = (String(c.by).trim()[0] || '·').toUpperCase(); av.style.setProperty('--c', avColor(c.by));
      const body = document.createElement('div'); body.className = 'cm-body';
      const top = document.createElement('div'); top.className = 'cm-meta';
      const who = document.createElement('b'); who.textContent = c.by;
      const when = document.createElement('span'); when.textContent = c.pending ? 'Posting…' : cmAgo(c.at);
      top.append(who, when);
      const text = document.createElement('p'); text.className = 'cm-text'; text.textContent = c.text;
      body.append(top, text);
      li.append(av, body);
      if (c.canDelete && !c.pending) {
        const del = document.createElement('button'); del.type = 'button'; del.className = 'cm-del'; del.dataset.id = c.id;
        del.setAttribute('aria-label', c.mine ? 'Delete your comment' : `Delete ${c.by}’s comment`); del.textContent = 'Delete';
        li.append(del);
      }
      return li;
    }
    let cm = { for: null, items: [], allow: true };
    function paintComments() {
      cmList.replaceChildren(...cm.items.map(cmRow));
      cmEmpty.hidden = !!cm.items.length;
      cmCount.textContent = cm.items.length ? String(cm.items.length) : '';
      cmForm.hidden = !cm.allow; cmOff.hidden = cm.allow;
      cmList.scrollTop = cmList.scrollHeight;
    }
    function cmCounter() {
      const n = cmChars(cmText.value), over = n > CM_MAX;
      cmLeft.textContent = `${n}/${CM_MAX}`;
      cmLeft.classList.toggle('is-near', n >= CM_MAX - 20);
      cmLeft.classList.toggle('is-over', over);
      cmSend.disabled = !cmText.value.trim() || over;
      // The box grows with the text, up to a few lines
      cmText.style.height = 'auto'; cmText.style.height = Math.min(cmText.scrollHeight, 120) + 'px';
    }
    async function loadComments(p) {
      cm = { for: p.id, items: [], allow: true };
      cmList.replaceChildren(Object.assign(document.createElement('li'), { className: 'cm-note', textContent: 'Loading comments…' }));
      cmEmpty.hidden = true;
      try {
        const r = await momentoApi('/api/photos/' + encodeURIComponent(p.id) + '/comments');
        if (cm.for !== p.id) return;
        cm.items = r.comments || []; cm.allow = r.allowComments !== false;
        p.commentCount = cm.items.length; paintTalk(p);
      } catch (err) {
        if (cm.for !== p.id) return;
        cmList.replaceChildren(Object.assign(document.createElement('li'), { className: 'cm-note', textContent: 'Couldn’t load the comments. ' + err.message }));
        return;
      }
      paintComments();
    }
    function openComments() {
      const p = current();
      if (!p) return;
      if (openPick) closePicker(false);
      openPick = { el: cmPanel, trigger: talkBtn, for: p.id };
      talkBtn.setAttribute('aria-expanded', 'true');
      cmErr.hidden = true;
      cmPanel.hidden = false;
      loadComments(p);
      placePanel(cmPanel, talkBtn, 'start');
      panelIn(cmPanel);
      // A computer goes straight to the box; a phone waits to be asked, so the keyboard doesn't jump up
      (finePointer ? cmText : cmPanel).focus({ preventScroll: true });
    }
    talkBtn.addEventListener('click', () => { if (openPick?.el === cmPanel) closePicker(true); else openComments(); });
    cmText.addEventListener('input', () => { cmErr.hidden = true; cmCounter(); });
    // Enter posts; Shift+Enter is a new line
    cmText.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); cmForm.requestSubmit(); } });
    cmForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const p = current(), text = cmText.value.replace(/[ \t]+/g, ' ').trim();
      if (!p || !text || cmChars(text) > CM_MAX) return;
      const temp = { id: 'pending-' + Date.now(), text, by: 'You', mine: true, pending: true, at: new Date().toISOString() };
      cm.items.push(temp); paintComments();
      cmText.value = ''; cmCounter();
      try {
        const r = await momentoApi('/api/photos/' + encodeURIComponent(p.id) + '/comments', momentoJson('POST', { text }));
        cm.items = cm.items.map((c) => (c === temp ? r.comment : c));
        p.commentCount = r.commentCount ?? cm.items.length;
      } catch (err) {
        cm.items = cm.items.filter((c) => c !== temp);
        cmText.value = text; cmCounter();
        cmErr.textContent = err.message; cmErr.hidden = false;
        if (err.code === 'COMMENTS_OFF') cm.allow = false;
      }
      if (cm.for === p.id) { paintComments(); paintTalk(p); }
    });
    cmList.addEventListener('click', async (e) => {
      const b = e.target.closest('.cm-del');
      const p = current();
      if (!b || !p) return;
      const gone = cm.items.find((c) => c.id === b.dataset.id);
      cm.items = cm.items.filter((c) => c !== gone); paintComments();
      try {
        const r = await momentoApi('/api/photos/' + encodeURIComponent(p.id) + '/comments/' + encodeURIComponent(gone.id), momentoJson('DELETE', {}));
        p.commentCount = r.commentCount ?? cm.items.length;
      } catch (err) {
        if (gone) cm.items = [...cm.items, gone].sort((x, y) => new Date(x.at) - new Date(y.at));
        cmErr.textContent = err.message; cmErr.hidden = false;
      }
      if (cm.for === p.id) { paintComments(); paintTalk(p); }
    });
    pbTally.addEventListener('click', (e) => {
      const chip = e.target.closest('.pb-chip');
      if (!chip) return;
      if (openPick?.el === pbWho && who.tab === chip.dataset.e) closePicker(true); else openWho(chip);
    });
    whoTabs.addEventListener('click', (e) => { const b = e.target.closest('.rx-who-tab'); if (!b) return; who.tab = b.dataset.tab; paintWho(); whoTabs.querySelector(`[data-tab="${CSS.escape(who.tab)}"]`)?.focus(); });
    // A tap anywhere else closes it (and that tap doesn't also open or close the photo)
    document.addEventListener('pointerdown', (e) => {
      if (!openPick || openPick.el.contains(e.target) || openPick.trigger.contains(e.target) || (openPick.el === pbWho && e.target.closest?.('.pb-chip'))) return;
      closePicker(false); dismissedAt = performance.now();
    }, true);
    // Esc closes the row first, before the album or the viewer
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && openPick) { e.preventDefault(); e.stopPropagation(); closePicker(true); }
    }, true);
    viewer.addEventListener('close', () => { closePicker(false); [picker, pbWho].forEach((el) => { el.hidden = true; el.style.transform = ''; }); viewer.classList.remove('has-sheet'); });
    async function toggleReaction(emoji, fromPicker) {
      const p = current();
      if (!p || reactBusy || !isEmoji(emoji)) return;
      reactBusy = true;
      whoCache.delete(p.id);   // your own reaction changes who's on the list
      const before = { reactions: { ...(p.reactions || {}) }, reaction: p.reaction || null };
      const want = before.reaction === emoji ? null : emoji, next = { ...before.reactions };
      if (before.reaction) { next[before.reaction] = Math.max(0, (next[before.reaction] || 1) - 1); if (!next[before.reaction]) delete next[before.reaction]; }
      if (want) next[want] = (next[want] || 0) + 1;
      p.reactions = next; p.reaction = want;
      M.coverDirty = true;   // a reaction counts towards the cover too
      renderSocial();
      if (want && !still) {
        document.getElementById('vwFace').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45) rotate(-8deg)' }, { transform: 'scale(1)' }], { duration: 460, easing: 'cubic-bezier(.34, 1.56, .64, 1)' });
      }
      try {
        const r = await momentoApi('/api/photos/' + encodeURIComponent(p.id) + '/reaction', momentoJson('POST', { emoji: want }));
        p.reactions = r.reactions || {}; p.reaction = r.reaction || null;
      } catch (err) { Object.assign(p, before); Momento.toast('That didn’t go through', err.message); }
      finally { reactBusy = false; if (current() === p) renderSocial(); }
      if (openPick?.el === pbWho && current() === p) loadWho();
    }
    // A new album opens with the emoji row closed; when one closes, covers catch up with any new likes
    albumModal.addEventListener('close', () => {
      closePicker(false);
      if (M.coverDirty) { M.coverDirty = false; loadAlbums().catch(() => {}); }
      // A photo may have been bookmarked or un-bookmarked inside the album: Bookmarked catches up
      if (filter === 'liked') loadLiked();
    });

    // ---- Recently deleted ----
    // Photos you delete wait here for 30 days, and can be brought back. The second tab lists the photos you hid
    // from your own view. Opened from the button next to search (everything), or from an album's ⋯ menu (just that album)
    const binModal = document.getElementById('binModal'), binCard = binModal.querySelector('.bin-card');
    const binBody = document.getElementById('binBody'), binBar = document.getElementById('binBar'), binSelBar = document.getElementById('binSelBar');
    const binHead = document.getElementById('binHead'), binSelHead = document.getElementById('binSelHead');
    const binEmpty = document.getElementById('binEmpty'), binPeek = document.getElementById('binPeek');
    const binTabs = [...binModal.querySelectorAll('.bin-seg button')];
    const BIN = { tab: 'deleted', album: null, photos: [], busy: false, opener: null };
    const binCounts = { trash: 0, hidden: 0 };
    const binBtn = document.getElementById('binOpen'), binBadge = document.getElementById('binBadge');
    // The numbers on the toolbar button come with the album list
    function updateBinBadge() {
      const n = binCounts.trash;
      binBadge.textContent = num(n);
      binBadge.hidden = !n;
      binBtn.setAttribute('aria-label', n ? `Recently deleted, ${plural(n, 'photo', 'photos')}` : 'Recently deleted');
    }
    const binSel = makeSelect(binBody, () => syncBin());
    binSel.open = (t) => peekBin(t.dataset.id);
    const binDays = (p) => Math.max(1, Math.ceil((new Date(p.purgeAt) - Date.now()) / 864e5));
    function binSvg(d) { return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`; }
    const BIN_ICON = {
      back: binSvg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>'),
      bin: binSvg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
      eye: binSvg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'),
    };
    async function loadBin() {
      const q = BIN.album ? '?album=' + encodeURIComponent(BIN.album) : '';
      const [gone, hid] = await Promise.all([momentoApi('/api/trash' + q), momentoApi('/api/hidden' + q)]);
      BIN.deleted = gone.photos || []; BIN.hiddenList = hid.photos || [];
      // Albums the host deleted (QA MOM-052): listed above the photos, each with Restore and Delete for good
      BIN.albums = BIN.album ? [] : gone.albums || [];
      BIN.photos = BIN.tab === 'deleted' ? BIN.deleted : BIN.hiddenList;
    }
    function paintBin() {
      const deleted = BIN.tab === 'deleted', list = BIN.photos;
      binTabs[0].hidden = !canRecover();
      binTabs.forEach((t) => t.setAttribute('aria-selected', t.dataset.tab === BIN.tab));
      binTabs[0].querySelector('small').textContent = num(BIN.deleted?.length || 0) === '0' ? '' : num(BIN.deleted.length);
      binTabs[1].querySelector('small').textContent = num(BIN.hiddenList?.length || 0) === '0' ? '' : num(BIN.hiddenList.length);
      // read out as "Deleted, 1 item", not "Deleted1" (QA MOM-053)
      [[binTabs[0], 'Deleted', (BIN.deleted?.length || 0) + (BIN.albums?.length || 0)], [binTabs[1], 'Hidden by you', BIN.hiddenList?.length || 0]]
        .forEach(([tab, name, n]) => { if (n) tab.setAttribute('aria-label', `${name}, ${plural(n, 'item', 'items')}`); else tab.removeAttribute('aria-label'); });
      const where = BIN.album ? byId(BIN.album)?.name : '';
      // (the title is the button it was opened from: Recently deleted, even with nothing in it, QA MOM-049)
      document.getElementById('binTitle').textContent = where ? where : 'Recently deleted';
      document.getElementById('binSub').textContent = deleted
        ? (BIN.album ? byId(BIN.album)?.role === 'host' : ALBUMS.some((a) => a.role === 'host'))
          ? 'Photos deleted from your albums stay here for 30 days, then they’re deleted for good. A name shows who deleted it.'
          : 'Photos you delete stay here for 30 days, then they’re deleted for good.'
        : 'Only you stop seeing these. Everyone else in the album still does.';
      // The photos, a heading per album
      const groups = new Map();
      for (const p of list) (groups.get(p.albumId) || groups.set(p.albumId, { name: p.albumName, items: [] }).get(p.albumId)).items.push(p);
      const heads = !BIN.album && groups.size > 0;
      const albums = deleted ? BIN.albums || [] : [];
      const albumRows = albums.length ? `<h3 class="bin-album">Albums</h3><ul class="bin-albums">${albums.map((a) => {
        const days = Math.max(1, Math.ceil((new Date(a.purgeAt) - Date.now()) / 864e5));
        return `<li class="bin-alb"><div class="bin-alb-text"><b>${esc(a.name)}</b><small><span>${plural(a.photos, 'photo', 'photos')}</span> · <span>${plural(a.guests, 'guest', 'guests')}</span> · <span>${plural(days, 'day left', 'days left')}</span></small></div>
          <span class="bin-alb-acts"><button class="ab-act is-primary" type="button" data-album-act="restore" data-album="${esc(a.id)}">Restore</button><button class="ab-act is-danger" type="button" data-album-act="purge" data-album="${esc(a.id)}">Delete for good</button></span></li>`;
      }).join('')}</ul>${list.length && heads ? '' : list.length ? '<h3 class="bin-album">Photos</h3>' : ''}` : '';
      binBody.innerHTML = albumRows + [...groups.values()].map((g) => `${heads ? `<h3 class="bin-album">${esc(g.name)}</h3>` : ''}
        <div class="ab-grid">${g.items.map((p) => `<button class="ab-tile" type="button" data-id="${esc(p.id)}" aria-label="Photo from ${esc(g.name)}${deleted && p.deletedBy ? `, deleted by ${p.deletedBy === 'You' ? 'you' : esc(p.deletedBy)}` : ''}${deleted ? `, deleted ${binDays(p) === 1 ? 'today' : 'with ' + plural(binDays(p), 'day', 'days') + ' left'}` : ''}"><img ${smallImg(p)} alt="" loading="lazy" decoding="async">${deleted ? `<span class="bin-days${binDays(p) <= 3 ? ' is-soon' : ''}">${plural(binDays(p), 'day', 'days')}</span>${p.deletedBy && p.deletedBy !== 'You' ? `<span class="bin-by">${esc(p.deletedBy)}</span>` : ''}` : ''}<span class="ab-check" aria-hidden="true"></span></button>`).join('')}</div>`).join('');
      binEmpty.hidden = list.length > 0 || albums.length > 0;
      binEmpty.querySelector('b').textContent = deleted ? 'Nothing here' : 'Nothing hidden';
      binEmpty.querySelector('span').textContent = deleted ? 'Photos you delete stay here for 30 days.' : 'Photos you hide from an album show up here.';
      document.getElementById('binSelect').hidden = !list.length;
      // The bottom bar, for this tab
      const word = BIN.album ? '' : ' all';
      binBar.hidden = binSel.on || !list.length;
      binBar.innerHTML = deleted
        ? `<button class="ab-act is-primary" type="button" data-act="recover-all">Recover${word}</button><button class="ab-act is-danger" type="button" data-act="purge-all">Delete${word}</button>`
        : `<button class="ab-act is-primary" type="button" data-act="show-all">Show${word} again</button>`;
      binSel.paint();
    }
    function syncBin() {
      const on = binSel.on, wasOn = !binSelHead.hidden, n = binSel.ids.size, deleted = BIN.tab === 'deleted';
      binHead.hidden = on; binSelHead.hidden = !on; binSelBar.hidden = !on; binBar.hidden = on || !BIN.photos.length;
      document.getElementById('binCount').textContent = n ? `${plural(n, 'photo', 'photos')} selected` : 'Select photos';
      document.getElementById('binAll').textContent = n && n === BIN.photos.length ? 'Deselect all' : 'Select all';
      binSelBar.innerHTML = deleted
        ? `<button class="ab-tool" type="button" data-act="recover"${n ? '' : ' disabled'}>${BIN_ICON.back}<span>Recover</span></button><button class="ab-tool is-danger" type="button" data-act="purge"${n ? '' : ' disabled'}>${BIN_ICON.bin}<span>Delete forever</span></button>`
        : `<button class="ab-tool" type="button" data-act="show"${n ? '' : ' disabled'}>${BIN_ICON.eye}<span>Show again</span></button>`;
      if (on && !wasOn && binModal.open) document.getElementById('binCancel').focus({ preventScroll: true });
    }
    // Only the host of an album can delete (and so recover) its photos
    // Anyone in an album can recover (the host: every deleted photo; a guest: the ones they deleted themselves)
    // (opened from the Recently deleted button, the Deleted tab is always there: an album in the bin has left ALBUMS)
    const canRecover = () => (BIN.album ? !!byId(BIN.album) : true);
    async function openBin({ album = null, tab = 'deleted' } = {}) {
      BIN.album = album; BIN.opener = document.activeElement;
      BIN.tab = canRecover() ? tab : 'hidden';
      binPeek.hidden = true; binSel.stop();
      try { await loadBin(); } catch (err) { Momento.toast('Couldn’t open Recently deleted', err.message); return; }
      paintBin();
      if (!binModal.open) { showModal(binModal); cardIn(binCard); }
      binModal.querySelector('.album-scroll').scrollTop = 0;
    }
    async function closeBin() { if (binModal.open) await softClose(binModal, binCard); }
    pullToClose(binCard, document.getElementById('binScroll'), closeBin, () => binSel.on || !binPeek.hidden);
    binModal.addEventListener('close', () => {
      binCard.getAnimations().forEach((a) => a.cancel());
      binSel.stop(); binPeek.hidden = true;
      if (useCursor && !albumModal.open) root.classList.add('has-cursor');
      binBtn.isConnected && BIN.opener === binBtn && binBtn.focus({ preventScroll: true });
    });
    binModal.addEventListener('cancel', (e) => { e.preventDefault(); if (!binPeek.hidden) binPeek.hidden = true; else if (binSel.on) { binSel.stop(); if (!binModal.contains(document.activeElement) || !document.activeElement.getClientRects().length) binModal.querySelector('button:not([hidden])')?.focus({ preventScroll: true }); } else closeBin(); });
    binModal.addEventListener('pointerdown', (e) => { binModal._downOutside = e.target === binModal; });
    binModal.addEventListener('click', (e) => { if (e.target === binModal && binModal._downOutside) closeBin(); });
    binModal.querySelector('[data-close]').addEventListener('click', closeBin);
    binBtn.addEventListener('click', () => openBin());
    document.getElementById('binSelect').addEventListener('click', () => binSel.start());
    document.getElementById('binCancel').addEventListener('click', () => { binSel.stop(); document.getElementById('binSelect').focus({ preventScroll: true }); });
    document.getElementById('binAll').addEventListener('click', () => binSel.all());
    binTabs.forEach((t) => t.addEventListener('click', () => { if (BIN.tab === t.dataset.tab) return; BIN.tab = t.dataset.tab; BIN.photos = BIN.tab === 'deleted' ? BIN.deleted : BIN.hiddenList; binSel.stop(); paintBin(); }));
    // A tap on a photo (outside Select): look at it bigger, with its own buttons
    function peekBin(id) {
      const p = BIN.photos.find((x) => x.id === id);
      if (!p) return;
      document.getElementById('binPeekImg').src = p.url || p.thumbnailUrl;
      document.getElementById('binPeekBar').innerHTML = BIN.tab === 'deleted'
        ? `<button class="ab-act" type="button" data-act="back">Back</button><button class="ab-act is-primary" type="button" data-act="recover-one" data-id="${esc(id)}">Recover</button><button class="ab-act is-solid" type="button" data-act="purge-one" data-id="${esc(id)}">Delete forever</button>`
        : `<button class="ab-act" type="button" data-act="back">Back</button><button class="ab-act is-primary" type="button" data-act="show-one" data-id="${esc(id)}">Show again</button>`;
      binPeek.hidden = false;
      binPeek.querySelector('button')?.focus({ preventScroll: true });
    }
    // What Recover, Delete forever and Show again do (for some photos, or for all of them)
    async function binAct(act, ids) {
      if (BIN.busy) return;
      const everything = act.endsWith('-all'), n = everything ? BIN.photos.length : ids.length;
      if (!n) return;
      const scope = BIN.album ? { album: BIN.album } : {};
      if (act === 'purge' || act === 'purge-all' || act === 'purge-one') {
        const title = everything ? `Delete ${n === 1 ? 'this photo' : `all ${n} photos`} for good?` : n === 1 ? 'Delete this photo for good?' : `Delete ${n} photos for good?`;
        if (!await Momento.confirm({ from: binModal.querySelector(`[data-act="${act}"]`), title, body: 'You won’t be able to get them back.', ok: everything ? 'Delete all' : 'Delete forever' })) return;
      }
      BIN.busy = true;
      try {
        if (act.startsWith('recover')) await momentoApi('/api/trash/restore', momentoJson('POST', everything ? { all: true, ...scope } : { photoIds: ids }));
        else if (act.startsWith('purge')) await momentoApi('/api/trash/purge', momentoJson('POST', everything ? { all: true, ...scope } : { photoIds: ids }));
        else {
          // Show again: one request per album
          const by = new Map();
          for (const p of BIN.photos) if (everything || ids.includes(p.id)) (by.get(p.albumId) || by.set(p.albumId, []).get(p.albumId)).push(p.id);
          for (const [albumId, photoIds] of by) {
            await momentoApi('/api/albums/' + albumId + '/hidden', momentoJson('POST', { photoIds, hidden: false }));
            try { localStorage.removeItem('momento-kept-' + albumId); } catch (err) {}
          }
        }
      } catch (err) { BIN.busy = false; Momento.toast('That didn’t go through', err.message); return; }
      BIN.busy = false;
      binPeek.hidden = true; binSel.stop();
      const what = plural(n, 'photo', 'photos');
      try { await loadBin(); await loadAlbums(); if (M.a && albumModal.open) { await fetchAlbum(M.a); photosChanged(M.a, M.i); } } catch (err) { Momento.toast('Couldn’t refresh', err.message); }
      paintBin();
      if (act.startsWith('recover')) Momento.toast(n === 1 ? 'Photo recovered' : `${n} photos recovered`, 'Back in their albums.');
      else if (act.startsWith('purge')) Momento.toast(n === 1 ? 'Photo deleted for good' : `${n} photos deleted for good`, '', { danger: true });
      else Momento.toast(n === 1 ? 'Photo shown again' : `${n} photos shown again`, 'Back in the album for you.');
      return what;
    }
    // An album in the bin: Restore brings it back whole; Delete for good removes it and every photo in it now
    binModal.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-album-act]');
      if (!b || b.disabled || BIN.busy) return;
      e.stopPropagation();
      const a = (BIN.albums || []).find((x) => x.id === b.dataset.album);
      if (!a) return;
      const restoring = b.dataset.albumAct === 'restore';
      if (!restoring && !await Momento.confirm({ from: b, title: `Delete “${a.name}” for good?`, body: 'Its photos, people and everything in it go now. You won’t be able to get them back.', ok: 'Delete for good' })) return;
      BIN.busy = true; b.disabled = true;
      try { await momentoApi(`/api/trash/albums/${restoring ? 'restore' : 'purge'}`, momentoJson('POST', { albumId: a.id })); }
      catch (err) { BIN.busy = false; b.disabled = false; Momento.toast('That didn’t go through', err.message); return; }
      BIN.busy = false;
      try { await loadBin(); await loadAlbums(); } catch (err) {}
      paintBin();
      if (restoring) Momento.toast('Album restored', a.name); else Momento.toast('Album deleted for good', a.name, { danger: true });
    }, true);
    binModal.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      const act = b.dataset.act;
      if (act === 'back') { binPeek.hidden = true; return; }
      if (act.endsWith('-one')) return binAct(act, [b.dataset.id]);
      binAct(act, [...binSel.ids]);
    });

    // ---- Join an album using the server-issued guest code ----

    document.getElementById('albumQr').addEventListener('click', (e) => { if (M.a?.code) Momento.qr?.show(M.a, e.currentTarget); });
    // ---- Albums come and go: created or joined here, deleted or left, or brought back with Undo ----
    function refreshCard(a) {
      if (!cards.has(a.id)) return null;   // the live album has no card in the archive
      const old = cards.get(a.id), el = makeCard(a, ARCHIVE.indexOf(a));
      el.classList.add('is-in');
      if (old) old.replaceWith(el);
      cards.set(a.id, el);
      return el;
    }
    function focusCard(id) {
      const el = cards.get(id);
      if (!el || !el.isConnected) return;
      el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
      if (!still) el.animate([{ transform: 'scale(.94)', opacity: .4 }, { transform: 'scale(1.02)', opacity: 1, offset: .6 }, { transform: 'none' }], { duration: 900, delay: 300, easing: 'cubic-bezier(.34, 1.4, .64, 1)' });
    }
    document.addEventListener('momento:albums', async (e) => {
      if (e.detail.type === 'remove' && M.a?.id === e.detail.id && albumModal.open) await closeAlbum();
      try { await loadAlbums(); } catch (err) { Momento.toast('Could not refresh albums', err.message); }
      // Settings changed the open album's name, date or place: repaint its window
      if (e.detail.type === 'update' && albumModal.open && M.a && M.a.id === e.detail.album?.id) {
        const fresh = byId(M.a.id);
        if (fresh) { M.a = fresh; document.getElementById('albumTitle').textContent = fresh.name; fillAlbum(fresh); }
      }
    });
    document.addEventListener('momento:open-album', async (e) => {
      if (!byId(e.detail)) {
        try { await loadAlbums(); } catch (err) { Momento.toast('Could not open album', err.message); return; }
      }
      const a = byId(e.detail);
      if (!a || a.gone) return;
      if (filter !== 'all' || query) { search.value = query = ''; filter = 'all'; tabs.forEach((x) => x.setAttribute('aria-selected', x.dataset.filter === 'all')); placePill(); render(false); }
      focusCard(a.id);
      setTimeout(() => openAlbum(a.id, 0, cards.get(a.id)?.img || null), still ? 0 : 750);
    });
    // Arriving from "View album" on another page: albums.html#album=<id>
    // From a notification about new photos it also names them: #album=<id>&photos=<id,id,…>&by=<who added them>,
    // and the album opens showing just those (see applyFocus)
    const albumFromHash = () => {
      if (!/^#album=/.test(location.hash)) return;
      const q = new URLSearchParams(location.hash.slice(1)), id = q.get('album');
      history.replaceState(null, '', location.pathname + location.search);
      if (!id) return;
      const photos = (q.get('photos') || '').split(',').filter(Boolean);
      pendingFocus = photos.length ? { album: id, photos, by: q.get('by') || '' } : null;
      // From a "You won" notification: #album=<id>&game=<game id> also opens that game (games.js picks it up)
      if (q.get('game')) window.momentoPendingGame = { album: id, game: q.get('game') };
      document.dispatchEvent(new CustomEvent('momento:open-album', { detail: id }));
    };
    addEventListener('hashchange', albumFromHash);

    fx.lightExisting(); // (the glass already on the page; the rest lights up as the pointer reaches it)

    fx.rollExisting();

    placePill();
    render(false);
    document.querySelectorAll('.pulse .head').forEach((h) => reveal.observe(h));
    const header = document.getElementById('header');
    let veiled = null; const veil = () => { const on = scrollY > 40; if (on !== veiled) { veiled = on; header.classList.toggle('is-veiled', on); } };
    addEventListener('scroll', veil, { passive: true });
    veil();

    // ---- Opening: headline rises, then the totals count up ----
    // (after the page intro, when there is one: it lifts the veil by announcing momento:intro-reveal)
    const open = () => {
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-ready')));
      setTimeout(() => {
        const els = document.querySelectorAll('[data-count]');
        const t0 = performance.now(), dur = still ? 0 : 900;
        const tick = (now) => {
          const p = dur ? Math.min((now - t0) / dur, 1) : 1;
          els.forEach((el) => { el.textContent = num(Math.round(+el.dataset.count * easeOut(p))); });
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }, still ? 0 : 150);
    };
    if (root.classList.contains('intro-on')) document.addEventListener('momento:intro-reveal', open, { once: true });
    else open();

    // ---- Scroll effects: the section rules draw themselves ----
    function updateScroll() {
      for (const head of document.querySelectorAll('.pulse .head')) {
        const r = head.getBoundingClientRect();
        head.querySelector('.rule').style.transform = `scaleX(${easeOut(clamp((vh * .95 - r.top) / (vh * .55), 0, 1)).toFixed(4)})`;
      }
    }

    let checkTimer;
    // Several checks fold into one line ("3 of your photos: 1 waiting for our team, 2 declined") that opens into the
    // list, so they never crowd out the photos. Open or closed is remembered per album until the page reloads.
    const checksOpen = new Set();
    const checksBox = document.getElementById('albumChecks'), checksSum = document.getElementById('albumChecksSum');
    const checkList = document.getElementById('albumCheckList');
    function paintChecksOpen() {
      const n = checkList.children.length, open = n === 1 || (!!M.a && checksOpen.has(M.a.id));
      checksBox.classList.toggle('is-single', n === 1);
      checksBox.classList.toggle('is-open', open);
      checkList.hidden = !open;
      checksSum.setAttribute('aria-expanded', String(open));
      albumCard.classList.toggle('has-checks-open', open && n > 1);
    }
    checksSum.addEventListener('click', () => {
      if (!M.a) return;
      if (checksOpen.has(M.a.id)) checksOpen.delete(M.a.id); else checksOpen.add(M.a.id);
      paintChecksOpen();
      if (!still && !checkList.hidden) checkList.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    });
    function checksSummary(checks) {
      const n = (k) => checks.filter(k).length;
      const unsure = (c) => c.state === 'rejected' && !c.reviewed && !c.explicit;
      const parts = [
        [n((c) => c.state === 'checking' || c.state === 'publish'), 'being checked', 'is-checking'],
        [n((c) => c.state === 'review'), 'waiting for our team', 'is-review'],
        [n(unsure), 'kept private', 'is-unsure'],
        [n((c) => c.state === 'rejected' && !unsure(c)), 'declined', 'is-rejected'],
        [n((c) => c.state === 'failed'), 'couldn’t be read', 'is-failed'],
      ].filter(([k]) => k);
      // the dot takes the colour of the most pressing one: declined or unreadable, then waiting, then checking
      const worst = ['is-rejected', 'is-failed', 'is-unsure', 'is-review', 'is-checking'].find((c) => parts.some((p) => p[2] === c)) || '';
      // The ones that didn't go in, by name (the ones waiting are named in the list)
      const out = checks.filter((c) => c.state === 'rejected' || c.state === 'failed').map((c) => c.name).filter(Boolean);
      return { text: `${checks.length} of your photos: ${parts.map(([k, w]) => `${k} ${w}`).join(', ')}`, names: out.slice(0, 2).join(', ') + (out.length > 2 ? ` +${out.length - 2}` : ''), worst };
    }
    function showChecks(a, checks) {
      if (M.a && M.a.id !== a.id && albumModal.open) return;
      clearTimeout(checkTimer);
      const box = checkList;
      // Each of your photos still on its way: "IMG_204.jpg · Declined" with Request review, and so on
      const labels = {
        checking: 'Checking…', publish: 'Passed: adding it to the album…', review: 'Waiting for our team (within 1–2 working days). Nobody else in the album can see it yet.',
        rejected: 'Declined', failed: 'Couldn’t be read: try another copy of this photo',
      };
      // Photos simply still being processed aren't listed: they appear in the album when they're ready (an ordinary
      // photo never needs anything from you). Only those that need something are: kept private, unreadable, waiting
      const shown = checks.filter((c) => c.state !== 'checking' && c.state !== 'publish');
      box.replaceChildren(...shown.map(check => {
        const line = document.createElement('li');
        line.className = 'check is-' + check.state;
        line.innerHTML = '<span class="check-dot" aria-hidden="true"></span><span class="check-text"><span class="check-name"></span><span class="check-state"></span></span>';
        line.querySelector('.check-name').textContent = check.name;
        line.querySelector('.check-name').title = check.name;
        line.querySelector('.check-state').textContent = check.state === 'rejected'
          ? (check.reviewed ? 'Declined by our team' : check.explicit ? 'Declined: it looks like nudity' : 'Kept private: it may show nudity')
          : labels[check.state] || check.state;
        if (check.state === 'rejected' && !check.reviewed && !check.explicit) line.classList.add('is-unsure');
        // Only a photo the check was unsure about can be sent to our team
        if (check.state === 'rejected' && !check.reviewed && !check.explicit) {
          const appeal = document.createElement('button');
          appeal.type = 'button'; appeal.className = 'check-act'; appeal.textContent = 'Request review';
          appeal.setAttribute('aria-label', 'Request review of ' + check.name);
          appeal.addEventListener('click', async () => {
            appeal.disabled = true; appeal.textContent = 'Sending…';
            try {
              const r = await momentoApi('/api/auth/moderation/' + check.id + '/review', momentoJson('POST', {}));
              Momento.toast(r.published ? 'Photo added' : 'Review requested', r.message || 'A staff member will look at it.');
              await fetchAlbum(a);
            } catch (error) { Momento.toast('Review request', error.message); appeal.disabled = false; appeal.textContent = 'Request review'; }
          });
          line.append(appeal);
        }
        // A declined or unreadable upload can be removed from the list (deleted at once)
        if (check.state === 'rejected' || check.state === 'failed') {
          const remove = document.createElement('button');
          remove.type = 'button'; remove.className = 'check-x';
          remove.setAttribute('aria-label', 'Remove ' + check.name);
          remove.title = 'Remove';
          remove.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
          remove.addEventListener('click', async () => {
            remove.disabled = true;
            try { await momentoApi('/api/albums/' + a.id + '/checks/' + check.id, { method: 'DELETE' }); await fetchAlbum(a); }
            catch (error) { Momento.toast('Couldn’t remove it', error.message); remove.disabled = false; }
          });
          line.append(remove);
        }
        return line;
      }));
      checksBox.hidden = !shown.length;
      const sum = checksSummary(shown);
      const sumText = checksSum.querySelector('.checks-sum-text');
      sumText.textContent = sum.text;
      if (sum.names) {
        const names = document.createElement('small');
        names.className = 'checks-names'; names.textContent = sum.names;
        sumText.append(' ', names);
      }
      checksSum.className = 'checks-sum ' + sum.worst;
      paintChecksOpen();
      if (!checks.some(c => ['checking', 'publish', 'review'].includes(c.state))) return;
      const poll = async () => {
        if (!albumModal.open || M.a?.id !== a.id) return;
        if (document.hidden || viewer.open) { checkTimer = setTimeout(poll, 5000); return; }
        try {
          const { checks: current } = await momentoApi('/api/albums/' + a.id + '/checks');
          if (!albumModal.open || M.a?.id !== a.id) return;
          if (JSON.stringify(checks) !== JSON.stringify(current)) {
            await fetchAlbum(a);
            if (albumModal.open && M.a?.id === a.id && !viewer.open) photosChanged(a, 0);
          } else showChecks(a, current);
        } catch { checkTimer = setTimeout(poll, 15000); }
      };
      checkTimer = setTimeout(poll, checks.some(c => c.state !== 'review') ? 4000 : 60000);
    }
    // ---- The album's photos, a page at a time (GET /api/albums/:id?limit=&before=) ----
    // The first page (the newest 200) is shown straight away; the rest follow in the background, a page at a time,
    // so sorting, filters and "Added by" still cover the whole album once it's in. A server without paging sends
    // every photo in the first answer (no nextBefore), which works the same.
    const PAGE = 200;
    const thumbOf = (p) => p.thumbnailUrl || p.url + '?size=thumb';
    const albumUrl = (a, q) => '/api/albums/' + encodeURIComponent(a.id) + (q ? '?' + new URLSearchParams(q) : '');
    // Takes an album's details (name, counts, cover...) from the server's list or live check. Those only carry a dozen
    // preview pictures: once the album's own photos are loaded they must NOT replace a.pics, or the full-size viewer
    // shrinks to "of 12" and stops at the 12th photo while the strip still shows them all
    function adoptDetails(a, item) {
      const loaded = a.photoItems && a.photoItems.length ? a.pics : null;
      Object.assign(a, fromStore(item));
      if (loaded) a.pics = loaded;
      return a;
    }
    function setPhotos(a, photos) {
      a.photoItems = photos;
      a.photoItems.forEach((p, i) => { p._o = i; });   // the server's order (newest first), kept for ties
      a.pics = photos.map(thumbOf);
      sortPhotos(a);   // in the order chosen on this device
    }
    async function fetchAlbum(a) {
      const load = (a._load = (a._load || 0) + 1);   // a newer load replaces any pages still on their way
      const result = await momentoApi(albumUrl(a, { limit: PAGE }));
      if (load < a._loaded) return;   // a newer load answered first: this older answer would bring deleted photos back
      a._loaded = load;
      // This answer can be older than what the live check has shown since it was asked for: the next check takes its
      // stamp afresh and asks for everything since this answer
      if (a === albumLiveFor) albumLiveVersion = null;
      Object.assign(a, fromStore(result.album));
      a._head = JSON.stringify(result.album);
      showChecks(a, result.checks || []);
      a._since = result.nextSince ?? null;
      a._complete = !result.nextBefore;
      setPhotos(a, result.photos);
      if (result.nextBefore) loadRest(a, load, result.nextBefore);
    }
    async function loadRest(a, load, before) {
      const rest = [];
      try {
        while (before) {
          const page = await momentoApi(albumUrl(a, { limit: PAGE, before }));
          if (a._load !== load) return;
          rest.push(...(page.photos || []));
          before = page.nextBefore;
        }
      } catch { /* the photos so far stay; the next full load tries again */ return; }
      if (a._load !== load) return;
      // Live updates keep running while these pages come in (they add, change and remove photos in a.photoItems), so
      // the older photos are added to what the album holds now, minus any that were deleted meanwhile (audit D5: this
      // used to start the whole load over on every change, so a busy album never finished loading)
      const have = new Set(a.photoItems.map((p) => p.id)), gone = a._gone || new Set();
      const server = [...a.photoItems].sort((x, y) => x._o - y._o);
      for (const p of rest) if (!have.has(p.id) && !gone.has(p.id)) { have.add(p.id); server.push(p); }
      a._gone = null;
      a._complete = true;
      // A photo deleted for good while the pages were coming in only shows in the count, which can be checked from now
      // on: the next live check looks again
      if (a === albumLiveFor) albumLiveVersion = null;
      const onId = viewer.open ? current()?.id : null;
      setPhotos(a, server);
      if (M.a === a && albumModal.open) redrawKeepingPlace(a, onId);
    }
    // Live updates: only the photos changed since the last answer (?since=), and the album's details and totals
    // (?limit=1). Falls back to loading the whole album when the server says there's too much, or doesn't do ?since=.
    async function fetchChanges(a) {
      if (a._since == null) return fetchAlbum(a);
      const [changes, head] = await Promise.all([momentoApi(albumUrl(a, { since: a._since })), momentoApi(albumUrl(a, { limit: 1 }))]);
      if (!Array.isArray(changes.removed) || changes.tooMany || changes.nextSince == null) return fetchAlbum(a);
      adoptDetails(a, head.album);
      showChecks(a, changes.checks || head.checks || []);
      const headNow = JSON.stringify(head.album), headSame = headNow === a._head;
      a._head = headNow;
      // (the last photo changed is always sent again, so "nothing new" is: the same album details, no removals, the same
      // count, and every photo the same)
      const countSame = !a._complete || !Number.isFinite(changes.total) || changes.total === a.photoItems.length;
      const same = headSame && !changes.removed.length && countSame && changes.photos.every((p) => { const had = a.photoItems.find((x) => x.id === p.id); return had && JSON.stringify({ ...had, _o: undefined }) === JSON.stringify({ ...p, _o: undefined }); });
      a._since = changes.nextSince;
      if (same) return false;
      const gone = new Set(changes.removed);
      // Still loading the older pages: remember what was deleted, so loadRest doesn't bring those photos back
      if (!a._complete) { a._gone = a._gone || new Set(); gone.forEach((id) => a._gone.add(id)); }
      const byIdNow = new Map(changes.photos.map((p) => [p.id, p]));
      const server = [...a.photoItems].sort((x, y) => x._o - y._o).filter((p) => !gone.has(p.id)).map((p) => byIdNow.get(p.id) || p);
      const known = new Set(server.map((p) => p.id));
      // (while the older pages are still coming in, a change to one of the photos not here yet isn't a new photo: it
      // arrives with its page)
      const oldestHere = a._complete ? 0 : Math.min(...a.photoItems.map(timeOf));
      const added = changes.photos.filter((p) => !known.has(p.id) && timeOf(p) >= oldestHere).sort((x, y) => timeOf(y) - timeOf(x));
      // A photo deleted for good leaves nothing behind to list in "removed": when the server's count and ours
      // disagree, load the whole album instead
      // (only once every page is in: before that the count includes photos still on their way)
      if (a._complete && Number.isFinite(changes.total) && changes.total !== added.length + server.length) { await fetchAlbum(a); return true; }
      setPhotos(a, [...added, ...server]);
      return true;
    }
    // A tab that has been signed in asks for the list at once, while the session check is still on its way (two trips to the
    // server one after the other became one). If the server refuses it, the list is asked for again after the check, as before
    // (not before the email is confirmed: the server refuses it, QA MOM-048)
    const unconfirmed = (() => { try { return JSON.parse(sessionStorage.getItem('momento-account') || 'null')?.emailVerified === false; } catch (e) { return false; } })();
    let early = document.documentElement.classList.contains('has-account') && !unconfirmed ? momentoApi('/api/albums').catch(() => null) : null;
    async function loadAlbums() {
      // Until the email is confirmed the server refuses the list (403), and the confirm-your-email popup
      // covers the page anyway: wait for the session check and don't ask
      const me = await Momento.sessionReady?.catch?.(() => null);
      if (me && !me.emailVerified) return;
      let result = null;
      if (early) { result = await early; early = null; }
      result ||= await momentoApi('/api/albums');
      cards.clear();
      const updated = result.albums.map((item) => adoptDetails(byId(item.id) || {}, item));
      ALBUMS.splice(0, ALBUMS.length, ...updated);
      albumsLoaded = true;
      ALBUMS.forEach((a, i) => cards.set(a.id, makeCard(a, i)));
      render(false); sumUp(false); renderLive();
      yearsIn();
      document.querySelector('#empty > span').textContent = ALBUMS.length ? 'Try another name or place.' : 'Your event and group albums will appear here.';
      renderFeed(result);
      renderTodo(result);
      // Remembered for the next visit, before its first paint (legacy/headScripts.ts)
      try { localStorage.setItem('momento-quiet', [!featuredAlbum() && 'live', !todos.length && 'todo'].filter(Boolean).join(' ')); } catch {}
      // The host's activity count rides along with the list: keep the open album's bell in step with it
      if (M.a && albumModal.open) { paintPulse(M.a); if (!pulseEl.hidden) loadPulse(); }
      binCounts.trash = result.trashCount || 0; binCounts.hidden = result.hiddenCount || 0;
      updateBinBadge();
    }

    // ---- Waiting on you: invites, plus what your albums need from you right now ----
    const TODO_MAX = 5;
    let todos = [];
    const initialTile = (name) => `<span class="todo-initial" aria-hidden="true">${esc((name.trim()[0] || '·').toUpperCase())}</span>`;
    const coverTile = (a) => (coverPic(a) ? `<img src="${esc(pic(coverPic(a), 120, 120))}" alt="" loading="lazy" decoding="async">` : initialTile(a.name));
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    function renderTodo(result) {
      // (Invitations to join live on the Events page; this page only shows albums you're already in)
      todos = [];
      const list = kept();
      // Happening now and you haven't added anything yet
      for (const a of list) if (a.status === 'live' && a.open !== false && !a.mine) todos.push({
        kind: 'live', id: a.id, pic: coverTile(a), title: `${a.name} is live`,
        note: a.photos ? `${plural(a.photos, 'photo', 'photos')} so far, none from you yet. Add yours while it’s happening.` : 'Nobody has added photos yet. Be the first.',
        act: 'Add photos', run: () => openAlbum(a.id, 0, null, true),
      });
      // Closing within a week: last chance to add or download
      for (const a of list) if (a.status === 'wrapping' && a.closes && closesIn(a) <= 7) todos.push({
        kind: 'closing', id: a.id, pic: coverTile(a), title: `${a.name} closes ${inDays(closesIn(a))}`,
        note: a.photos ? `Download all ${plural(a.photos, 'photo', 'photos')} before it’s archived.` : 'Add your photos before it’s archived.',
        act: a.photos ? 'Download' : 'Add photos',
        run: () => (a.photos ? saveFile(window.MOMENTO_API + '/api/albums/' + a.id + '/download') : openAlbum(a.id, 0, null, true)),
      });
      // Albums you host: guests to nudge, or nobody invited yet
      for (const a of list) {
        if (a.role !== 'host' || a.open === false || !a.code) continue;
        if (a.waiting > 0) todos.push({
          kind: 'remind', id: a.id, pic: coverTile(a), title: `${plural(a.waiting, 'guest hasn’t', 'guests haven’t')} added photos to ${a.name}`,
          note: 'You’re hosting it. A reminder email usually brings a few more in.', act: 'Send a reminder', light: true,
          run: async (btn) => {
            btn.disabled = true; btn.textContent = 'Sending…';
            try {
              await momentoApi('/api/albums/' + a.id + '/remind', { method: 'POST' });
              btn.textContent = 'Reminder sent'; btn.closest('.todo-row').classList.add('is-done');
              Momento.toast('Reminder sent', `To the ${plural(a.waiting, 'guest', 'guests')} who haven’t added photos to ${a.name}`);
            } catch (err) { btn.disabled = false; btn.textContent = 'Send a reminder'; Momento.toast('Reminder not sent', err.message); }
          },
        });
        else if (a.guests <= 1) todos.push({
          kind: 'share', id: a.id, pic: coverTile(a), title: `Invite people to ${a.name}`,
          note: `Nobody else has joined yet. Send the link, or share the code ${a.code}.`, act: 'Copy link', light: true,
          run: async (btn) => {
            if (await copyText(Momento.inviteLink?.(a.code) || albumLinkFor(a))) { btn.textContent = 'Link copied'; setTimeout(() => { btn.textContent = 'Copy link'; }, 1800); }
            else Momento.toast('Copy this link', Momento.inviteLink?.(a.code) || albumLinkFor(a));
          },
        });
      }
      todos = todos.slice(0, TODO_MAX);
      const row = (t, i) => `
        <li class="todo-row" data-kind="${t.kind}">
          <span class="todo-pic">${t.pic}</span>
          <span class="todo-text"><b>${esc(t.title)}</b><small>${esc(t.note)}</small></span>
          <button class="todo-act${t.light ? ' is-light' : ''}" type="button" data-todo="${i}">${esc(t.act)}</button>
        </li>`;
      // Only real to-dos are shown. With none, there's no block at all (every album is in the list below);
      // with no albums yet, the block is the way to make the first one
      const quiet = !todos.length;
      document.querySelector('.pulse').classList.toggle('is-quiet', quiet);
      todoEl.innerHTML = todos.map(row).join('');
    }
    todoEl.addEventListener('click', (e) => {
      const b = e.target.closest('.todo-act');
      if (!b || b.disabled) return;
      if (b.dataset.empty === 'create') return Momento.createAlbum?.(b);
      todos[+b.dataset.todo]?.run(b);
    });

    // ---- Just added: who added how many photos to which album, newest first ----
    const FACE = ['#CBE1D7', '#CBE1D7', '#C6DEDA', '#EBDCCB'];
    const tint = (s) => FACE[[...s].reduce((h, c) => h + c.charCodeAt(0), 0) % FACE.length];
    const FEED_SHOWN = 4;
    function agoText(t) {
      const s = (Date.now() - new Date(t)) / 1000;
      if (!(s >= 0)) return '';
      if (s < 45) return 'just now';
      const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
      const h = Math.round(m / 60); if (h < 24) return `${h} ${h === 1 ? 'hour' : 'hours'} ago`;
      const d = Math.round(h / 24); if (d === 1) return 'yesterday';
      return d < 7 ? `${d} days ago` : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    }
    function burstHTML(b, a, hide) {
      const shown = b.pics.slice(0, 4), extra = b.n - shown.length, who = b.by || 'Someone';
      return `
        <article class="burst" data-id="${esc(a.id)}"${hide ? ' hidden' : ''}>
          <span class="burst-av" style="background:${tint(who)}" aria-hidden="true">${esc(who[0].toUpperCase())}</span>
          <div>
            <p class="burst-line"><b>${esc(who)}</b> added ${b.n} ${b.n === 1 ? 'photo' : 'photos'} to <button class="burst-album" type="button">${esc(a.name)}</button></p>
            <div class="burst-time">${a.status === 'live' ? '<i aria-hidden="true"></i>' : ''}<span>${esc(agoText(b.at))}</span></div>
            <div class="burst-thumbs" style="--n:${shown.length}">${shown.map((src, j) => `<button class="bt" type="button" data-src="${esc(src)}" aria-label="Open photo ${j + 1} from ${esc(who)} in ${esc(a.name)}"><img src="${esc(src)}" alt="" loading="lazy" decoding="async">${extra > 0 && j === shown.length - 1 ? `<span class="bt-more" aria-hidden="true">+${extra}</span>` : ''}</button>`).join('')}</div>
          </div>
        </article>`;
    }
    let feedNewest = 0;
    const activitySeen = () => { try { return +localStorage.getItem('momento.activitySeen') || 0; } catch { return 0; } };
    const paintActivityDot = () => { document.getElementById('activityDot').hidden = !(feedNewest > activitySeen() && Date.now() - feedNewest < 864e5); };
    function renderFeed(result) {
      // Batches from the server; an older server only sends single photos, so those become batches of one
      const list = (result.feed || (result.recent || []).map((p) => ({ albumId: p.albumId, by: p.by, n: 1, pics: [p.thumbnailUrl || p.url], at: p.at })))
        .filter((b) => byId(b.albumId) && b.pics?.length);
      // A small dot on the button when someone else added photos in the last day that you haven't looked at yet
      // (your own uploads never light it; opening Just added clears it)
      feedNewest = list.filter((b) => b.by !== 'You' && !b.mine).reduce((t, b) => Math.max(t, +new Date(b.at) || 0), 0);
      paintActivityDot();
      if (!list.length) { feedEl.innerHTML = '<p class="feed-empty">No photos yet. When anyone adds photos to your albums, you’ll see who added what here.</p>'; return; }
      const more = list.length - FEED_SHOWN;
      feedEl.innerHTML = list.map((b, i) => burstHTML(b, byId(b.albumId), i >= FEED_SHOWN)).join('')
        + (more > 0 ? `<button class="feed-more" type="button" aria-expanded="false">Show ${more} more</button>` : '');
    }
    // The feed lives in a sheet opened from the toolbar; picking a photo or album closes it and opens that album
    const activityModal = document.getElementById('activityModal'), activityCard = activityModal.querySelector('.activity-card');
    const closeActivity = () => softClose(activityModal, activityCard);
    pullToClose(activityCard, activityCard.querySelector('.album-scroll'), closeActivity);
    document.getElementById('activityOpen').addEventListener('click', () => {
      try { localStorage.setItem('momento.activitySeen', String(Math.max(Date.now(), feedNewest))); } catch {}
      paintActivityDot();
      showModal(activityModal);
      cardIn(activityCard);
      activityModal.querySelector('.album-scroll').scrollTop = 0;
    });
    activityModal.querySelector('[data-close]').addEventListener('click', closeActivity);
    activityModal.addEventListener('cancel', (e) => { e.preventDefault(); closeActivity(); });
    activityModal.addEventListener('pointerdown', (e) => { activityModal._downOutside = e.target === activityModal; });
    activityModal.addEventListener('click', (e) => { if (e.target === activityModal && activityModal._downOutside) closeActivity(); });
    activityModal.addEventListener('close', () => { activityCard.getAnimations().forEach((a) => a.cancel()); if (useCursor && !albumModal.open) root.classList.add('has-cursor'); });
    feedEl.addEventListener('click', (e) => {
      const moreBtn = e.target.closest('.feed-more');
      if (moreBtn) { feedEl.querySelectorAll('.burst[hidden]').forEach((b) => { b.hidden = false; }); moreBtn.remove(); return; }
      const row = e.target.closest('.burst');
      if (!row) return;
      const thumb = e.target.closest('.bt');
      const go = (...args) => { activityModal.close(); openAlbum(...args); };
      if (thumb) go(row.dataset.id, thumb.dataset.src, thumb.querySelector('img'));
      else if (e.target.closest('.burst-album')) go(row.dataset.id, 0, row.querySelector('.bt img'));
    });

    // ---- Host activity on public albums ----
    // Anyone can find a public album (the host lets them in, or lets anyone nearby join). A bell in the album window lists who joined,
    // who left and who added photos. It never pops up: a small count on the bell and a dot on the album's card, and
    // closing the list marks it read. Turn it off per album (Mute) or for every album (Settings > Notifications).
    const pulseEl = document.getElementById('abPulse'), pulseBell = document.getElementById('abBell'), pulsePip = document.getElementById('abBellPip');
    const pulseList = document.getElementById('pulseList'), pulseRead = document.getElementById('pulseRead'), pulseMute = document.getElementById('pulseMute');
    const P = { items: [], seenAt: '', for: '' };   // the rows on screen, and which album they belong to
    // The server has no /activity routes yet (audit #15), so the feed stays off until it does: flip this on with them
    const ACTIVITY_API = false;
    function pulseOn(a) { return ACTIVITY_API && !!a && a.role === 'host' && a.visibility === 'public'; }
    // Settings can turn the dots off for good (the account's notify.activity switch)
    function pulseCount(a) {
      if (!pulseOn(a) || a.muteActivity || window.Momento?.account?.get?.()?.notify?.activity === false) return 0;
      return a.unread || 0;
    }
    // The dot on the album's card, next to "You're hosting"
    function pipHtml(a) {
      const n = pulseCount(a);
      return n ? `<span class="new-pip" title="${n} new in activity"><i aria-hidden="true"></i><span class="sr">, ${n} new</span></span>` : '';
    }
    function paintCardPip(a) {
      const role = cards.get(a.id)?.querySelector('.host-line');
      if (!role) return;
      role.querySelector('.new-pip')?.remove();
      role.insertAdjacentHTML('beforeend', pipHtml(a));
    }
    function paintPulse(a) {
      const on = pulseOn(a);
      pulseBell.hidden = !on;
      document.getElementById('abHead').classList.toggle('has-bell', on);
      if (!on) { closePulse(); return; }
      const n = pulseCount(a);
      pulsePip.hidden = !n; pulsePip.textContent = n > 9 ? '9+' : String(n);
      pulseBell.setAttribute('aria-label', n ? `Activity, ${n} new` : 'Activity');
      pulseMute.textContent = a.muteActivity ? 'Unmute this album' : 'Mute this album';
    }
    // "Tom Okafor joined", "Tom, Noor, Theo and 2 others joined", "Sam Reid added 8 photos"
    function pulseText(x) {
      // A photo row is one uploader (n counts photos), so it keeps the full name; join and leave rows name up to
      // three people by first name when there are several
      const several = x.type !== 'photos' && (x.people.length > 1 || x.n > 1);
      const first = x.people.map((p) => (several ? p.name.split(' ')[0] : p.name));
      let who = first[0] || 'Someone';
      if (x.type !== 'photos') {
        const rest = Math.max(0, x.n - first.length);
        who = rest ? `${first.join(', ')} and ${rest} ${rest === 1 ? 'other' : 'others'}` : first.length > 1 ? `${first.slice(0, -1).join(', ')} and ${first.at(-1)}` : who;
      }
      const verb = x.type === 'joined' ? 'joined' : x.type === 'left' ? 'left' : `added ${x.n} ${x.n === 1 ? 'photo' : 'photos'}`;
      return `<b>${esc(who)}</b> ${verb}`;
    }
    function renderPulse() {
      const items = [...P.items].sort((x, y) => String(y.at).localeCompare(String(x.at)));
      const fresh = items.filter((x) => x.at > P.seenAt), older = items.filter((x) => x.at <= P.seenAt);
      pulseRead.disabled = !fresh.length;
      if (!items.length) { pulseList.innerHTML = '<p class="pulse-empty">Nothing yet. Guests who join, and photos they add, will show up here.</p>'; return; }
      const row = (x, isNew) => `<div class="pulse-row${isNew ? ' is-new' : ''}"><span class="pulse-av" style="background:${tint(x.people[0]?.name || '?')}" aria-hidden="true">${esc((x.people[0]?.name || '?')[0].toUpperCase())}</span><p class="pulse-line">${pulseText(x)}${isNew ? '<span class="sr"> (new)</span>' : ''}</p><span class="pulse-time">${esc(agoText(x.at))}</span></div>`;
      pulseList.innerHTML = (fresh.length ? '<p class="pulse-group">New</p>' + fresh.map((x) => row(x, true)).join('') : '')
        + (older.length ? (fresh.length ? '<p class="pulse-group">Earlier</p>' : '') + older.map((x) => row(x, false)).join('') : '');
    }
    async function loadPulse() {
      const a = M.a;
      if (!pulseOn(a)) return;
      try {
        const r = await momentoApi('/api/albums/' + a.id + '/activity');
        if (M.a !== a) return;
        P.items = r.items || []; P.seenAt = r.seenAt || ''; P.for = a.id;
        a.unread = r.unread ?? a.unread;
        paintPulse(a); paintCardPip(a);
        if (!pulseEl.hidden) renderPulse();
      } catch (err) {
        if (!pulseEl.hidden && P.for !== a.id) pulseList.innerHTML = '<p class="pulse-empty">Couldn’t load the activity. Try again in a moment.</p>';
      }
    }
    // Everything so far has been seen: the count clears at once, the server catches up behind it
    async function markPulseSeen(id = P.for) {
      const a = byId(id);
      if (!pulseOn(a) || !a.unread) return;
      const was = a.unread;
      // Only what was on screen counts as seen: anything that arrived since the last load stays new
      const upTo = P.for === a.id && P.items.length ? P.items.reduce((t, x) => (x.at > t ? x.at : t), '') : undefined;
      a.unread = 0; paintPulse(a); paintCardPip(a);
      if (upTo) { P.seenAt = upTo; if (!pulseEl.hidden) renderPulse(); }
      try {
        const r = await momentoApi('/api/albums/' + a.id + '/activity/seen', momentoJson('POST', upTo ? { upTo } : {}));
        if (P.for === a.id && r.seenAt) P.seenAt = r.seenAt;
        if (r.unread) { a.unread = r.unread; paintPulse(a); paintCardPip(a); }
      } catch (err) { a.unread = was; paintPulse(a); paintCardPip(a); }
    }
    function openPulse() {
      if (!pulseOn(M.a)) return;
      closeMenu();
      pulseEl.hidden = false; pulseBell.setAttribute('aria-expanded', 'true');
      pulseEl.dataset.album = M.a.id;
      if (!still) pulseEl.animate([{ opacity: 0, transform: 'translateY(-6px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.22, 1, .36, 1)' });
      if (P.for === M.a.id) renderPulse(); else pulseList.innerHTML = '<p class="pulse-empty">Loading…</p>';
      pulseEl.focus({ preventScroll: true });
      loadPulse();
    }
    function closePulse(refocus) {
      if (pulseEl.hidden) return;
      const id = pulseEl.dataset.album;
      pulseEl.hidden = true; pulseBell.setAttribute('aria-expanded', 'false');
      if (refocus) pulseBell.focus({ preventScroll: true });
      markPulseSeen(id);
    }
    pulseBell.addEventListener('click', () => (pulseEl.hidden ? openPulse() : closePulse(true)));
    pulseRead.addEventListener('click', () => markPulseSeen(pulseEl.dataset.album));
    pulseEl.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePulse(true); } });
    pulseEl.addEventListener('focusout', (e) => { if (e.relatedTarget && !pulseEl.contains(e.relatedTarget) && e.relatedTarget !== pulseBell) closePulse(); });
    document.addEventListener('pointerdown', (e) => { if (!pulseEl.hidden && !pulseEl.contains(e.target) && !pulseBell.contains(e.target)) closePulse(); }, true);
    pulseMute.addEventListener('click', async () => {
      const a = M.a;
      if (!pulseOn(a)) return;
      const want = !a.muteActivity;
      pulseMute.disabled = true;
      try {
        const r = await momentoApi('/api/albums/' + a.id, momentoJson('PATCH', { muteActivity: want }));
        a.muteActivity = r.album?.muteActivity ?? want;
        a.unread = r.album?.unread ?? (want ? 0 : a.unread);
        paintPulse(a); paintCardPip(a);
        Momento.toast(want ? 'Activity muted' : 'Activity is back on', a.name);
      } catch (err) { Momento.toast('Couldn’t change that', err.message); }
      pulseMute.disabled = false;
    });
    // While the album is open, look for new activity once a minute (and when the tab comes back into view)
    const pulseRefresh = () => { if (!document.hidden && albumModal.open && pulseOn(M.a)) loadPulse(); };
    setInterval(pulseRefresh, 60000);
    document.addEventListener('visibilitychange', pulseRefresh);

    const PENDING_JOIN = 'momento-pending-join';
    // Embedded in another page (see the top of <head>): that page shows this album window over itself
    const embedded = root.classList.contains('is-embed');
    const tellParent = (state, message) => { try { parent.postMessage({ type: 'momento:album', state, message }, location.origin); } catch (e) {} };
    if (embedded) albumModal.addEventListener('close', () => setTimeout(() => { if (!albumModal.open) tellParent('closed'); }, 0));
    document.addEventListener('DOMContentLoaded', async () => {
      const lede = document.getElementById('lede');
      lede.textContent = 'Loading your albums…';
      document.getElementById('empty').hidden = true;
      try {
        const user = await Momento.sessionReady;
        const params = new URLSearchParams(location.search);
        if (!user) {
          // Not logged in: a welcome with the ways in. Logging in is asked for only when they act
          if (embedded) { tellParent('failed', 'Log in to see this album.'); return; }
          lede.textContent = 'Every event you’re part of, in one place.';
          document.querySelector('.pulse').hidden = true;
          document.querySelector('.tools').parentElement.hidden = true;
          const live = document.getElementById('live');
          live.classList.add('is-guest');
          const pre = live.querySelector('.guest-pre');
          if (pre) {
            // the welcome came with the page (and has been showing since the first paint): it stays as it is, the stand-ins around it go
            live.querySelectorAll(':scope > :not(.guest-pre)').forEach((x) => x.remove());
            pre.classList.remove('guest-pre');
            live.classList.remove('is-pending'); live.hidden = false;
            clearTimeout(liveTimer);
          } else {
            live.innerHTML = `<div class="guest-in">
            <h2 id="liveTitle">Your albums will live here</h2>
            <p>Join an album with its code or QR code, find a public event near you, or create one for your own event. You’ll log in or sign up when you’re ready.</p>
            <div class="guest-acts">
              <a class="btn btn-light" href="events#events">Events near you</a>
            </div>
          </div>`;
          }
          live.querySelectorAll('.btn').forEach((b) => rollButton?.(b));
          if (!pre) liveSettle(true);
          if (params.get('join')) location.replace('events?join=' + encodeURIComponent(params.get('join')));
          return;
        }
        if (!user.emailVerified) {
          // The confirm-your-email popup (assets/guard.js) covers the page; nothing loads behind it
          lede.textContent = 'Confirm your email to view albums and upload photos.';
          liveSettle(false);
          document.querySelector('.pulse').hidden = true;
          document.querySelector('.tools').parentElement.hidden = true;
          // Opened inside another page: say so, so that page doesn't wait for an album that will never show
          if (embedded) tellParent('failed', 'Confirm your email to view albums.');
          return;
        }
        await loadAlbums();
        // An invite link opened before logging in or confirming the email (kept for a week)
        let pending = null;
        try { pending = JSON.parse(localStorage.getItem(PENDING_JOIN) || 'null'); localStorage.removeItem(PENDING_JOIN); } catch (e) {}
        const joinCode = params.get('join') || (pending && Date.now() - pending.at < 7 * 864e5 ? pending.code : '');
        if (params.get('verified') === '1' && user.emailVerified) {
          Momento.toast('Your email is verified ✨', 'Welcome to Momento! Your lovely moments start here.');
          params.delete('verified');
          history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '') + location.hash);
        }
        if (embedded) {
          // Inside another page: open the one album, tell that page, and close with it. From a notification
          // about new photos it also names them (photos=<id,id>&by=<who>): the album opens showing just those
          const focusPhotos = (params.get('photos') || '').split(',').filter(Boolean);
          if (params.get('album') && focusPhotos.length) pendingFocus = { album: params.get('album'), photos: focusPhotos, by: params.get('by') || '' };
          if (params.get('album')) await openAlbum(params.get('album'), 0, null, params.has('upload'));
          tellParent(albumModal.open ? 'ready' : 'closed');
          return;
        }
        if (params.get('album')) {
          await openAlbum(params.get('album'));
          // Reloaded with a photo open: open it again
          const ph = params.get('photo'), at = ph ? (M.a?.photoItems || []).findIndex((x) => x.id === ph) : -1;
          if (albumModal.open && at >= 0) openPhoto(at, thumbsEl.children[at]?.querySelector('img'));
        }
        else if (joinCode) location.replace('events?join=' + encodeURIComponent(joinCode));
        else albumFromHash();
      } catch (err) {
        lede.textContent = 'Could not load your albums. ' + err.message + ' Reload to try again.';
        liveSettle(false);
        // Opened inside another page: tell it, so it shows the problem instead of waiting for ever
        if (embedded) tellParent('failed', err.message);
      }
    });

    // ---- One loop for everything that moves (shared), plus the scroll effects when the page has scrolled ----
    let lastScroll = -1;
    fx.loop(() => { if (scrollY !== lastScroll) { lastScroll = scrollY; updateScroll(); } });
    updateScroll();
}
