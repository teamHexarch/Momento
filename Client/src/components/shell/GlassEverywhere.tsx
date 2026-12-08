'use client';

// Loads the Liquid Glass library only where it is used: the navigation (GlassNav) wherever WebGL2 is, and the glass on
// every other control (GlassKit) on computers only, so phones stay light

import { useEffect, useState, type ComponentType } from 'react';
import { fullGlass } from './fullGlass';

export default function GlassEverywhere() {
  const [Kit, setKit] = useState<ComponentType | null>(null);
  const [Nav, setNav] = useState<ComponentType | null>(null);
  useEffect(() => {
    let gone = false;
    const gl = document.createElement('canvas').getContext('webgl2');
    if (gl) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      import('./GlassNav').then((m) => { if (!gone) setNav(() => m.default); });
    }
    if (fullGlass()) import('./GlassKit').then((m) => { if (!gone) setKit(() => m.default); });
    return () => { gone = true; };
  }, []);
  return <>{Nav && <Nav />}{Kit && <Kit />}</>;
}
