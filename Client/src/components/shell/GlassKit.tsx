'use client';

// Puts the Liquid Glass library (components/liquid-glass) on the site's controls, including the ones the page scripts
// build, without rewriting them: the original element stays, with its id, handlers and form value, and the library's
// piece is added to it, or stands in for it and drives it.
//   buttons, menu panels, the header bar   GlassLayer inside the element
//   text fields                            GlassLayer in a layer behind the field (a field cannot hold children)
//   tab bars                               GlassTabs, clicking the original tab
//   switches                               Switch, driving the original switch
//   <select> pickers                       GlassSelect, writing to the original <select>
//   dropdown menus                         GlassDropdownMenu, clicking the original item
//   the album search                       GlassSearch, typing into the original field

import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { canSwell } from '@/components/effects/lens.js';
import { COHESION } from '@/components/liquid-glass/engine';
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuSeparator, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu';
import { GlassLayer } from '@/components/liquid-glass/glass-layer';
import { GlassSearch } from '@/components/liquid-glass/glass-search';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { Switch } from '@/components/liquid-glass/controls/Switch';

// The main action on a screen keeps its colour (tinted glass); everything else is clear glass
const TINTED = '.btn-dark:not(.live-actions .btn-dark), .live-actions .btn-light, .auth-submit, .acct-primary, .as-save, .mp-done, .s-delete-btn';
const BUTTONS = [
  '.btn', '.todo-act', '.s-change', '.s-cancel', '.s-delete-btn', '.ab-btn', '.ab-icon', '.ab-act', '.ab-tool', '.ea-chip', '.ev-link',
  '.ev-follow', '.ev-x', '.ev-cover-btn', '.as-save', '.as-ghost', '.as-mini', '.mp-done', '.m-copy', '.m-toast-act', '.auth-submit', '.auth-alt',
  '.auth-close', '.auth-login', '.acct-x', '.acct-primary', '.acct-ghost', '.acct-photo-btn', '.acct-actions button', '.vgate-actions button',
  '.album-code button', '.join-scan', '.gd-x', '.mq-btn', '.mq-x', '.vw-btn', '.vw-nav', '.sf-top', '.tool-icon', '.rx-undo', '.pa', '.nl-login',
  '.inbox-btn', '.acct-btn', '.modal-card:not(.album-card) .close',
].join(', ');
// Surfaces that hold other things: they get the glass but don't swell or follow the pointer.
// Album cards have none: the photo covers it, and a page of them made scrolling stutter
const PANELS = '.ev-scanbar, .rx-search, .ev-search';
// The header and the tab row stay put while the page moves under them, so the library's glass there would copy the page
// again on every scroll (most of the stutter). They keep the site's own glass, which the browser draws for free
const PINNED = '.header .nav, .inbox-btn, .acct-btn, .header .nl-login, .header .auth-login, .header .btn, .tools .tool-icon';
// Lists that open over the page: thicker glass, so what is behind never reads through the words
const MENUS = '.acct-menu, .m-toast, [role="menu"]:not(.ab-menu, .nav-menu)';
// The buttons that open a list of choices; aria-controls names the list
const DROPDOWNS = '.nav-caret, #abSortBtn, #abWhoBtn, #abMore';
const TABS = '[role="tablist"]';
const SWITCHES = 'button[role="switch"]';
const SEARCH = '#search';
const FIELDS = 'textarea, select, input:not([type="checkbox"], [type="radio"], [type="file"], [type="hidden"], [type="range"], [type="submit"], [type="button"], [type="color"])';
const EVERY = [BUTTONS, PANELS, MENUS, DROPDOWNS, TABS, SWITCHES, FIELDS].join(', ');

type Kind = 'button' | 'panel' | 'menu' | 'dropdown' | 'tabs' | 'switch' | 'select' | 'search' | 'field';
type Mount = { id: number; kind: Kind; el: HTMLElement; host: HTMLElement; material: 'clear' | 'tinted'; swell: boolean };

