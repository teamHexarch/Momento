'use client';

// Loads the Liquid Glass library where WebGL2 is: everything on computers; on phones and tablets the cards and the
// footer only, so their pages stay light

import { useEffect, useState, type ComponentType } from 'react';
import { fullGlass, softwareGraphics } from './fullGlass';
import { warmGlass } from './glassWarm';

export default function GlassEverywhere() {
  const [Kit, setKit] = useState<ComponentType<{ cardsOnly?: boolean }> | null>(null);
  const [cardsOnly, setCardsOnly] = useState(false);
  useEffect(() => {
    let gone = false;
    const full = fullGlass();
    const gl = full ? null : document.createElement('canvas').getContext('webgl2');
    const software = !full && !!gl && softwareGraphics(gl);
    // Some phones (many with an ARM Mali chip) can't prepare a graphics program in the background: the page stopped for a third of a
    // second or more on every page, just as the first scroll began. Those keep the site's own glass tab bars
    const background = !!gl?.getExtension('KHR_parallel_shader_compile');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    if (!full && (!gl || software || !background)) return;
    setCardsOnly(!full);
    // the library's code and the graphics program it draws with are fetched side by side; neither holds up the page
    // (a connection that has dropped by the time it is asked for leaves the page as it is, plain, rather than reporting an error)
    const start = () => { Promise.all([import('./GlassKit'), warmGlass()]).then(([m]) => { if (!gone) setKit(() => m.default); }).catch(() => {}); };
    if (full) { start(); return () => { gone = true; }; }
    // A phone or tablet draws only its tab bars with the library, so it can wait until the page is usable: after the page has loaded
    // and been left alone for a moment, or at the first touch or scroll, whichever comes first (the library's 330 KB of script otherwise
    // runs for a second and a half on a slow phone while the page is still starting up)
    let began = false;
    const go = () => { if (began) return; began = true; cleanup(); start(); };
    const events = ['pointerdown', 'touchstart', 'scroll', 'keydown'] as const;
    const wait = () => { timer = window.setTimeout(() => ('requestIdleCallback' in window ? (window as any).requestIdleCallback(go, { timeout: 3000 }) : go()), 2500); };
    let timer = 0;
    const cleanup = () => { events.forEach((e) => removeEventListener(e, go)); removeEventListener('load', wait); clearTimeout(timer); };
    events.forEach((e) => addEventListener(e, go, { passive: true, once: true }));
    if (document.readyState === 'complete') wait(); else addEventListener('load', wait, { once: true });
    return () => { gone = true; cleanup(); };
  }, []);
  return Kit ? <Kit cardsOnly={cardsOnly} /> : null;
}
