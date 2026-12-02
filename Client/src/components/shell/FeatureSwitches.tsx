'use client';

import { useEffect } from 'react';
import { api } from '@/lib/api';

/**
 * Hides what the server has switched off. Parked features (friend groups, extra game types, push) are off by default on
 * the server (GET /api/config -> features); this puts the answer on <html> (data-groups) for the page styles. Nothing
 * is hidden when the server doesn't say (an older server): everything shows, as before.
 */
export default function FeatureSwitches() {
  useEffect(() => {
    let live = true;
    api.config().then((c) => {
      const f = (c as { features?: { groups?: boolean } }).features;
      if (live && f && f.groups === false) document.documentElement.dataset.groups = 'off';
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  return null;
}
