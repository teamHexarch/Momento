'use client';

// Loads the Liquid Glass library (GlassKit) only where it is used, so phones don't download it

import { useEffect, useState, type ComponentType } from 'react';
import { fullGlass } from './fullGlass';

export default function GlassEverywhere() {
  const [Kit, setKit] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (!fullGlass()) return;
    let gone = false;
    import('./GlassKit').then((m) => { if (!gone) setKit(() => m.default); });
    return () => { gone = true; };
  }, []);
  return Kit ? <Kit /> : null;
}
