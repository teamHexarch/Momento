'use client';

// Puts the Liquid Glass library (components/liquid-glass) on the site's controls, including the ones the page scripts
// build, without rewriting them: the original element stays, with its id, handlers and form value, and the library's
// piece is added to it, or stands in for it and drives it.
//   buttons, menu panels, the header bar   GlassLayer inside the element
//   cards                                  GlassLayer with the card's look (as GlassCard)
//   text fields                            GlassLayer in a layer behind the field (a field cannot hold children)
//   tab bars                               GlassTabs, clicking the original tab
//   switches                               Switch, driving the original switch
//   <select> pickers                       GlassSelect, writing to the original <select>
//   dropdown menus                         GlassDropdownMenu, clicking the original item
//   the album search                       GlassSearch, typing into the original field

import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { COHESION, SPRINGS, setGlassTempo } from '@/components/liquid-glass/engine';
import { GlassInput } from '@/components/liquid-glass/glass-input';
import { GlassMenu, GlassMenuContent, GlassMenuItem, GlassMenuSeparator, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu';
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuSeparator, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu';
import { GlassLayer } from '@/components/liquid-glass/glass-layer';
import { GlassSearch } from '@/components/liquid-glass/glass-search';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { Switch } from '@/components/liquid-glass/controls/Switch';

// Every button is the same clear glass with a little light in it, so it still reads as glass on a window of one flat colour
const BUTTONS = [
  '.btn', '.todo-act', '.s-change', '.s-cancel', '.s-delete-btn', '.ab-btn', '.ab-icon', '.ab-act', '.ab-tool', '.ea-chip', '.ev-link',
  '.ev-follow', '.ev-x', '.ev-cover-btn', '.as-save', '.as-ghost', '.as-mini', '.mp-done', '.m-copy', '.m-toast-act', '.auth-submit', '.auth-alt',
  '.auth-close', '.auth-login', '.acct-x', '.acct-primary', '.acct-ghost', '.acct-photo-btn', '.acct-actions button', '.vgate-actions button',
  '.album-code button', '.join-scan', '.gd-x', '.mq-btn', '.mq-x', '.vw-btn', '.vw-nav', '.sf-top', '.tool-icon', '.rx-undo', '.pa', '.nl-login',
  '.inbox-btn', '.acct-btn', '.modal-card:not(.album-card) .close', '.bookmark', '.ev-zoom button', '.rv-chip', '.ab-more', '.qa i',
].join(', ');
// Surfaces that hold other things: they get the glass but don't swell or follow the pointer
const PANELS = '.header .nav, .ev-scanbar, .rx-search, .tools, .ab-bar';
// Windows over the page: the same clear glass, frosted enough to read on
const SHEETS = '.modal-card, .acct-card, .auth-card';
// ('New group' is one of the group cards: it hovers as they do)
const CARDS = '.panel, article.album .frame, li.todo-row, .gt-add, .site-foot, .qr-card, .qr-live, .tag, .live-pill';
// Buttons that lie on photographs: only these bend what is behind them. The rest take the colour they sit on, which
// looks the same and costs nothing while the page scrolls
const OVER_PHOTOS = '.vw-btn, .vw-nav, .bookmark, .rx-undo, .ab-more, .qr-card .btn';
// Lists that open over the page: thicker glass, so what is behind never reads through the words
const MENUS = '.m-toast, .inbox-pop, [role="menu"]:not(.ab-menu, .nav-menu, .acct-menu)';
// The buttons that open a list of choices; aria-controls names the list
const DROPDOWNS = '.nav-caret, .acct-btn, #langBtn';
// Sort and Added by pick one value (Select); the album's "..." is a menu of actions (Menu)
const PICKS = '#abSortBtn, #abWhoBtn';
const MORE = '#abMore';
// the create window's main button (Next, Create event): an ordinary glass button with its arrow inside it. The library's
// Action Button floats its arrow apart as a droplet, which read as two buttons
const ARROW = '#mCreate button[type="submit"]';
const PLACES = '#evSearch';
// These keep their own look (header controls, and the language button): the library's menu grows from a clear layer over them
// The FAQ's plus stays live (it answers the pointer anywhere on its question), and so do the header's buttons
// windows over the page: in light mode their surface is near white, so the glass on it is white too
const WINDOWS = '.auth-card, .modal-card, .acct-card, .vgate-card, .gd-card';
// The main button of a view (Create an album, Sign up, Create account, a form's send button) is denser glass with a brighter edge,
// the same label colour as every other button (QA MOM-025/026: three levels, told apart by the glass alone)
const MAIN = '.btn-dark, .header .auth-out .btn-pearl, .auth-submit, .vgate-primary, .btn-main';
// the main button is told from the rest by a firmer rim and a little more cover, never by colour (it was 0.5 / 0.55: milky, nearly solid)
const MAIN_TINT = (dark: boolean) => (dark ? 0.3 : 0.38);
// a wide button (its width over six times its height: Add photos) is marked, and pops with CSS (liquid.css) instead of the library's swell, which stretched its ends
const wideOf = (el: HTMLElement) => {
  const wide = el.offsetWidth > el.offsetHeight * 6;
  el.toggleAttribute('data-kit-wide', wide);
  // it grows by about 8 px in all (4 each side, a little more at the bounce), whatever its length: a fixed 3% on a long button reached the button beside it
  if (wide) el.style.setProperty('--kit-pop', String(1 + 8 / el.offsetWidth));
  return wide;
};
// the two hero buttons too: woken only by the pointer they swapped between the page's paint and the glass on every hover
const ALWAYS = '.qa i, .header .inbox-btn, .header .acct-btn, .header .nl-login, .header .auth-out .btn, .hero-cta .btn';
const OVERLAID = '.nav-caret, .acct-btn, #langBtn';
// tab bars, and the rows of choices that work like one (how far to look; the help page's switcher)
const TABS = '[role="tablist"], #evRange, .ab-filters, .acct-seg:not(.acct-menu .acct-seg)';
const SWITCHES = 'button[role="switch"]';
const SEARCH = '#search';
const FIELDS = 'textarea, select, input:not([type="checkbox"], [type="radio"], [type="file"], [type="hidden"], [type="range"], [type="submit"], [type="button"], [type="color"])';
const EVERY = [BUTTONS, PANELS, CARDS, SHEETS, MENUS, DROPDOWNS, PICKS, MORE, TABS, SWITCHES, FIELDS].join(', ');

type Kind = 'nav' | 'button' | 'panel' | 'card' | 'sheet' | 'menu' | 'pick' | 'more' | 'places' | 'input' | 'dropdown' | 'tabs' | 'switch' | 'select' | 'search' | 'field';
type Mount = { id: number; kind: Kind; el: HTMLElement; host: HTMLElement; extra?: HTMLElement; behind: string; except?: string; trigger?: string };

const kindOf = (el: Element): Kind | null => {
  // the library's own pieces, and what this file adds
  if (el.closest('[data-glass-popup], [data-kit-own]')) return null;
  // the join code's seven boxes (the library's field put a clear button over each character) and the words on photos
  // (clear glass copied the bright picture under white words) are styled in liquid.css instead
  if (el.matches('.otp input, .cover .tag, .live-media .tag, .live-media .live-pill')) return null;
  // the main navigation bar is drawn as library tabs: nothing inside the original bar gets glass of its own
  if (el.closest('.header .nav')) return el.matches('.header .nav') ? 'nav' : null;
  // the choices inside a segmented bar are drawn by its Tabs, not one by one
  if (!el.matches(TABS) && el.closest(TABS)) return null;
  if (el.matches(SWITCHES)) return 'switch';
  if (el.matches(TABS)) return 'tabs';
  if (el.matches(PICKS)) return 'pick';
  if (el.matches(MORE)) return 'more';
  if (el.matches(PLACES)) return 'places';
  if (el.matches(DROPDOWNS)) return document.getElementById(el.getAttribute('aria-controls') ?? '') ? 'dropdown' : null;
  if (el.matches(SEARCH)) return 'search';
  if (el.matches('select')) return 'select';
  if (el.matches(FIELDS)) {
    if (el.closest('.search, .rx-search, .ev-search, .ab-filters')) return null;
    // the library's field for ordinary typing; boxes with their own pickers or lists keep theirs, on glass
    return el.matches('input:not([role="combobox"], .mp-on, [type="date"], [type="time"], [type="datetime-local"], [readonly])') ? 'input' : 'field';
  }
  if (el.matches(MENUS)) return 'menu';
  // a window that scrolls keeps its own surface: the library's pane scrolls away with the words, leaving its edge
  // across the middle of the window
  // Cards and bars are the site's own see-through glass over the live water (liquid.css, "Cards and bars"): the library's
  // glass holds a copy of the water, which stood still inside them while the page scrolled. Windows and lists keep the library
  if (!el.matches(SHEETS) && el.matches(`${PANELS}, ${CARDS}`) && !el.matches('.header .nav')) return null;
  if (el.matches(SHEETS)) return el.matches('.as-card') || getComputedStyle(el).overflowY !== 'visible' || el.scrollHeight > el.clientHeight + 2 ? null : 'sheet';
  if (el.matches(PANELS)) return 'panel';
  if (el.matches(CARDS)) return 'card';
  return el.matches(BUTTONS) && !el.matches('input, img') ? 'button' : null;
};

const positioned = (el: HTMLElement) => { if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; };

/** A place of our own for a piece that stands in for the original, which stays for the page's code only */
function standIn(original: HTMLElement, tag: string, place: 'before' | 'after') {
  const own = document.createElement(tag);
  own.setAttribute('data-kit-own', '');
  if (place === 'before') original.before(own); else original.after(own);
  original.tabIndex = -1;
  original.setAttribute('aria-hidden', 'true');
  // (a hidden, focusable thing is an accessibility error; fields stay as they are: the page's code and forms still read them)
  if (!original.matches('input, textarea, select')) original.inert = true;
  return own;
}

/** Sets an element up for its piece of glass and says where React should draw it */
function prepare(el: HTMLElement, kind: Kind, id: number): Mount {
  // [data-kit] names the element itself, so the glass copies nothing behind it
  // glass copies the page's water and none of its contents, which keeps it quick; only glass over photographs copies
  // what is really behind it
  const photos = el.matches(OVER_PHOTOS);
  const mount: Mount = { id, kind, el, host: el, behind: photos ? 'dialog, body' : 'body', except: photos ? undefined : 'body > :not(#bg, #veil)' };
  if (kind === 'button' || kind === 'panel' || kind === 'card' || kind === 'sheet' || kind === 'menu') {
    // the FAQ's plus answers the pointer anywhere on its question
    if (el.matches('.qa i')) mount.trigger = '.qa button';
    if (el.matches('.acct-btn')) mount.trigger = '.acct';
    el.dataset.kit = el.matches('.qa i') ? 'plus' : kind === 'button' ? 'clear' : kind;
    if (kind === 'button' && el.matches(ARROW)) el.setAttribute('data-kit-arrow', '');
    el.setAttribute('data-glass-host', '');
    positioned(el);
  } else if (kind === 'field') {
    const under = document.createElement('glass-under');
    under.setAttribute('data-kit-own', '');
    under.setAttribute('data-glass-host', '');
    under.setAttribute('aria-hidden', 'true');
    under.dataset.kit = 'under';
    el.before(under);
    positioned(el.parentElement as HTMLElement);   // (so it scrolls with the field: in a form that scrolls it stayed behind, report 5)
    el.dataset.kit = 'field';
    mount.host = under;
  } else if (kind === 'input') {
    mount.host = standIn(el, 'glass-input', 'before');
    el.setAttribute('autocomplete-was', el.getAttribute('autocomplete') ?? '');
    el.dataset.kit = 'input';
  } else if (kind === 'places') {
    const pill = el.closest<HTMLElement>('.ev-search') ?? el;
    mount.host = standIn(pill, 'glass-places', 'before');
    pill.dataset.kit = 'search';
    el.tabIndex = -1;
  } else if (kind === 'nav') {
    // the bar stays for the page's code (hidden); the library's tabs stand in its place, with the Home menu's place beside them
    mount.host = standIn(el, 'glass-nav', 'before');
    el.dataset.kit = 'navtabs';
    const menuHost = document.createElement('glass-menu');
    menuHost.setAttribute('data-kit-own', ''); menuHost.setAttribute('data-over', ''); menuHost.dataset.for = 'nav-caret';
    mount.host.append(menuHost);
    mount.extra = menuHost;
  } else if (kind === 'pick' || kind === 'more') {
    mount.host = document.createElement(`glass-${kind}`);
    mount.host.setAttribute('data-kit-own', '');
    mount.host.setAttribute('data-over', '');
    el.after(mount.host);
    positioned(el.parentElement as HTMLElement);
  } else if (kind === 'search') {
    const pill = el.closest<HTMLElement>('.search') ?? el;
    mount.host = standIn(pill, 'glass-search', 'before');
    pill.dataset.kit = 'search';
    el.tabIndex = -1;
  } else if (kind === 'dropdown') {
    const height = el.offsetHeight;
    if (el.matches(OVERLAID)) {
      mount.host = document.createElement('glass-menu');
      mount.host.setAttribute('data-kit-own', '');
      mount.host.setAttribute('data-over', '');
      el.after(mount.host);
      positioned(el.parentElement as HTMLElement);
    } else {
      mount.host = standIn(el, 'glass-menu', 'before');
      el.dataset.kit = 'dropdown';
    }
    mount.host.dataset.for = el.id || el.className.split(' ')[0];
    mount.host.style.setProperty('--kit-h', `${height}px`);
  } else {
    // a switch's stand-in goes before it, so the page's styles that follow the original (its On / Off word) still apply
    mount.host = standIn(el, `glass-${kind}`, kind === 'select' ? 'after' : 'before');
    el.dataset.kit = kind;
  }
  return mount;
}

/** Reads something from the page's own elements, and again whenever they change */
function useRead<T>(read: () => T, targets: Node[]) {
  const [state, setState] = useState(read);
  const last = useRef('');
  useEffect(() => {
    const sync = () => { const now = read(), key = JSON.stringify(now); if (key !== last.current) { last.current = key; setState(now); } };
    const seen = new MutationObserver(sync);
    for (const t of targets) seen.observe(t, { subtree: true, childList: true, attributes: true, characterData: true });
    sync();
    return () => seen.disconnect();
  }, []);
  return state;
}

/** The page scripts sometimes rewrite a button's contents: the glass canvas is put straight back */
function Keep({ host, children }: { host: HTMLElement; children: ReactNode }) {
  useLayoutEffect(() => {
    const canvas = [...host.children].reverse().find((c) => c.tagName === 'CANVAS' && !c.hasAttribute('data-kit-canvas')) as HTMLCanvasElement | undefined;
    if (!canvas) return;
    canvas.setAttribute('data-kit-canvas', '');
    const put = () => {
      for (const stray of host.querySelectorAll('canvas[data-kit-canvas]')) if (stray !== canvas && stray.closest('[data-glass-host]') === host) stray.remove();
      if (canvas.parentElement !== host) host.appendChild(canvas);
    };
    const seen = new MutationObserver(put);
    seen.observe(host, { childList: true });
    return () => { seen.disconnect(); if (canvas.parentElement !== host) host.appendChild(canvas); };
  }, [host]);
  return <>{children}</>;
}

/** A field's glass sits behind it, the same size and shape, and follows it */
function Under({ field, host, children }: { field: HTMLElement; host: HTMLElement; children: ReactNode }) {
  useLayoutEffect(() => {
    const place = () => {
      const s = host.style;
      s.left = `${field.offsetLeft}px`; s.top = `${field.offsetTop}px`;
      s.width = `${field.offsetWidth}px`; s.height = `${field.offsetHeight}px`;
      s.borderRadius = getComputedStyle(field).borderRadius;
      s.display = field.offsetWidth ? '' : 'none';
      // a date or time field wears its calendar or clock on the glass (the field's own background picture is cleared by the kit)
      const kind = field.classList.contains('mp-on') ? field.dataset.mpKind ?? '' : '';
      if (host.dataset.icon !== kind) { if (kind) host.dataset.icon = kind; else delete host.dataset.icon; }
    };
    place();
    // windows slide and forms open rows without resizing the field: look again while it is mounted
    const again = setInterval(place, 250);
    const size = new ResizeObserver(place);
    size.observe(field);
    return () => { clearInterval(again); size.disconnect(); };
  }, [field, host]);
  return <>{children}</>;
}

/** What an element of the page shows, copied node for node (no HTML is read back as text); `seen` changes when it does */
function Copy({ from, seen, ...rest }: { from: Element | undefined; seen: string; className: string; 'data-on'?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { ref.current?.replaceChildren(...[...(from?.childNodes ?? [])].map((n) => n.cloneNode(true))); }, [from, seen]);
  return <span ref={ref} {...rest} />;
}

function Tabs({ list }: { list: HTMLElement }) {
  const items = () => [...list.querySelectorAll<HTMLElement>('[role="tab"], [role="radio"], button[aria-pressed]')];
  const tabs = useRead(() => items().map((t, i) => ({
    value: String(i), html: t.innerHTML, hidden: t.hidden, on: ['aria-selected', 'aria-checked', 'aria-pressed'].some((a) => t.getAttribute(a) === 'true'),
    name: t.getAttribute('aria-label') || t.title || (t.textContent ?? '').trim(),
  })), [list]);
  const chosen = tabs.find((t) => t.on)?.value ?? null;
  const [gliding, setGliding] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { if (gliding !== null && gliding === chosen) setGliding(null); }, [chosen, gliding]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const slow = list.matches('#evRange');   // choosing a distance redraws a map: the lens gets a head start. Everything else takes effect at once, the lens gliding as it does
  // Light / Dark / System: the lens arrives first, then the page changes colour, so the glass never travels in the old
  // theme's colour across a page that has already turned (the switch read as a jolt)
  const theming = list.matches('.acct-seg');
  return (
    <GlassTabs aria-label={list.getAttribute('aria-label') ?? ''} size="lg" className="kit-track" highlightClassName="kit-pill" value={gliding ?? chosen}
      onValueChange={(v) => {
        const pick = () => items()[Number(v)]?.click();
        if (!slow) { pick(); return; }
        setGliding(v);
        clearTimeout(timer.current);
        if (theming) { const track = document.activeElement?.closest('.kit-track') ?? list.previousElementSibling?.querySelector('.kit-track'); afterLens(track, pick); return; }
        timer.current = setTimeout(pick, 130);
      }}
      options={tabs.filter((t) => !t.hidden).map((t) => ({ value: t.value, 'aria-label': t.name, label: <Copy className="kit-tab" from={items()[Number(t.value)]} seen={t.html} /> }))} />
  );
}

/** Light / Dark / System: wait until the lens has come to rest on the new choice (the library marks its track
 *  data-glass-moving while it travels and settles), at most 900 ms, then change the page's colours */
const afterLens = (track: Element | null | undefined, then: () => void) => {
  // (arrived: not travelling for three frames running. It goes on "moving" for a second or two after, as it settles, and
  // waiting for that left the theme to flip late, under a lens still in the old colours)
  const until = performance.now() + 700;
  let still = 0;
  const check = () => {
    still = track?.hasAttribute('data-glass-traveling') ? 0 : still + 1;
    if (!track || performance.now() > until || still >= 3) { then(); return; }
    requestAnimationFrame(check);
  };
  // (a frame first: the lens only starts moving once the new value has been drawn)
  requestAnimationFrame(() => requestAnimationFrame(check));
};

const Scroll = ({ on, height, children }: { on: boolean; height: number; children: ReactNode }) => on && children ? <div className="kit-scroll" style={{ maxHeight: height }}>{children}</div> : <>{children}</>;

const CARET = <svg className="kit-caret" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;

/** The main navigation bar: the library's tabs, the chosen one being the page you are on. Choosing one lets the lens glide, then
 *  follows the page's own link. Home also opens its menu while it is pointed at. */
function NavTabs({ nav, host, menuHost }: { nav: HTMLElement; host: HTMLElement; menuHost: HTMLElement }) {
  const links = () => [...nav.querySelectorAll<HTMLElement>(':scope > .nav-item, :scope > .nav-split > .nav-home')];
  const state = useRead(() => links().map((a, i) => ({
    value: String(i), html: a.innerHTML, name: a.getAttribute('aria-label') || (a.textContent ?? '').trim(),
    on: a.getAttribute('aria-current') === 'page' || !!a.closest('.nav-split')?.classList.contains('active'),
  })), [nav]);
  const chosen = state.find((t) => t.on)?.value ?? null;
  const [gliding, setGliding] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { if (gliding !== null && gliding === chosen) setGliding(null); }, [chosen, gliding]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const caret = nav.querySelector<HTMLElement>('.nav-caret');
  const home = () => host.querySelector<HTMLElement>('[role="radio"]');
  return (
    <>
      <GlassTabs aria-label="Main" size="lg" className="kit-track kit-nav" highlightClassName="kit-pill" value={gliding ?? chosen}
        onValueChange={(v) => {
          setGliding(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => links()[Number(v)]?.click(), 140);
        }}
        options={state.map((t, i) => ({ value: t.value, 'aria-label': t.name, label: <><Copy className="kit-tab" from={links()[i]} seen={t.html} />{i === 0 && caret ? CARET : null}</> }))} />
      {caret && createPortal(<Dropdown trigger={caret} host={menuHost} anchor={home} hoverRoot={host} hoverOn={(t) => !!t.closest('[role="radio"]') && t.closest('[role="radio"]') === home()} />, menuHost, 'navmenu')}
    </>
  );
}

function Dropdown({ trigger, host, anchor, hoverRoot, hoverOn }: { trigger: HTMLElement; host: HTMLElement; anchor?: () => HTMLElement | null; hoverRoot?: HTMLElement; hoverOn?: (target: Element) => boolean }) {
  const menu = document.getElementById(trigger.getAttribute('aria-controls') ?? '') as HTMLElement;
  const rows = () => [...menu.querySelectorAll<HTMLElement>('.ab-item, .menu-item, .menu-link, .menu-sep, hr, .acct-head, .acct-label, .acct-item, .acct-seg, .s-lang-opt')];
  const face = useRead(() => ({ html: trigger.innerHTML, name: trigger.getAttribute('aria-label') ?? undefined }), [trigger]);
  // the theme choice stays one row, side by side
  const themes = useRead(() => [...menu.querySelectorAll<HTMLElement>('.acct-seg [role="radio"]')].map((el) => ({ html: el.innerHTML, on: el.getAttribute('aria-checked') === 'true' })), [menu]);
  const theme = (i: number) => [...menu.querySelectorAll<HTMLElement>('.acct-seg [role="radio"]')][i];
  const list = useRead(() => rows().map((el) => ({
    line: el.matches('hr, .menu-sep'), head: el.matches('.acct-head, .acct-label'), seg: el.matches('.acct-seg'), html: el.innerHTML, hidden: el.hidden, red: el.matches('.album-remove'),
    on: el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-current') === 'page' || el.getAttribute('aria-selected') === 'true',
  })), [menu]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [themeGlide, setThemeGlide] = useState<string | null>(null);
  const hoveredAt = useRef(0);
  // the Home dropdown also opens on hover, as it always has
  const split = hoverRoot ?? trigger.closest<HTMLElement>('.nav-split');
  const over = trigger.matches(OVERLAID);
  useCut(over ? null : host);
  const enter = () => { clearTimeout(timer.current); setOpen((o) => { if (!o) hoveredAt.current = performance.now(); return true; }); };
  const leave = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(false), 260); };
  useEffect(() => {
    if (!split) return;
    // (the open list sits inside the tab bar's own element, so moving over its entries must keep it open, not count as leaving Home)
    // a button held down means the lens is being slid along the bar: no menu then, and one already open shuts at once;
    // pointing at another section shuts it at once too, so that section can be chosen straight away
    const shut = () => { clearTimeout(timer.current); setOpen(false); };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const t = e.target as Element;
      if (e.buttons) { shut(); return; }
      if (!hoverOn || t.closest('[data-glass-popup]') || hoverOn(t)) enter();
      else if (t.closest('[role="radio"]')) shut();
      else leave();
    };
    const out = (e: PointerEvent) => { if (e.pointerType === 'mouse') leave(); };
    const down = (e: PointerEvent) => { const t = e.target as Element; if (!t.closest('[data-glass-popup]')) shut(); };
    split.addEventListener(hoverOn ? 'pointerover' : 'pointerenter', over as EventListener);
    split.addEventListener('pointerleave', out);
    if (hoverOn) split.addEventListener('pointerdown', down, true);
    return () => { split.removeEventListener(hoverOn ? 'pointerover' : 'pointerenter', over as EventListener); split.removeEventListener('pointerleave', out); split.removeEventListener('pointerdown', down, true); clearTimeout(timer.current); };
  }, [split]);
  // a header menu: the original's arrow turns as before, and the menu shuts when the page moves the header away
  useEffect(() => {
    if (!over) return;
    const place = () => {
      const s = host.style, seen = anchor?.();
      if (seen && host.offsetParent) {
        // following something drawn elsewhere (a tab): its box, measured from the holder's corner
        const a = seen.getBoundingClientRect(), o = host.offsetParent.getBoundingClientRect();
        s.left = `${a.left - o.left}px`; s.top = `${a.top - o.top}px`; s.width = `${a.width}px`; s.height = `${a.height}px`;
        cutAt(s, a.width, a.height);
        return;
      }
      s.left = `${trigger.offsetLeft}px`; s.top = `${trigger.offsetTop}px`;
      s.width = `${trigger.offsetWidth}px`; s.height = `${trigger.offsetHeight}px`;
      cutAt(s, trigger.offsetWidth, trigger.offsetHeight);
    };
    place();
    const again = setInterval(place, 300);
    const shut = () => setOpen(false);
    addEventListener('scroll', shut, { passive: true });
    return () => { clearInterval(again); removeEventListener('scroll', shut); };
  }, [over, trigger, host]);
  useEffect(() => { if (over) trigger.setAttribute('aria-expanded', String(open)); }, [over, trigger, open]);
  // A button with words on it (the language) gets a list as wide as itself; the round ones keep a list wide enough to
  // read. A long list is only as tall as the room above or below its button, so it never runs off the screen
  const wide = !trigger.matches('.nav-caret, .acct-btn');
  const at = (anchor?.() ?? trigger).getBoundingClientRect();
  const room = Math.max(160, Math.min(336, Math.max(at.top, innerHeight - at.bottom) - 32));
  return (
    <GlassDropdownMenu modal={false} tempo={split ? 'quick' : 'default'} open={open}
      onOpenChange={(next) => {
        // a click just after hovering opened it keeps it open
        if (!next && split && performance.now() - hoveredAt.current < 500) return;
        setOpen(next);
      }}>
      <GlassDropdownMenuTrigger aria-label={face.name} className="kit-trigger">
        <Copy className="kit-face" from={trigger} seen={face.html} />
      </GlassDropdownMenuTrigger>
      <GlassDropdownMenuContent className="kit-menu" style={wide ? { width: Math.max(trigger.offsetWidth, list.length > 8 ? 304 : 0), minWidth: 0 } : undefined} align={trigger.id === 'abSortBtn' ? 'start' : trigger.matches('.nav-caret') ? 'center' : 'end'}
        {...(split ? { onPointerEnter: enter, onPointerLeave: leave } : null)}>
        <Scroll on={list.length > 8} height={room}>
        {list.map((row, i) => row.hidden ? null : row.line ? <GlassDropdownMenuSeparator key={i} /> : row.seg ? (
          <div key={i} className="kit-themes" data-glass-item="">
            <GlassTabs aria-label="Appearance" size="md" className="kit-track" highlightClassName="kit-pill" value={themeGlide ?? String(themes.findIndex((t) => t.on))} onValueChange={(n) => { setThemeGlide(n); afterLens(document.activeElement?.closest('.kit-track'), () => { theme(Number(n))?.click(); setThemeGlide(null); }); }}
              options={themes.map((t, n) => ({ value: String(n), label: <Copy className="kit-theme" from={theme(n)} seen={t.html} /> }))} />
          </div>
        ) : row.head ? (
          <div key={i} className="kit-head" data-glass-item=""><Copy className="kit-row" from={rows()[i]} seen={row.html} /></div>
        ) : (
          <GlassDropdownMenuItem key={i} destructive={row.red} onSelect={() => { setOpen(false); rows()[i]?.click(); }}>
            <Copy className="kit-row" data-on={row.on ? '' : undefined} from={rows()[i]} seen={row.html} />
          </GlassDropdownMenuItem>
        ))}
        </Scroll>
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  );
}

