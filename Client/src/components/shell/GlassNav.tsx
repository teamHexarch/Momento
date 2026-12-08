'use client';

// The site's navigation made from the Liquid Glass library, on computers and phones.
//   wide screens   brand Button, Button Group for the pages, Search with layers that bud off, the account menu
//   phones         brand Button, Search, a Menu for everything, and a dock of Tabs at the bottom
// The page's own header stays in the page (the scripts use it); its pieces are hidden and these drive them.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { api } from '@/lib/api';
import { momentoGlobal } from './core';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass/glass-button-group';
import { GlassMenu, GlassMenuContent, GlassMenuItem, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuSeparator, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu';
import { GlassSearch, type GlassSearchItem, type GlassSearchLayer } from '@/components/liquid-glass/glass-search';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';

const icon = (d: string) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const ICONS = {
  home: 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z',
  albums: 'M4 7h12v12H4zM8 7V4h12v12h-4',
  social: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-6 8a6 6 0 0 1 12 0M16 5.2a3 3 0 0 1 0 5.6M17 13.4a6 6 0 0 1 4 5.6',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4.5v5M6 14.5v5',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm-2.5-11.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17h.01',
  menu: 'M4 7h16M4 12h16M4 17h16',
  enter: 'M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l4-4-4-4M14 12H4',
  join: 'M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm-7 9a7 7 0 0 1 14 0M19 8v6M16 11h6',
};
const PAGES = [
  { key: 'home', label: 'Home', href: '/' },
  { key: 'albums', label: 'My albums', href: '/albums' },
  { key: 'social', label: 'Social', href: '/events' },
  { key: 'settings', label: 'Settings', href: '/settings' },
] as const;

const here = () => {
  const p = location.pathname.replace(/\.html$/, '').replace(/\/+$/, '');
  return p === '' || p === '/index' ? 'home' : p === '/albums' ? 'albums' : p === '/events' ? 'social' : p === '/settings' ? 'settings' : '';
};

function useWide() {
  // this component only ever renders in the browser, so the first answer is already the right one
  const [wide, setWide] = useState(() => matchMedia('(min-width: 768px)').matches);
  useEffect(() => {
    const q = matchMedia('(min-width: 768px)');
    const read = () => setWide(q.matches);
    read();
    q.addEventListener('change', read);
    return () => q.removeEventListener('change', read);
  }, []);
  return wide;
}

/** The three layers of the header's search: the pages, your albums, and the help topics */
function useLayers(): GlassSearchLayer[] {
  const albums = useRef<Promise<GlassSearchItem[]> | null>(null);
  const load = () => albums.current ?? (albums.current = api.albums.list().then(
    (r) => r.albums.map((a) => ({ value: `/albums?album=${encodeURIComponent(a.id)}`, label: a.name, description: [a.date && new Date(a.date).toLocaleDateString(document.documentElement.lang || 'en', { day: 'numeric', month: 'long', timeZone: 'UTC' }), a.place].filter(Boolean).join(', '), icon: icon(ICONS.albums) })),
    () => { albums.current = null; return []; },
  ));
  return [
    { value: 'pages', label: 'Pages', icon: icon(ICONS.home), items: [...PAGES.map((p) => ({ value: p.href, label: p.label, icon: icon(ICONS[p.key]) })), { value: '/reviews', label: 'Reviews', icon: icon(ICONS.social) }] },
    { value: 'albums', label: 'Albums', icon: icon(ICONS.albums), search: async (query) => (await load()).filter((a) => `${a.label} ${a.description}`.toLowerCase().includes(query.trim().toLowerCase())) },
    { value: 'help', label: 'Help', icon: icon(ICONS.help), items: [['/support', 'Help and support'], ['/#faq', 'Questions'], ['/privacy', 'Privacy'], ['/terms', 'Terms']].map(([value, label]) => ({ value, label, icon: icon(ICONS.help) })) },
  ];
}

function Find({ wide, spot }: { wide: boolean; spot: HTMLElement }) {
  const layers = useLayers();
  // on the narrowest phones the word doesn't fit and showed cut in half: the magnifying glass stands alone
  const [roomy, setRoomy] = useState(true);
  useEffect(() => {
    const size = new ResizeObserver(() => { if (spot.offsetWidth) setRoomy(spot.offsetWidth >= 112); });
    size.observe(spot);
    return () => size.disconnect();
  }, [spot]);
  return (
    <GlassSearch label="Search Momento" placeholder={roomy ? 'Search' : ''} layers={layers} material="tinted" empty="Nothing matches"
      layersAfter={wide ? 2000 : 2147483647} className="w-full"
      onAction={(item) => { location.href = item.value; }} />
  );
}

const THEMES = ['light', 'dark', 'system'] as const;

/** Phones: everything the header and the account menu offer, in one menu that grows out of its button */
function PhoneMenu() {
  const [pref, setPref] = useState('system');
  const acct = (act: string) => document.querySelector<HTMLElement>(`.acct-menu [data-act="${act}"]`);
  // Home says whether someone is signed out: its Log in and Sign up buttons are then in the menu too
  const signedOut = () => !!document.querySelector('#authOut:not([hidden])');
  const enter = (which: string) => document.querySelector<HTMLElement>(`#authOut [data-auth="${which}"]`)?.click();
  return (
    <GlassMenu modal={false} onOpenChange={(open) => { if (open) setPref(document.querySelector('.acct-seg [aria-checked="true"]')?.getAttribute('data-theme') ?? 'system'); }}>
      <GlassMenuTrigger className="kit-burger" aria-label="Menu" data-glass-fill="">{icon(ICONS.menu)}</GlassMenuTrigger>
      <GlassMenuContent align="end" className="kit-menu">
        {PAGES.map((p) => <GlassMenuItem key={p.key} onSelect={() => { location.href = p.href; }}>{icon(ICONS[p.key])}{p.label}</GlassMenuItem>)}
        <GlassMenuItem onSelect={() => { location.href = '/reviews'; }}>{icon(ICONS.social)}Reviews</GlassMenuItem>
        {signedOut() && <GlassMenuSeparator />}
        {signedOut() && <GlassMenuItem onSelect={() => enter('login')}>{icon(ICONS.enter)}Log in</GlassMenuItem>}
        {signedOut() && <GlassMenuItem onSelect={() => enter('signup')}>{icon(ICONS.join)}Sign up</GlassMenuItem>}
        <GlassMenuSeparator />
        <GlassMenuRadioGroup value={pref} onValueChange={(v) => { setPref(String(v)); document.querySelector<HTMLElement>(`.acct-seg [data-theme="${v}"]`)?.click(); }}>
          <GlassMenuLabel>Appearance</GlassMenuLabel>
          {THEMES.map((t) => <GlassMenuRadioItem key={t} value={t} closeOnSelect={false}>{t[0].toUpperCase() + t.slice(1)}</GlassMenuRadioItem>)}
        </GlassMenuRadioGroup>
        <GlassMenuSeparator />
        <GlassMenuItem onSelect={() => { const b = acct('help'); if (b) b.click(); else momentoGlobal().openHelp(); }}>{icon(ICONS.help)}Help and support</GlassMenuItem>
        {acct('logout') && !signedOut() && <GlassMenuItem destructive onSelect={() => acct('logout')?.click()}>Log out</GlassMenuItem>}
      </GlassMenuContent>
    </GlassMenu>
  );
}

type Spots = { brand: HTMLElement; nav: HTMLElement; find: HTMLElement; menu: HTMLElement; dock: HTMLElement };

export default function GlassNav() {
  const [spots, setSpots] = useState<Spots | null>(null);
  const [page, setPage] = useState('');
  const wide = useWide();

  useEffect(() => {
    const header = document.querySelector<HTMLElement>('header.header');
    const brand = header?.querySelector<HTMLElement>('.brand');
    const nav = header?.querySelector<HTMLElement>('.nav-wrap');
    if (!header || !brand || !nav) return;
    const make = (tag: string, put: (el: HTMLElement) => void) => {
      const el = document.createElement(tag);
      el.setAttribute('data-kit-own', '');
      put(el);
      return el;
    };
    const made: Spots = {
      brand: make('glass-brand', (el) => brand.before(el)),
      nav: make('glass-nav', (el) => nav.before(el)),
      find: make('glass-find', (el) => nav.after(el)),
      menu: make('glass-burger', (el) => header.appendChild(el)),
      dock: make('glass-dock', (el) => document.body.appendChild(el)),
    };
    setSpots(made);
    setPage(here());
    document.documentElement.dataset.glassNav = '';
    return () => { delete document.documentElement.dataset.glassNav; for (const el of Object.values(made)) el.remove(); };
  }, []);

  if (!spots) return null;
  const original = (key: string) => document.querySelector<HTMLElement>(`header.header .nav-${key}`);
  // on the page it names, the page's own link does the work (on Home it scrolls, with the page's own easing).
  // (No Sweep between pages: it needs the page to change without reloading, and each of these loads fresh.)
  const open = (key: string, href: string) => { if (here() === key) original(key)?.click(); else location.href = href; };
  const mark = () => <span className="kit-mark"><svg className="glyph" aria-hidden="true"><use href="#glyph-album" /></svg><svg className="brand-word" aria-hidden="true"><use href="#wordmark" /></svg></span>;

  return (
    <>
      {createPortal(
        <GlassButton asChild size="lg" material="tinted" className="kit-brand">
          <a href={page === 'home' ? '#home' : '/'} aria-label="Momento, home">{mark()}</a>
        </GlassButton>, spots.brand)}
      {wide && createPortal(
        <GlassButtonGroup material="tinted" aria-label="Main" className="kit-nav">
          {PAGES.map((p) => (
            <GlassButtonGroupItem key={p.key} asChild>
              <a href={p.href} aria-current={page === p.key ? 'page' : undefined} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); open(p.key, p.href); }}>{p.label}</a>
            </GlassButtonGroupItem>
          ))}
        </GlassButtonGroup>, spots.nav)}
      {createPortal(<Find wide={wide} spot={spots.find} />, spots.find)}
      {!wide && createPortal(<PhoneMenu />, spots.menu)}
      {!wide && createPortal(
        <GlassTabs aria-label="Main" size="lg" value={page || null} className="kit-dock"
          onValueChange={(key) => { const p = PAGES.find((x) => x.key === key); if (p) { setPage(key); setTimeout(() => { location.href = p.href; }, 320); } }}
          options={PAGES.map((p) => ({ value: p.key, 'aria-label': p.label, label: <span className="kit-dock-item">{icon(ICONS[p.key])}<span>{p.key === 'albums' ? 'Albums' : p.label}</span></span> }))} />, spots.dock)}
    </>
  );
}
