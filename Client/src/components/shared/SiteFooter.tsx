'use client';

import { useState } from 'react';
import { momento } from '@/lib/legacy';


/** The 24x24 line icon every Momento script draws (the old `svg()` helper) */
function Icon({ size = 18, children }: { size?: number; children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}
const Chev = () => <Icon size={16}><path d="M6 9l6 6 6-6" /></Icon>;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The site footer, the same on every app page (Home, My albums, Social, Settings, Support).
 * Replaces the "Site footer" block of the shared script, which built it into <footer data-site-foot> with innerHTML.
 *
 * - No theme switch here (it is in Settings and the profile menu); one Settings link; Privacy, Terms and Licences sit in the
 *   bottom line beside the copyright (QA audit 2, MOM-069)
 * - Phones: each group heading folds its list; a group that opens is scrolled into view once it has finished growing
 * - Home: links to its own sections go through the header menu (the album stage there is pinned)
 * "Create an album" keeps data-create: the shared script's page-wide click listener opens them.
 */
export default function SiteFooter({ home = false }: { home?: boolean }) {
  const P = home ? '' : '/';
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const toggle = (id: string, col: HTMLElement) => {
    const opening = !open[id];
    setOpen((o) => ({ ...o, [id]: opening }));
    if (!opening) return;
    // The footer ends the page, so a group that has just opened can sit below the screen: once it has finished
    // growing, bring it into view
    let t: ReturnType<typeof setTimeout>;
    const settle = () => {
      clearTimeout(t);
      col.removeEventListener('transitionend', onEnd);
      col.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
    };
    const onEnd = (e: TransitionEvent) => { if (e.target === col && e.propertyName === 'grid-template-rows') settle(); };
    t = setTimeout(settle, 700);
    col.addEventListener('transitionend', onEnd);
  };

  // On the home page its own sections are reached the way its menu does it (the album stage is pinned)
  const onFootClick = home ? (e: React.MouseEvent) => {
    const a = (e.target as Element).closest('a[href^="#"]');
    if (!a || a.matches('.sf-logo')) return;
    const item = document.querySelector<HTMLElement>(`.menu-item[href="${a.getAttribute('href')}"]`);
    if (item) { e.preventDefault(); item.click(); }
  } : undefined;

  // A plain function, not a component: a component declared in here would be a new type on every render, so React
  // would rebuild the columns (losing the open/close transition and the translated text) each time one opens
  const col = (id: string, title: string, children: React.ReactNode) => (
    <nav className={open[id] ? 'sf-col is-open' : 'sf-col'} aria-labelledby={`sf${id}`}>
      <h2 id={`sf${id}`}><span className="sf-h-text">{title}</span><button className="sf-head" type="button" aria-expanded={!!open[id]} aria-controls={`sf${id}List`} onClick={(e) => toggle(id, e.currentTarget.closest('.sf-col') as HTMLElement)}>{title}<span className="sf-chev" aria-hidden="true"><Chev /></span></button></h2>
      <ul id={`sf${id}List`}>{children}</ul>
    </nav>
  );

  return (
    <footer className="site-foot" data-site-foot="" onClick={onFootClick}>
      <div className="sf-grid">
        <div className="sf-brand">
          <a className="sf-logo" href={home ? '#home' : '/'} aria-label="Momento, home"><svg className="glyph" aria-hidden="true"><use href="#glyph-album" /></svg><svg className="brand-word" aria-hidden="true"><use href="#wordmark" /></svg></a>
          <p>Every photo from your event, in one shared album.</p>
        </div>
        {col('Product', 'Product', <>
          <li><a className="sf-link" href={`${P}#how-it-works`}>How it works</a></li>
          <li><a className="sf-link" href={`${P}#features`}>Features</a></li>
          <li><a className="sf-link" href={`${P}#quality`}>Full quality</a></li>
          <li><a className="sf-link" href="reviews">Reviews</a></li>
        </>)}
        {col('Albums', 'Your albums', <>
          <li><a className="sf-link" href="albums">My albums</a></li>
          <li><a className="sf-link" href="events#join">Join with a code</a></li>
          <li><a className="sf-link" href={`${P}#how-it-works`} data-create="">Create an album</a></li>
          <li><a className="sf-link" href="settings">Settings</a></li>
        </>)}
        {col('Social', 'Social', <>
          <li><a className="sf-link" href="events#events">Events near you</a></li>
          <li><a className="sf-link" href="events#alerts">Event alerts</a></li>
          <li><a className="sf-link" href="events#groups">Groups</a></li>
        </>)}
        {col('Help', 'Help', <>
          <li><button className="sf-link" type="button" data-foot-act="help" onClick={(e) => momento()?.openHelp?.(e.currentTarget)}>Help and support</button></li>
          <li><a className="sf-link" href="support">Contact support</a></li>
          <li><a className="sf-link" href={`${P}#faq`}>FAQ</a></li>
        </>)}
      </div>
      <div className="sf-base">
        <div className="sf-legal">
          <span>© 2026 HexArch Limited</span>
          <nav className="sf-legal-links" aria-label="Legal">
            <a className="sf-link" href="privacy">Privacy policy</a>
            <a className="sf-link" href="terms">Terms of Service</a>
            <a className="sf-link" href="licences.txt">Licences</a>
          </nav>
        </div>
        <button className="sf-top" type="button" onClick={() => scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' })}>Back to top<Icon size={15}><path d="M12 19V5M6 11l6-6 6 6" /></Icon></button>
      </div>
    </footer>
  );
}