const ALBUM_ICON = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m3 16 5-4 4 3 3-2 6 5" /></svg>;

type Found = { value: string; label: string; description: string; keywords: string[]; icon: ReactNode };

/** The albums on the page, for the list under the search field */
const albumsShown = (): Found[] => [...document.querySelectorAll<HTMLElement>('article.album:not([hidden])')].map((a) => {
  const name = a.querySelector('.name')?.textContent?.trim() ?? '', when = a.querySelector('.when')?.textContent?.trim() ?? '';
  const cover = a.querySelector('.cover img')?.getAttribute('src');
  return { value: a.dataset.id ?? name, label: name, description: when, keywords: [when], icon: cover ? <span className="kit-thumb" style={{ backgroundImage: `url(${JSON.stringify(cover)})` }} /> : ALBUM_ICON };
});

function Finder({ input, host }: { input: HTMLInputElement; host: HTMLElement }) {
  const [items, setItems] = useState(albumsShown);
  const [round, setRound] = useState(0);
  useEffect(() => {
    // the list is taken while the field is empty: typing filters the page itself, which would shorten it
    const take = () => { if (!input.value) setItems(albumsShown()); };
    host.addEventListener('focusin', take);
    // "Clear search" empties the original: start the field afresh
    const cleared = (e: Event) => { if ((e.target as Element).closest?.('#clearSearch')) setRound((n) => n + 1); };
    document.addEventListener('click', cleared);
    return () => { host.removeEventListener('focusin', take); document.removeEventListener('click', cleared); };
  }, [input, host]);
  const type = (query: string) => {
    if (input.value === query) return;
    input.value = query;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  return (
    <GlassSearch key={round} label={input.getAttribute('aria-label') ?? 'Search'} placeholder="Search albums"
      layers={[{ value: 'albums', label: 'Albums', icon: ALBUM_ICON, items }]} layersAfter={2147483647} empty="No albums match" tint={0.3} blur={8}
      onQueryChange={type}
      onAction={(item) => { document.querySelector<HTMLElement>(`article.album[data-id="${CSS.escape(item.value)}"] .album-hit`)?.click(); }} />
  );
}

/** A value the page's scripts also set: looked at again now and then */
function useValue<T>(input: HTMLInputElement, read: () => T) {
  const [state, setState] = useState(read);
  useEffect(() => {
    const last = { key: '' };
    const sync = () => { const now = read(), key = JSON.stringify(now); if (key !== last.key) { last.key = key; setState(now); } };
    input.addEventListener('change', sync);
    input.addEventListener('input', sync);
    const again = setInterval(sync, 300);
    sync();
    return () => { input.removeEventListener('change', sync); input.removeEventListener('input', sync); clearInterval(again); };
  }, [input]);
  return state;
}

/** A button's live glass: drawn only while the button is awake */
function Live({ id, store, children }: { id: number; store: { has: (id: number) => boolean; watch: (id: number) => (f: () => void) => () => void }; children: ReactNode }) {
  const subscribe = useMemo(() => store.watch(id), [id, store]);
  const on = useSyncExternalStore(subscribe, () => store.has(id), () => false);
  return on ? <>{children}</> : null;
}

/** Where the button ends, and where its middle is, measured on the open list's glass (which starts 28px before the
 *  button): liquid.css draws nothing of that glass above the first, and closes it towards the two */
const cutAt = (s: CSSStyleDeclaration, width: number, height: number) => {
  s.setProperty('--kit-cut', `${height + 28}px`);
  s.setProperty('--kit-half', `${width / 2 + 28}px`);
};

/** The same for a trigger that is seen: its height is read as it is about to open (a piece in a closed window has none) */
function useCut(host: HTMLElement | null) {
  useEffect(() => {
    if (!host) return;
    const set = () => { if (host.offsetHeight) cutAt(host.style, host.offsetWidth, host.offsetHeight); };
    host.addEventListener('pointerdown', set, true);
    host.addEventListener('keydown', set, true);
    return () => { host.removeEventListener('pointerdown', set, true); host.removeEventListener('keydown', set, true); };
  }, [host]);
}

/** Keeps a piece exactly over the button it works for */
function useOver(host: HTMLElement, button: HTMLElement) {
  useLayoutEffect(() => {
    const place = () => {
      const s = host.style;
      s.left = `${button.offsetLeft}px`; s.top = `${button.offsetTop}px`;
      s.width = `${button.offsetWidth}px`; s.height = `${button.offsetHeight}px`;
      cutAt(s, button.offsetWidth, button.offsetHeight);
      s.display = button.offsetWidth ? '' : 'none';
    };
    place();
    const again = setInterval(place, 300);
    const pass = (e: PointerEvent) => button.dispatchEvent(new PointerEvent(e.type, { pointerType: e.pointerType }));
    host.addEventListener('pointerenter', pass);
    host.addEventListener('pointerleave', pass);
    return () => { clearInterval(again); host.removeEventListener('pointerenter', pass); host.removeEventListener('pointerleave', pass); };
  }, [host, button]);
}

/** The library's Select shows only what is chosen: a screen reader is also told what the choice is about */
function useName(host: HTMLElement, name: () => string) {
  useEffect(() => { const set = name().trim(); if (set) host.querySelector('[data-slot="select-trigger"]')?.setAttribute('aria-label', set); });
}

/** Sort and Added by: the library's Select, choosing through the original list */
function Pick({ trigger, host }: { trigger: HTMLElement; host: HTMLElement }) {
  useOver(host, trigger);
  const menu = document.getElementById(trigger.getAttribute('aria-controls') ?? '') as HTMLElement;
  const items = () => [...menu.querySelectorAll<HTMLElement>('.ab-item')];
  const state = useRead(() => items().map((el, i) => ({ value: String(i), label: (el.textContent ?? '').trim(), on: el.getAttribute('aria-checked') === 'true' })), [menu]);
  useName(host, () => `${menu.getAttribute('aria-label') ?? ''}: ${state.find((o) => o.on)?.label ?? ''}`);
  return (
    <GlassSelect label="" tempo="default" className="kit-select" options={state.map(({ value, label }) => ({ value, label }))} value={state.find((o) => o.on)?.value ?? null}
      onValueChange={(v) => { if (v !== null) items()[Number(v)]?.click(); }} />
  );
}

/** The album's "..." menu */
function More({ trigger, host }: { trigger: HTMLElement; host: HTMLElement }) {
  useOver(host, trigger);
  const menu = document.getElementById(trigger.getAttribute('aria-controls') ?? '') as HTMLElement;
  const rows = () => [...menu.querySelectorAll<HTMLElement>('.ab-item, hr')];
  const list = useRead(() => rows().map((el) => ({ line: el.matches('hr'), html: el.innerHTML, hidden: el.hidden, red: el.matches('.album-remove') })), [menu]);
  return (
    <GlassMenu modal={false} tempo="default">
      <GlassMenuTrigger className="w-12 px-0" aria-label={trigger.getAttribute('aria-label') ?? 'More options'}><Copy className="kit-face" from={trigger} seen={trigger.innerHTML} /></GlassMenuTrigger>
      <GlassMenuContent align="end" side="bottom" className="kit-menu">
        {list.map((row, i) => row.hidden ? null : row.line ? <GlassMenuSeparator key={i} /> : (
          <GlassMenuItem key={i} destructive={row.red} onSelect={() => rows()[i]?.click()}><Copy className="kit-row" from={rows()[i]} seen={row.html} /></GlassMenuItem>
        ))}
      </GlassMenuContent>
    </GlassMenu>
  );
}

/** Ordinary typing: the library's Input, writing into the original field */
function Field({ original, dark }: { original: HTMLInputElement; dark: boolean }) {
  const read = () => ({ value: original.value, type: original.type, placeholder: original.placeholder, off: original.disabled, invalid: original.getAttribute('aria-invalid') === 'true', said: original.getAttribute('aria-describedby') || '', hidden: !!original.hidden });
  const state = useValue(original, read);
  const [typed, setTyped] = useState(state.value);
  useEffect(() => setTyped(original.value), [state.value]);
  const ref = useRef<HTMLDivElement>(null);
  // a script that focuses the original means the field you can see
  useEffect(() => {
    const over = () => ref.current?.querySelector('input')?.focus();
    original.addEventListener('focus', over);
    return () => original.removeEventListener('focus', over);
  }, [original]);
  const name = original.getAttribute('aria-label') || original.closest('label')?.querySelector('span')?.textContent?.trim() || original.placeholder || original.name;
  const take = (text: string) => {
    setTyped(text);
    if (original.value === text) return;
    original.value = text;
    original.dispatchEvent(new Event('input', { bubbles: true }));
  };
  // The text is kept on its way in (capture), before the library's own listeners hear it: between those, React may redraw
  // the field, and with the old text still in `typed` that emptied a name filled in just as the window opened
  return (
    <div ref={ref} hidden={state.hidden} onInputCapture={(e) => take((e.target as HTMLInputElement).value)}>
      <GlassInput size="lg" material="clear" tint={dark ? 0.6 : original.closest(WINDOWS) ? 0.9 : 0.26} blur={24} optics={!dark && original.closest(WINDOWS) ? { shadow: 0.4, shadowSoftness: 2.2 } : undefined} className="w-full" clearable={!original.dataset.eye && state.type !== 'password'} aria-label={name} aria-invalid={state.invalid || undefined} aria-describedby={state.said || undefined}
        type={state.type} placeholder={state.placeholder} disabled={state.off} autoComplete={original.getAttribute('autocomplete-was') || 'off'}
        inputMode={(original.inputMode || undefined) as never} maxLength={original.maxLength > 0 ? original.maxLength : undefined} value={typed}
        onValueChange={(v: unknown) => take(String(v ?? ''))}
        onBlur={() => original.dispatchEvent(new Event('change', { bubbles: true }))}
        onKeyDown={(e) => {
          const copy = new KeyboardEvent('keydown', { key: e.key, code: e.code, shiftKey: e.shiftKey, bubbles: true, cancelable: true });
          if (!original.dispatchEvent(copy)) e.preventDefault();
        }} />
    </div>
  );
}

/** Looking somewhere else on Social: the library's Search, fed by the page's own place suggestions */
function Places({ input }: { input: HTMLInputElement }) {
  const list = () => [...(document.getElementById('evSuggest')?.querySelectorAll<HTMLElement>('li[data-i]') ?? [])];
  const pin = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>;
  // The page's search (page-scripts/events.js) says how each one went: searching, results, none, or error (it gives up
  // after 5 seconds). The list waits for that answer, rather than reading whatever was there after a second, and says
  // what happened: the places, "No places match", or that the search didn't answer, with Try again
  type Said = { q: string; state: 'searching' | 'results' | 'none' | 'error'; count: number };
  const [said, setSaid] = useState<Said | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = (e: Event) => setSaid((e as CustomEvent<Said>).detail);
    input.addEventListener('momento:places', on);
    return () => input.removeEventListener('momento:places', on);
  }, [input]);
  const search = (query: string, signal: AbortSignal) => new Promise<{ value: string; label: string; description: string; keywords: string[] }[]>((resolve) => {
    const q = query.trim();
    const rows = () => list().map((li) => ({
      value: li.dataset.i ?? '', label: li.querySelector('b')?.textContent ?? li.textContent ?? '', description: (li.textContent ?? '').replace(li.querySelector('b')?.textContent ?? '', '').trim(), keywords: [query],
    }));
    const finish = (found: ReturnType<typeof rows>) => { input.removeEventListener('momento:places', heard); signal.removeEventListener('abort', stop); resolve(found); };
    const heard = (e: Event) => { const d = (e as CustomEvent<Said>).detail; if (d.q === q && d.state !== 'searching') finish(d.state === 'results' ? rows() : []); };
    const stop = () => finish([]);
    input.addEventListener('momento:places', heard);
    signal.addEventListener('abort', stop);
    input.value = query;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (q.length < 2) finish([]);
  });
  // Try again: the same words are searched once more (the field is nudged, so the search box asks again)
  const retry = () => {
    const field = box.current?.querySelector('input');
    if (!field) return;
    const words = field.value, set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    set?.call(field, words + '.'); field.dispatchEvent(new Event('input', { bubbles: true }));
    setTimeout(() => { set?.call(field, words); field.dispatchEvent(new Event('input', { bubbles: true })); field.focus(); }, 30);
  };
  const empty = said?.state === 'error'
    ? <span className="kit-places-note">Couldn’t search places right now. <button type="button" className="ev-link" onPointerDown={(e) => e.preventDefault()} onClick={retry}>Try again</button></span>
    : said?.q ? `No places match “${said.q}”` : 'No places match';
  const heardNow = !said ? '' : said.state === 'searching' ? 'Searching…' : said.state === 'results' ? (said.count === 1 ? '1 place found' : `${said.count} places found`) : said.state === 'none' ? `No places match “${said.q}”` : 'Couldn’t search places right now.';
  return (
    <div ref={box}>
      <GlassSearch label={input.getAttribute('aria-label') ?? 'Search a town or place'} placeholder={input.placeholder} layers={[{ value: 'places', label: 'Places', icon: pin, search }]} layersAfter={2147483647} tint={0.3} className="w-full" empty={empty}
        onAction={(item) => { list().find((li) => li.dataset.i === item.value)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }} />
      <p className="ev-search-status" role="status" aria-live="polite">{heardNow}</p>
    </div>
  );
}