const kindOf = (el: Element): Kind | null => {
  // the library's own pieces, and what this file adds
  if (el.closest('[data-glass-popup], [data-kit-own]')) return null;
  if (el.matches(SWITCHES)) return 'switch';
  if (el.matches(TABS)) return 'tabs';
  if (el.matches(DROPDOWNS)) return document.getElementById(el.getAttribute('aria-controls') ?? '') ? 'dropdown' : null;
  if (el.matches(SEARCH)) return 'search';
  if (el.matches('select')) return 'select';
  if (el.matches(FIELDS)) return el.closest('.search, .rx-search, .ev-search') ? null : 'field';
  if (el.matches(MENUS)) return 'menu';
  if (el.matches(PANELS)) return 'panel';
  return el.matches(BUTTONS) && !el.matches('input, img') && !el.matches(PINNED) ? 'button' : null;
};

const positioned = (el: HTMLElement) => { if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; };

/** A place of our own for a piece that stands in for the original, which stays for the page's code only */
function standIn(original: HTMLElement, tag: string, place: 'before' | 'after') {
  const own = document.createElement(tag);
  own.setAttribute('data-kit-own', '');
  if (place === 'before') original.before(own); else original.after(own);
  original.tabIndex = -1;
  original.setAttribute('aria-hidden', 'true');
  return own;
}

/** Sets an element up for its piece of glass and says where React should draw it */
function prepare(el: HTMLElement, kind: Kind, id: number): Mount {
  const mount: Mount = { id, kind, el, host: el, material: 'clear', swell: true };
  if (kind === 'button' || kind === 'panel' || kind === 'menu') {
    if (kind === 'button') {
      if (el.matches(TINTED)) mount.material = 'tinted';
      // no room round it (a row or card would cut the glass off as it grows): it stays its size
      mount.swell = canSwell(el, Infinity);
    }
    el.dataset.kit = kind === 'button' ? mount.material : kind;
    el.setAttribute('data-glass-host', '');
    positioned(el);
  } else if (kind === 'field') {
    const under = document.createElement('glass-under');
    under.setAttribute('data-kit-own', '');
    under.setAttribute('data-glass-host', '');
    under.setAttribute('aria-hidden', 'true');
    el.before(under);
    el.dataset.kit = 'field';
    mount.host = under;
  } else if (kind === 'search') {
    const pill = el.closest<HTMLElement>('.search') ?? el;
    mount.host = standIn(pill, 'glass-search', 'before');
    pill.dataset.kit = 'search';
    el.tabIndex = -1;
  } else if (kind === 'dropdown') {
    const height = el.offsetHeight;
    mount.host = standIn(el, 'glass-menu', 'before');
    mount.host.dataset.for = el.id || el.className.split(' ')[0];
    mount.host.style.setProperty('--kit-h', `${height}px`);
    el.dataset.kit = 'dropdown';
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
  const items = () => [...list.querySelectorAll<HTMLElement>('[role="tab"]')];
  const tabs = useRead(() => items().map((t, i) => ({
    value: String(i), html: t.innerHTML, hidden: t.hidden, on: t.getAttribute('aria-selected') === 'true',
    name: t.getAttribute('aria-label') || t.title || (t.textContent ?? '').trim(),
  })), [list]);
  return (
    <GlassTabs aria-label={list.getAttribute('aria-label') ?? ''} size="lg" value={tabs.find((t) => t.on)?.value ?? null}
      onValueChange={(v) => items()[Number(v)]?.click()}
      options={tabs.filter((t) => !t.hidden).map((t) => ({ value: t.value, 'aria-label': t.name, label: <Copy className="kit-tab" from={items()[Number(t.value)]} seen={t.html} /> }))} />
  );
}

function Dropdown({ trigger }: { trigger: HTMLElement }) {
  const menu = document.getElementById(trigger.getAttribute('aria-controls') ?? '') as HTMLElement;
  const rows = () => [...menu.querySelectorAll<HTMLElement>('.ab-item, .menu-item, .menu-link, .menu-sep, hr')];
  const face = useRead(() => ({ html: trigger.innerHTML, name: trigger.getAttribute('aria-label') ?? undefined }), [trigger]);
  const list = useRead(() => rows().map((el) => ({
    line: el.matches('hr, .menu-sep'), html: el.innerHTML, hidden: el.hidden, red: el.matches('.album-remove'),
    on: el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-current') === 'page',
  })), [menu]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hoveredAt = useRef(0);
  // the Home dropdown also opens on hover, as it always has
  const split = trigger.closest<HTMLElement>('.nav-split');
  const enter = () => { clearTimeout(timer.current); setOpen((o) => { if (!o) hoveredAt.current = performance.now(); return true; }); };
  const leave = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(false), 260); };
  useEffect(() => {
    if (!split) return;
    const over = (e: PointerEvent) => { if (e.pointerType === 'mouse') enter(); };
    const out = (e: PointerEvent) => { if (e.pointerType === 'mouse') leave(); };
    split.addEventListener('pointerenter', over);
    split.addEventListener('pointerleave', out);
    return () => { split.removeEventListener('pointerenter', over); split.removeEventListener('pointerleave', out); clearTimeout(timer.current); };
  }, [split]);
  return (
    <GlassDropdownMenu modal={false} open={open}
      onOpenChange={(next) => {
        // a click just after hovering opened it keeps it open
        if (!next && split && performance.now() - hoveredAt.current < 500) return;
        setOpen(next);
      }}>
      <GlassDropdownMenuTrigger aria-label={face.name} className="kit-trigger" data-glass-fill="">
        <Copy className="kit-face" from={trigger} seen={face.html} />
      </GlassDropdownMenuTrigger>
      <GlassDropdownMenuContent className="kit-menu" align={trigger.id === 'abSortBtn' ? 'start' : trigger.id ? 'end' : 'center'}
        {...(split ? { onPointerEnter: enter, onPointerLeave: leave } : null)}>
        {list.map((row, i) => row.hidden ? null : row.line ? <GlassDropdownMenuSeparator key={i} /> : (
          <GlassDropdownMenuItem key={i} destructive={row.red} onSelect={() => { setOpen(false); rows()[i]?.click(); }}>
            <Copy className="kit-row" data-on={row.on ? '' : undefined} from={rows()[i]} seen={row.html} />
          </GlassDropdownMenuItem>
        ))}
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  );
}

