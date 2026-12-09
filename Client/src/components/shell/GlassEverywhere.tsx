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
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    if (!full && (!gl || software)) return;
    setCardsOnly(!full);
    // the library's code and the graphics program it draws with are fetched side by side; neither holds up the page
    Promise.all([import('./GlassKit'), warmGlass()]).then(([m]) => { if (!gone) setKit(() => m.default); });
    return () => { gone = true; };
  }, []);
  return Kit ? <Kit cardsOnly={cardsOnly} /> : null;
}