function Toggle({ original, host, dark }: { original: HTMLButtonElement; host: HTMLElement; dark: boolean }) {
  const state = useRead(() => ({ on: original.getAttribute('aria-checked') === 'true', off: original.disabled, hidden: original.hidden }), [original]);
  // a settings row toggles when clicked anywhere: a click on the glass switch must not count a second time
  useEffect(() => {
    const stop = (e: Event) => e.stopPropagation();
    host.addEventListener('click', stop);
    return () => host.removeEventListener('click', stop);
  }, [host]);
  // the library's switch takes its name from the original one
  useEffect(() => {
    const labelled = original.getAttribute('aria-labelledby');
    const name = original.getAttribute('aria-label') || (labelled && document.getElementById(labelled)?.textContent) || '';
    host.querySelector('[role="switch"]')?.setAttribute('aria-label', name);
    host.hidden = state.hidden;
  });
  return (
    <Switch checked={state.on} disabled={state.off} label="" size="md" theme={(dark ? 'dark' : 'light') as never} color={dark ? '#3fbfa8' : '#2fae9a'}
      onChange={(next) => { if (next !== (original.getAttribute('aria-checked') === 'true')) original.click(); }} />
  );
}

function Picker({ original, host }: { original: HTMLSelectElement; host: HTMLElement }) {
  useCut(host);
  const read = () => ({
    value: original.value,
    off: original.disabled,
    options: [...original.options].map((o) => ({ value: o.value, label: o.textContent ?? '', disabled: o.disabled })),
  });
  const [state, setState] = useState(read);
  const last = useRef('');
  useEffect(() => {
    const sync = () => { const now = read(), key = JSON.stringify(now); if (key !== last.current) { last.current = key; setState(now); } };
    const seen = new MutationObserver(sync);
    seen.observe(original, { subtree: true, childList: true, attributes: true });
    original.addEventListener('change', sync);
    // a script that sets .value says nothing: look again now and then while the picker is on screen
    const again = setInterval(sync, 400);
    sync();
    return () => { seen.disconnect(); original.removeEventListener('change', sync); clearInterval(again); };
  }, [original]);
  useName(host, () => {
    const by = original.getAttribute('aria-labelledby'), said = original.getAttribute('aria-label') ?? (by ? document.getElementById(by)?.textContent : original.labels?.[0]?.textContent) ?? '';
    return `${said.trim()}: ${state.options.find((o) => o.value === state.value)?.label ?? ''}`;
  });
  return (
    <GlassSelect label="" tempo="default" className="kit-select" options={state.options} value={state.value} disabled={state.off}
      onValueChange={(next) => {
        if (next === null || next === original.value) return;
        original.value = next;
        original.dispatchEvent(new Event('input', { bubbles: true }));
        original.dispatchEvent(new Event('change', { bubbles: true }));
        setState(read());
      }} />
  );
}