type Found = { value: string; label: string; description: string; keywords: string[] };

/** The albums on the page, for the list under the search field */
const albumsShown = (): Found[] => [...document.querySelectorAll<HTMLElement>('article.album')].map((a) => {
  const name = a.querySelector('.name')?.textContent?.trim() ?? '', when = a.querySelector('.when')?.textContent?.trim() ?? '';
  return { value: a.dataset.id ?? name, label: name, description: when, keywords: [when] };
});

const ALBUM_ICON = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m3 16 5-4 4 3 3-2 6 5" /></svg>;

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
    <GlassSearch key={round} label={input.getAttribute('aria-label') ?? 'Search'} placeholder={input.placeholder}
      layers={[{ value: 'albums', label: 'Albums', icon: ALBUM_ICON, items }]} layersAfter={2147483647} empty="No albums match" tint={0.8}
      onQueryChange={type}
      onAction={(item) => { document.querySelector<HTMLElement>(`article.album[data-id="${CSS.escape(item.value)}"] .album-hit`)?.click(); }} />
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
    <Switch checked={state.on} disabled={state.off} label="" size="md" theme={(dark ? 'dark' : 'light') as never} color={dark ? '#3fbfa8' : '#ee8a2e'}
      onChange={(next) => { if (next !== (original.getAttribute('aria-checked') === 'true')) original.click(); }} />
  );
}

function Picker({ original, host }: { original: HTMLSelectElement; host: HTMLElement }) {
  // the list takes the colour of its button (styles/liquid.css), not the library's near-black on a dark page
  useLayoutEffect(() => { host.querySelector('[data-glass-host]')?.setAttribute('data-glass-fill', ''); }, [host]);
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
  return (
    <GlassSelect label="" className="kit-select" options={state.options} value={state.value} disabled={state.off}
      onValueChange={(next) => {
        if (next === null || next === original.value) return;
        original.value = next;
        original.dispatchEvent(new Event('input', { bubbles: true }));
        original.dispatchEvent(new Event('change', { bubbles: true }));
        setState(read());
      }} />
  );
}

