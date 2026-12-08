'use client';

// Puts the Liquid Glass library (components/liquid-glass) on the site's controls, including the ones the page scripts
// build, without rewriting them: the original element stays, with its id, handlers and form value, and the library's
// piece is added to it (or stands in for it, for switches and dropdown pickers).
//   buttons, menus, cards, search boxes   GlassLayer inside the element
//   text fields                           GlassLayer in a layer behind the field (a field cannot hold children)
//   tab bars                              GlassLens, the sliding lens of GlassTabs
//   switches                              Switch, driving the original switch
//   <select> pickers                      GlassSelect, writing to the original <select>

import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { COHESION } from '@/components/liquid-glass/engine';
import { GlassLayer } from '@/components/liquid-glass/glass-layer';
import { GlassLens } from '@/components/liquid-glass/glass-lens';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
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
// Surfaces that hold other things: they get the glass but don't swell or follow the pointer
const PANELS = '.header .nav, .ev-scanbar, article.album, .search, .rx-search';
// Lists that open over the page: thicker glass, so what is behind never reads through the words
const MENUS = '.acct-menu, .ab-menu, .nav-menu.is-open, [role="menu"], .m-toast';
const TABS = '[role="tablist"]';
const SWITCHES = 'button[role="switch"]';
const FIELDS = 'textarea, select, input:not([type="checkbox"], [type="radio"], [type="file"], [type="hidden"], [type="range"], [type="submit"], [type="button"], [type="color"])';
const EVERY = [BUTTONS, PANELS, MENUS, TABS, SWITCHES, FIELDS].join(', ');

type Kind = 'button' | 'panel' | 'menu' | 'tabs' | 'switch' | 'select' | 'field';
type Mount = { id: number; kind: Kind; el: HTMLElement; host: HTMLElement; material: 'clear' | 'tinted'; live: boolean };

const kindOf = (el: Element): Kind | null => {
  // the library's own pieces, and what this file adds
  if (el.closest('[data-glass-popup], [data-kit-own]')) return null;
  if (el.matches(SWITCHES)) return 'switch';
  if (el.matches(TABS)) return 'tabs';
  if (el.matches('select')) return 'select';
  if (el.matches(FIELDS)) return el.closest('.search, .rx-search') ? null : 'field';
  if (el.matches(MENUS)) return 'menu';
  if (el.matches(PANELS)) return 'panel';
  return el.matches(BUTTONS) && !el.matches('input, img') ? 'button' : null;
};

const positioned = (el: HTMLElement) => { if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; };

/** Sets an element up for its piece of glass and says where React should draw it */
function prepare(el: HTMLElement, kind: Kind, id: number): Mount {
  const mount: Mount = { id, kind, el, host: el, material: 'clear', live: !!el.closest('.hero-cta') };
  if (kind === 'button' || kind === 'panel' || kind === 'menu') {
    if (kind === 'button' && el.matches(TINTED)) mount.material = 'tinted';
    el.dataset.kit = kind === 'button' ? mount.material : kind;
    el.setAttribute('data-glass-host', '');
    positioned(el);
  } else if (kind === 'tabs') {
    el.dataset.kit = 'tabs';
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
  } else {
    const own = document.createElement(kind === 'switch' ? 'glass-switch' : 'glass-select');
    own.setAttribute('data-kit-own', '');
    // before a switch, so the page's styles that follow the original (its On / Off word) still apply
    if (kind === 'switch') el.before(own); else el.after(own);
    el.dataset.kit = kind;
    // the original is for the page's code and the form only now: out of the tab order and unread
    el.tabIndex = -1;
    el.setAttribute('aria-hidden', 'true');
    mount.host = own;
  }
  return mount;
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

/** The library's sliding lens over an existing tab bar: the highlight it needs is kept on the selected tab */
function Lens({ list }: { list: HTMLElement }) {
  const [value, setValue] = useState('');
  useLayoutEffect(() => {
    const mark = document.createElement('span');
    mark.setAttribute('data-glass-highlight', '');
    mark.setAttribute('aria-hidden', 'true');
    const sync = () => {
      const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')];
      const on = tabs.find((t) => t.getAttribute('aria-selected') === 'true');
      if (!on) { mark.remove(); setValue(''); return; }
      if (mark.parentElement !== on) on.appendChild(mark);
      setValue(String(tabs.indexOf(on)));
    };
    sync();
    const seen = new MutationObserver(sync);
    seen.observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected'] });
    return () => { seen.disconnect(); mark.remove(); };
  }, [list]);
  return <GlassLens value={value} />;
}

function Toggle({ original, host, dark }: { original: HTMLButtonElement; host: HTMLElement; dark: boolean }) {
  const read = () => ({ on: original.getAttribute('aria-checked') === 'true', off: original.disabled, hidden: original.hidden });
  const [state, setState] = useState(read);
  useEffect(() => {
    const sync = () => setState(read());
    const seen = new MutationObserver(sync);
    seen.observe(original, { attributes: true });
    sync();
    return () => seen.disconnect();
  }, [original]);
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

function Picker({ original }: { original: HTMLSelectElement }) {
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
    let next = 0, queued = 0, started = false;
    const known = new WeakSet<Element>();
    // glass is made when a control first comes on screen, so a long page costs nothing for what is never seen
    const near = new IntersectionObserver((entries) => {
      let added = false;
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        if (!entry.isIntersecting || el.offsetWidth < 8 || el.offsetHeight < 8) continue;
        near.unobserve(el);
        const kind = kindOf(el);
        if (!kind) continue;
        mounts.current = [...mounts.current, prepare(el, kind, next++)];
        added = true;
      }
      if (added) redraw();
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
    const begin = () => { started = true; root.dataset.glass = ''; scan(); };
    const wait = setTimeout(begin, 450);
    return () => { clearTimeout(wait); cancelAnimationFrame(queued); near.disconnect(); grown.disconnect(); themed.disconnect(); };
  }, []);

  // Light glass in both themes: the library's own default on a dark page is a 60% black tint
  const tint = dark ? 0.1 : 0.34;
  const optics = useMemo(() => ({ borderColor: '#ffffff', borderAlpha: dark ? 0.34 : 0.85, outlineColor: '#0b2a2e', outlineAlpha: dark ? 0 : 0.1 }), [dark]);

  return (
    <>
      {mounts.current.map((m) => {
        const glass = (extra: { swell?: boolean; pull?: boolean; tint?: number; blur?: number } = {}) => (
          <Keep host={m.host}>
            <GlassLayer material={m.material} tint={tint} optics={optics} backdrop="dialog, body" live={m.live} {...extra} />
          </Keep>
        );
        const piece =
          m.kind === 'button' ? glass() :
          m.kind === 'panel' ? glass({ swell: false, pull: false }) :
          m.kind === 'menu' ? glass({ swell: false, pull: false, tint: dark ? 0.86 : 0.82, blur: 16 }) :
          m.kind === 'field' ? <Under field={m.el} host={m.host}>{glass({ swell: false, pull: false })}</Under> :
          m.kind === 'tabs' ? <Keep host={m.host}><Lens list={m.el} /></Keep> :
          m.kind === 'switch' ? <Toggle original={m.el as HTMLButtonElement} host={m.host} dark={dark} /> :
          <Picker original={m.el as HTMLSelectElement} />;
        return createPortal(piece, m.host, String(m.id));
      })}
    </>
  );
}