// The page's own code rewrites the contents of some buttons (Next / Create event, counters) and moves nodes React put there.
// When React later takes its glass out, the node is no longer where it left it, and "removeChild: not a child" took the whole
// page down. Taking a node out of a place it is no longer in, or placing before one that has moved, is now simply skipped.
// While the page scrolls, every piece of clear glass on screen is repainted on every scroll step (a GL draw and a copy of the
// page behind it, for each). Glass that goes by with the page needs none of that between steps, so the library's own scroll
// listeners (the only ones added with both `capture` and `passive`) run about 6 times a second, and once more when it stops
if (typeof window !== 'undefined' && !(window as unknown as { __scrollEase?: boolean }).__scrollEase) {
  (window as unknown as { __scrollEase?: boolean }).__scrollEase = true;
  const add = window.addEventListener, remove = window.removeEventListener, eased = new WeakMap<object, EventListener>();
  window.addEventListener = function (this: Window, type: string, fn: unknown, opts?: unknown) {
    const o = opts as { capture?: boolean; passive?: boolean } | undefined;
    if (type === 'scroll' && typeof fn === 'function' && o && typeof o === 'object' && o.capture && o.passive) {
      let last = 0, timer: ReturnType<typeof setTimeout> | undefined, seen: Event;
      const slow: EventListener = (e) => {
        seen = e;
        const wait = (document.documentElement.classList.contains('perf-lite') ? 350 : 160) - (performance.now() - last);
        if (wait <= 0) { clearTimeout(timer); timer = undefined; last = performance.now(); (fn as EventListener).call(this, e); }
        else if (timer === undefined) timer = setTimeout(() => { timer = undefined; last = performance.now(); (fn as EventListener).call(this, seen); }, wait + 4);
      };
      eased.set(fn as object, slow);
      return add.call(this, type, slow, o);
    }
    return add.call(this, type, fn as EventListener, opts as boolean);
  } as typeof window.addEventListener;
  window.removeEventListener = function (this: Window, type: string, fn: unknown, opts?: unknown) {
    return remove.call(this, type, ((typeof fn === 'function' && eased.get(fn as object)) || fn) as EventListener, opts as boolean);
  } as typeof window.removeEventListener;
}
if (typeof window !== 'undefined' && !(window as unknown as { __domGuard?: boolean }).__domGuard) {
  (window as unknown as { __domGuard?: boolean }).__domGuard = true;
  const remove = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T { return child.parentNode === this ? remove.call(this, child) as T : child; };
  const insert = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, before: Node | null): T { return before && before.parentNode !== this ? node : insert.call(this, node, before) as T; };
}