// Neighbouring buttons stay separate: melted together they showed as bumps on their edges
COHESION.on = false;

export default function GlassKit() {
  const mounts = useRef<Mount[]>([]);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const theme = () => setDark(root.dataset.theme === 'dark');
    theme();
    const themed = new MutationObserver(theme);
    themed.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    let next = 0, queued = 0, waiting = 0, scrolled = 0, started = false;
    const known = new WeakSet<Element>();
    const due = new Set<HTMLElement>();
    const scrolling = () => { scrolled = performance.now(); };
    document.addEventListener('scroll', scrolling, { capture: true, passive: true });
    // New glass is made between scrolls, not during one: setting a piece up mid-scroll showed as a stutter
    const make = () => {
      waiting = 0;
      if (performance.now() - scrolled < 160) { waiting = window.setTimeout(make, 160); return; }
      let added = false;
      for (const el of due) {
        due.delete(el);
        const kind = el.isConnected && el.offsetWidth >= 8 && el.offsetHeight >= 8 ? kindOf(el) : null;
        if (!kind) { if (el.isConnected) near.observe(el); continue; }
        near.unobserve(el);
        mounts.current = [...mounts.current, prepare(el, kind, next++)];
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
    }, { rootMargin: '160px' });
    const scan = () => {
      queued = 0;
      for (const el of document.querySelectorAll(EVERY)) if (!known.has(el) && kindOf(el)) { known.add(el); near.observe(el); }
      const alive = mounts.current.filter((m) => m.el.isConnected);
      if (alive.length !== mounts.current.length) {
        for (const m of mounts.current) if (!m.el.isConnected && m.host !== m.el) m.host.remove();
        mounts.current = alive;
        redraw();
      }
    };
    const grown = new MutationObserver(() => { if (started && !queued) queued = requestAnimationFrame(scan); });
    grown.observe(document.body, { childList: true, subtree: true });
    // after the page scripts have built their controls and dressed the buttons
    const begin = () => {
      started = true;
      root.dataset.glass = '';
      // the moving water is left out of what the glass copies: copying it made scrolling stutter
      document.getElementById('bg')?.setAttribute('data-glass-skip', '');
      scan();
    };
    const wait = setTimeout(begin, 450);
    return () => { clearTimeout(wait); clearTimeout(waiting); cancelAnimationFrame(queued); near.disconnect(); grown.disconnect(); themed.disconnect(); document.removeEventListener('scroll', scrolling, { capture: true }); };
  }, []);

  // Light glass in both themes: the library's own default on a dark page is a 60% black tint
  const tint = dark ? 0.1 : 0.34;
  const optics = useMemo(() => ({ borderColor: '#ffffff', borderAlpha: dark ? 0.34 : 0.85, outlineColor: '#0b2a2e', outlineAlpha: dark ? 0 : 0.1 }), [dark]);

  return (
    <>
      {mounts.current.map((m) => {
        const glass = (extra: { swell?: boolean; pull?: boolean; tint?: number; blur?: number } = {}) => (
          <Keep host={m.host}>
            <GlassLayer material={m.material} tint={tint} optics={optics} backdrop="dialog, body" {...extra} />
          </Keep>
        );
        const piece =
          m.kind === 'button' ? glass({ swell: m.swell }) :
          m.kind === 'panel' ? glass({ swell: false, pull: false }) :
          m.kind === 'menu' ? glass({ swell: false, pull: false, tint: dark ? 0.86 : 0.82, blur: 16 }) :
          m.kind === 'field' ? <Under field={m.el} host={m.host}>{glass({ swell: false, pull: false })}</Under> :
          m.kind === 'tabs' ? <Tabs list={m.el} /> :
          m.kind === 'dropdown' ? <Dropdown trigger={m.el} /> :
          m.kind === 'search' ? <Finder input={m.el as HTMLInputElement} host={m.host} /> :
          m.kind === 'switch' ? <Toggle original={m.el as HTMLButtonElement} host={m.host} dark={dark} /> :
          <Picker original={m.el as HTMLSelectElement} host={m.host} />;
        return createPortal(piece, m.host, String(m.id));
      })}
    </>
  );
}