// Neighbouring buttons stay separate: melted together they showed as bumps on their edges
COHESION.on = false;
// Labels and icons that change play quickly; every list and menu (selects, the "..." menu, the account and language menus) opens
// at the library's full tempo (tempo="default" on each): it swells out of its button, holds on by a neck that thins and snaps
setGlassTempo('quick');
// Every button answers the pointer the same way: a liquid swell with one soft bounce (the library's own bounces more)
Object.assign(SPRINGS.hoverX, { omega: 16, zeta: 0.55 });
Object.assign(SPRINGS.hoverY, { omega: 13, zeta: 0.5 });

/** `cardsOnly`: phones and tablets: the tab bars, the main navigation and buttons (alive only under the finger) get the library's glass */
export default function GlassKit({ cardsOnly = false }: { cardsOnly?: boolean }) {
  const mounts = useRef<Mount[]>([]);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [dark, setDark] = useState(false);
  // lite (assets/api.js): the header's buttons wake only under the pointer, like the rest
  const [lite, setLite] = useState(() => typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite'));
  useEffect(() => { const on = () => setLite(true); addEventListener('momento:lite', on); return () => removeEventListener('momento:lite', on); }, []);
  // The soft wash that fades in behind the header once the page is scrolled was the header's ::before, which the library's
  // copy of the page cannot see: the bell, the profile and the navigation kept the bare water's colour (orange in one corner)
  // on a mint strip. It is a real layer now, right above the water (liquid.css, #veil), and the glass copies it with the water
  useEffect(() => {
    const header = document.querySelector<HTMLElement>('body > .header');
    const bg = document.getElementById('bg');
    if (!header || !bg) return;
    const veil = document.getElementById('veil') ?? Object.assign(document.createElement('div'), { id: 'veil', className: 'veil' });
    veil.setAttribute('aria-hidden', 'true');
    if (!veil.isConnected) bg.after(veil);
    document.documentElement.classList.add('has-veil');
    const look = () => { for (const h of header.querySelectorAll<HTMLElement>('[data-glass-host][data-glass-ready]')) h.dispatchEvent(new Event('glass-measure')); };
    let fade = 0;
    const sync = () => {
      const on = header.classList.contains('is-veiled');
      if (veil.classList.contains('on') === on) return;
      veil.classList.toggle('on', on);
      // the glass looks again as the wash fades, and once it has
      clearTimeout(fade); look(); fade = window.setTimeout(look, 430);
    };
    const size = () => { veil.style.height = `${Math.round(header.getBoundingClientRect().height + 40)}px`; };
    size(); sync();
    const watch = new MutationObserver(sync);
    watch.observe(header, { attributes: true, attributeFilter: ['class'] });
    const ro = new ResizeObserver(size);
    ro.observe(header);
    return () => { watch.disconnect(); ro.disconnect(); clearTimeout(fade); };
  }, []);
  // The library's glass holds a copy of what is behind it and takes a new one only when something about it changes. The water
  // behind the page drifts all the time, so glass that stays on screen (the header's bell, profile and navigation, a tab bar,
  // a button that is awake) kept the colour the water had when it was drawn: orange over water that had long turned blue.
  // Every half second (a second in lite) each piece in view is asked to look again; not while the page scrolls, when the
  // library repaints by itself, and not in a hidden tab
  useEffect(() => {
    let scrolling = 0, timer = 0, settled = false;
    const onScroll = () => { clearTimeout(scrolling); scrolling = window.setTimeout(() => { scrolling = 0; }, 200); };
    addEventListener('scroll', onScroll, { passive: true });
    const look = () => {
      timer = window.setTimeout(look, document.documentElement.classList.contains('perf-lite') ? 1000 : 500);
      const still = document.documentElement.classList.contains('water-still');
      if (!still) settled = false;
      // (still: the water doesn't drift, so there is nothing new to copy: once the still water is drawn, every piece looks one last
      // time, so a copy taken later by anything (a field being focused, a screenshot) is the same picture and nothing seems to move)
      // (nor while a bar's lens glides to a new choice: redrawing every piece then made it stutter, MOM-088)
      if (document.hidden || scrolling || document.querySelector('[data-glass-traveling]') || (still && settled) || !document.getElementById('bg')?.classList.contains('is-drawn')) return;
      if (still) settled = true;
      const vh = innerHeight, vw = innerWidth;
      for (const host of document.querySelectorAll<HTMLElement>('[data-glass-host][data-glass-ready]')) {
        if (host.closest('dialog[open], [data-glass-popup]')) continue;
        const r = host.getBoundingClientRect();
        if (r.width && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw) host.dispatchEvent(new Event('glass-measure'));
      }
    };
    timer = window.setTimeout(look, 500);
    return () => { clearTimeout(timer); clearTimeout(scrolling); removeEventListener('scroll', onScroll); };
  }, []);
  // Buttons rest as light glass-styled elements (liquid.css) and become the library's liquid glass while they are pointed
  // at, pressed or focused, and for a moment after. Each piece of live glass is redrawn on every frame of a scroll, and
  // twenty or thirty of them made scrolling stutter
  const awakeStore = useMemo(() => {
    const on = new Set<number>(), watchers = new Map<number, Set<() => void>>();
    return {
      has: (id: number) => on.has(id),
      // only the one button that woke or fell asleep is drawn again, not every piece on the page
      set: (id: number, wake: boolean) => { if (wake) on.add(id); else on.delete(id); watchers.get(id)?.forEach((f) => f()); },
      watch: (id: number) => (f: () => void) => { const set = watchers.get(id) ?? new Set(); set.add(f); watchers.set(id, set); return () => { set.delete(f); }; },
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const theme = () => setDark(root.dataset.theme === 'dark');
    theme();
    const themed = new MutationObserver(theme);
    themed.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    let next = 0, queued = 0, waiting = 0, scrolled = 0, madeAt = 0, started = false;
    const known = new WeakSet<Element>();
    const sleepers = new Map<number, number>();
    const byEl = () => new Map(mounts.current.filter((m) => m.kind === 'button').map((m) => [m.el, m]));
    const wake = (el: Element | null) => {
      const m = el && byEl().get(el as HTMLElement);
      if (!m || m.trigger && !m.el.matches('.acct-btn')) return;
      window.clearTimeout(sleepers.get(m.id));
      sleepers.delete(m.id);
      if (awakeStore.has(m.id)) return;
      awakeStore.set(m.id, true);
      // already under the pointer when the glass arrived: it swells as if it had just been entered
      let frames = 0;
      const enter = () => {
        if (!m.el.hasAttribute('data-glass-ready') && frames++ < 30) { requestAnimationFrame(enter); return; }
        if (m.el.matches(':hover')) m.el.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
      };
      requestAnimationFrame(enter);
    };
    const sleepSoon = (el: Element | null) => {
      const m = el && byEl().get(el as HTMLElement);
      if (!m || !awakeStore.has(m.id)) return;
      window.clearTimeout(sleepers.get(m.id));
      sleepers.set(m.id, window.setTimeout(() => {
        if (m.el.matches(':hover, :focus-visible, :active') || (m.el.matches('.acct-btn') && m.el.closest('.acct')?.matches(':hover'))) { sleepSoon(m.el); return; }
        awakeStore.set(m.id, false); sleepers.delete(m.id);
      }, 900));
    };
    const nearest = (t: EventTarget | null) => { const e = t instanceof Element ? t : null; return e?.closest('[data-kit="clear"]') ?? e?.closest('.acct')?.querySelector('.acct-btn') ?? null; };
    const over = (e: Event) => wake(nearest(e.target));
    const out = (e: Event) => sleepSoon(nearest(e.target));
    // A click on a dropdown's label (Share with) opened the browser's own list of the hidden original select, over the glass one:
    // it only moves focus to the glass button now, as a label does for any field
    const labelClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t || t.closest('glass-select')) return;
      const label = t.closest('label');
      if (!label || !label.querySelector('select[data-kit="select"]')) return;
      e.preventDefault();
      label.querySelector<HTMLElement>('glass-select [role="combobox"], glass-select button')?.focus();
    };
    document.addEventListener('click', labelClick, true);
    // the teal a form's dropdown button is lifted to (liquid.css): colours only, so the glass keeps its own shape and transparency
    if (!document.getElementById('kit-teal-filter')) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.id = 'kit-teal-filter'; svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true'); svg.style.position = 'absolute';
      svg.innerHTML = '<filter id="kit-teal" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncR type="linear" slope=".8" intercept=".11"/><feFuncG type="linear" slope=".8" intercept=".32"/><feFuncB type="linear" slope=".8" intercept=".38"/></feComponentTransfer></filter>';
      document.body.appendChild(svg);
    }
    document.addEventListener('pointerover', over, { capture: true, passive: true });
    document.addEventListener('pointerdown', over, { capture: true, passive: true });
    document.addEventListener('focusin', over, { capture: true, passive: true });
    document.addEventListener('pointerout', out, { capture: true, passive: true });
    document.addEventListener('focusout', out, { capture: true, passive: true });
    const due = new Set<HTMLElement>();
    const scrolling = () => { scrolled = performance.now(); };
    document.addEventListener('scroll', scrolling, { capture: true, passive: true });
    // New glass is made between scrolls, not during one: setting a piece up mid-scroll showed as a stutter
    const make = () => {
      waiting = 0;
      if (performance.now() - scrolled < 90 && performance.now() - madeAt < 250) { waiting = window.setTimeout(make, 90); return; }
      madeAt = performance.now();
      let added = false;
      const started = performance.now();
      for (const el of due) {
        // a window opening brings a dozen pieces at once: a few frames' worth at a time, so none of them is long
        if (added && performance.now() - started > 4) { waiting = window.setTimeout(make, 40); break; }
        due.delete(el);
        const kind = el.isConnected && el.offsetWidth >= 8 && el.offsetHeight >= 8 ? kindOf(el) : null;
        if (!kind) { if (el.isConnected) near.observe(el); continue; }
        near.unobserve(el);
        mounts.current = [...mounts.current, prepare(el, kind, next++)];
        if (el.matches('.acct-btn, #langBtn, #abSortBtn, #abWhoBtn, #abMore')) mounts.current = [...mounts.current, prepare(el, 'button', next++)];
        added = true;
      }
      if (added) redraw();
    };
    // glass is made when a control first comes on screen, so a long page costs nothing for what is never seen
    const near = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        if (!entry.isIntersecting || el.offsetWidth < 8 || el.offsetHeight < 8) continue;
        near.unobserve(el);
        due.add(el);
      }
      if (due.size && !waiting) make();
    }, { rootMargin: '2400px 0px' });   // (made well before they scroll into view: making glass is what stuttered the first scroll; glass out of view is never drawn)
    const scan = () => {
      queued = 0;
      // phones and tablets: the library's tab bars and main navigation (their lens draws only while it moves), and buttons whose
      // glass comes alive only under the finger, as under the pointer on a computer; cards and bars are the site's own glass
      // (on phones the header's bell and profile keep their own look: their glass came out as a smeared half pill, and the
      // profile button opens the phone's own menu)
      for (const el of document.querySelectorAll(cardsOnly ? `${TABS}, .header .nav, ${BUTTONS}` : EVERY)) if (!known.has(el) && !(cardsOnly && el.matches('.header :is(.inbox-btn, .acct-btn, .nl-login, .auth-out .btn)')) && kindOf(el)) { known.add(el); near.observe(el); }
      const alive = mounts.current.filter((m) => m.el.isConnected);
      if (alive.length !== mounts.current.length) {
        for (const m of mounts.current) if (!m.el.isConnected && m.host !== m.el) m.host.remove();
        mounts.current = alive;
        redraw();
      }
    };
    // While a window is open, glass inside it copies the backdrop and the window only: the page behind would otherwise
    // smear through what is typed
    const behind = () => {
      const open = !!document.querySelector('dialog[open]');
      for (const el of document.body.children) if (el.tagName !== 'DIALOG' && !el.querySelector('dialog[open]')) el.toggleAttribute('data-glass-skip', open);
    };
    const windows = new MutationObserver(behind);
    windows.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
    // A window that fits doesn't scroll. The glass of its buttons is drawn on canvases that reach a few pixels past them, and past the
    // window's foot, and a window that scrolls counted that as more to scroll to (the card moved under the wheel, with nothing there).
    // Each open window's real height (canvases set aside) is compared with its room: it scrolls only when its words don't fit (report 3)
    const watched = new WeakSet<Element>();
    const fit = (card: HTMLElement) => {
      if (getComputedStyle(card).overflowY === 'hidden' && card.dataset.fit === undefined) return;   // not one that scrolls
      const canvases = [...card.querySelectorAll<HTMLElement>('canvas')];
      canvases.forEach((c) => { c.style.display = 'none'; });
      const need = card.scrollHeight;
      canvases.forEach((c) => { c.style.display = ''; });
      card.dataset.fit = need <= card.clientHeight + 1 ? '1' : '';
    };
    const fitWindows = () => {
      for (const card of document.querySelectorAll<HTMLElement>('dialog[open] :is(.acct-card, .auth-scroll, .vgate-card)')) {
        if (!watched.has(card)) { watched.add(card); new ResizeObserver(() => fit(card)).observe(card); }
        fit(card);
      }
    };
    // Create an album, with a mouse: the window never scrolls. If its words don't fit the screen's height it tightens (data-compact 1, then 2:
    // less air between the fields) until they do; only a very short window still scrolls inside (report 5)
    const watchedViews = new WeakSet<Element>();
    let compactRaf = 0;
    const compact = () => {
      cancelAnimationFrame(compactRaf);
      compactRaf = requestAnimationFrame(() => {
        const dlg = document.getElementById('mCreate') as HTMLDialogElement | null;
        if (!dlg) return;
        const views = [...dlg.querySelectorAll<HTMLElement>(':scope > .acct-card > .m-view[data-view="form"] > .m-body, :scope > .acct-card > .m-view[data-view="done"]')];
        if (!dlg.open || !matchMedia('(hover: hover) and (pointer: fine)').matches) { dlg.removeAttribute('data-compact'); return; }
        for (const v of views) if (!watchedViews.has(v)) { watchedViews.add(v); const ro = new ResizeObserver(compact); [...v.children].forEach((c) => ro.observe(c)); }
        const canvases = [...dlg.querySelectorAll<HTMLElement>('canvas')];
        canvases.forEach((c) => { c.style.display = 'none'; });
        for (const level of ['', '1', '2']) {
          if (level) dlg.setAttribute('data-compact', level); else dlg.removeAttribute('data-compact');
          if (views.every((v) => !v.offsetParent || v.scrollHeight <= v.clientHeight + 1)) break;
        }
        // (a window that fits does not scroll: the glass canvases reaching past its foot counted as more to scroll)
        for (const v of views) v.dataset.fit = v.scrollHeight <= v.clientHeight + 1 ? '1' : '';
        canvases.forEach((c) => { c.style.display = ''; });
      });
    };
    const opened = () => { setTimeout(fitWindows, 150); setTimeout(fitWindows, 700); [100, 400, 900, 1600, 2600].forEach((ms) => setTimeout(compact, ms)); };
    if (document.querySelector('dialog[open]')) { behind(); opened(); }   // a window opened before the glass had started
    new MutationObserver(opened).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
    addEventListener('resize', () => { fitWindows(); compact(); });
    // Members' photos come from the API with the login. The glass can't draw a picture from another address, so it asks for it again
    // without the login, is refused (401), and leaves it out: that second request is saved by leaving it out from the start (W-20).
    // Covers need no login and can be drawn, so they stay
    const leaveOut = (img: HTMLImageElement) => {
      let away = false;
      try { const u = new URL(img.currentSrc || img.src, location.href); away = !!img.src && /^https?:$/.test(u.protocol) && u.origin !== location.origin && !img.crossOrigin && !/\/cover\//.test(u.pathname); } catch { /* no address yet */ }
      img.toggleAttribute('data-glass-skip', away);
    };
    document.querySelectorAll('img').forEach(leaveOut);
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.target instanceof HTMLImageElement) leaveOut(m.target);
        for (const n of m.addedNodes) if (n instanceof HTMLImageElement) leaveOut(n); else if (n instanceof Element) n.querySelectorAll('img').forEach(leaveOut);
      }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'srcset'] });
    const grown = new MutationObserver(() => { if (started && !queued) queued = requestAnimationFrame(scan); });
    grown.observe(document.body, { childList: true, subtree: true });
    // after the page scripts have built their controls and dressed the buttons
    const begin = () => {
      started = true;
      if (cardsOnly) root.dataset.glassCards = ''; else root.dataset.glass = '';
      // the page was held hidden until its glass is in place (assets/api.js, kit-wait): show it once the header's bar is drawn
      const reveal = () => {
        if (!root.classList.contains('kit-wait')) return;
        if (document.querySelector('.header glass-nav [role="radio"]')) { requestAnimationFrame(() => root.classList.remove('kit-wait')); return; }
        requestAnimationFrame(reveal);
      };
      requestAnimationFrame(reveal);
      scan();
    };
    const wait = setTimeout(begin, 0);
    return () => { for (const t of sleepers.values()) clearTimeout(t); for (const [n, f] of [['pointerover', over], ['pointerdown', over], ['focusin', over], ['pointerout', out], ['focusout', out]] as const) document.removeEventListener(n, f, { capture: true }); clearTimeout(wait); clearTimeout(waiting); cancelAnimationFrame(queued); document.removeEventListener('click', labelClick, true); near.disconnect(); grown.disconnect(); windows.disconnect(); themed.disconnect(); document.removeEventListener('scroll', scrolling, { capture: true }); };
  }, []);

  // Clear everywhere: enough tint to read as glass on a flat window. Frost (blur) only where words must stay readable
  const tint = dark ? 0.15 : 0.2;
  const optics = useMemo(() => ({ borderColor: '#ffffff', borderAlpha: dark ? 0.34 : 0.9, outlineColor: '#0b2a2e', outlineAlpha: dark ? 0 : 0.14, mirror: 0, dispersion: 0, saturation: 1.35, bendDepth: 0.85, reflection: dark ? 2.2 : 1, fresnel: dark ? 2.2 : 1, rim: dark ? 1.5 : 1, rimWidth: 1.4, inner: 0.3, caustic: dark ? 2.6 : 1.4, bevel: dark ? 1.25 : 1, light: 0.8 }), [dark]);
  const mainOptics = useMemo(() => ({ ...optics, borderAlpha: dark ? 0.62 : 1, outlineAlpha: dark ? 0 : 0.22, rim: dark ? 2 : 1.4, bevel: dark ? 1.5 : 1.25 }), [optics, dark]);
  const cardOptics = useMemo(() => ({ borderColor: '#ffffff', borderAlpha: dark ? 0.24 : 0.95, outlineColor: '#0b2a2e', outlineAlpha: dark ? 0.12 : 0.08, cursorLight: true, mirror: 0, dispersion: 0, reflection: 1, saturation: 1.35, bendDepth: 0.85 }), [dark]);
  // lists and the notifications card: the same calm glass as the dropdown menus, with a thin edge (the buttons' deep bevel made a thick frame)
  const menuOptics = useMemo(() => ({ borderColor: '#ffffff', borderAlpha: dark ? 0.3 : 0.85, outlineColor: '#0b2a2e', outlineAlpha: dark ? 0 : 0.1, mirror: 0, dispersion: 0, saturation: 1.5, bendDepth: 0.45, reflection: 1.2, fresnel: 0.8, rim: 0.9, rimWidth: 1, inner: 0.2, caustic: 0.8, bevel: 0.35, light: 1 }), [dark]);

  return (
    <>
      {mounts.current.map((m) => {
        const glass = (extra: { swell?: boolean; pull?: boolean; tint?: number; blur?: number; optics?: typeof optics | typeof cardOptics } = {}) => (
          <Keep host={m.host}>
            <GlassLayer material="clear" tint={tint} optics={optics} backdrop={m.behind} except={m.except} trigger={m.trigger} {...extra} />
          </Keep>
        );
        const piece =
          m.kind === 'button' ? (lite || cardsOnly ? (m.el.matches('.qa i') ? glass({ ...(m.el.matches(MAIN) ? { tint: MAIN_TINT(dark), optics: mainOptics } : {}) }) : null) : glass({
            // every button is liquid glass all the time, so under the pointer it only swells (the same drawing at rest and on hover: nothing swaps)
            ...(m.el.matches('.acct-btn') ? { pull: false } : {}),
            // a wide button (its width is over six times its height: Add photos) does not swell or follow a drag: scaled that far the
            // ends bulge past the edge and show a second, curvier outline
            ...(wideOf(m.el) ? { swell: false, pull: false } : {}),
            // in a dark window the glass is firmly tinted too (liquid.css gives it a deep teal): left at the page's 0.15 it picked up a
            // bright patch of the water behind the dim and went milky under white words (Add photo, Show QR code, Copy link)
            ...(dark && m.el.closest(WINDOWS) ? { tint: m.el.closest('.gd-card, .as-card') ? 0.88 : 0.6 } : {}),
            // (in the group's panel and on the event sheet every button is the same clear glass: Show QR code next to Copy link)
            ...(m.el.matches(MAIN) && !m.el.closest('.gd-card, .as-card') ? { tint: MAIN_TINT(dark), optics: mainOptics } : {}),
            ...(!dark && m.el.closest(WINDOWS) ? { tint: m.el.closest('.gd-card, .as-card') ? 0.22 : 0.62 } : {}),
          })) :
          m.kind === 'card' ? glass({ swell: false, pull: false, tint: 0.05, blur: 1, optics: cardOptics }) :
          m.kind === 'sheet' ? glass({ swell: false, pull: false, tint: 0.05, blur: 1, optics: cardOptics }) :
          m.kind === 'pick' ? <Pick trigger={m.el} host={m.host} /> :
          m.kind === 'more' ? <More trigger={m.el} host={m.host} /> :
          m.kind === 'input' ? <Field original={m.el as HTMLInputElement} dark={dark} /> :
          m.kind === 'places' ? <Places input={m.el as HTMLInputElement} /> :
          m.kind === 'panel' ? glass({ swell: false, pull: false, tint: 0.05, blur: 1 }) :
          m.kind === 'menu' ? glass({ swell: false, pull: false, tint: dark ? 0.4 : 0.3, blur: 10, optics: menuOptics }) :
          m.kind === 'field' ? <Under field={m.el} host={m.host}>{glass({ swell: false, pull: false })}</Under> :
          m.kind === 'nav' ? <NavTabs nav={m.el} host={m.host} menuHost={m.extra as HTMLElement} /> :
          m.kind === 'tabs' ? <Tabs list={m.el} /> :
          m.kind === 'dropdown' ? <Dropdown trigger={m.el} host={m.host} /> :
          m.kind === 'search' ? <Finder input={m.el as HTMLInputElement} host={m.host} /> :
          m.kind === 'switch' ? <Toggle original={m.el as HTMLButtonElement} host={m.host} dark={dark} /> :
          <Picker original={m.el as HTMLSelectElement} host={m.host} />;
        return createPortal(piece, m.host, String(m.id));
      })}
    </>
  );
}
