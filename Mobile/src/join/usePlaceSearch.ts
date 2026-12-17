import { useEffect, useState } from 'react';
import { demoPlaces } from '@/dev/demo';
import { devMode } from '@/dev/devMode';
import { MIN_QUERY, PlaceSearchError, searchPlaces, type Place } from './places';

export type PlaceSearch = {
  /** idle: too short to search (or turned off); loading: typed, the answer on its way; found: done, maybe with none */
  state: 'idle' | 'loading' | 'found' | 'failed';
  places: Place[];
};

const IDLE: PlaceSearch = { state: 'idle', places: [] };

/**
 * Places for what's being typed, as the website's venue search does it: once typing pauses (300 ms), the newest
 * search only (an older answer arriving late is dropped). In dev mode, when the place search can't be reached, the
 * demo's venues stand in, so the list can still be tried.
 */
export function usePlaceSearch(query: string, { near, lang = 'en', off = false }: { near?: { lat: number; lng: number }; lang?: string; off?: boolean } = {}): PlaceSearch {
  // the last answer, and which search it answered
  const [answer, setAnswer] = useState<PlaceSearch & { to: string }>({ ...IDLE, to: '' });
  const q = query.trim();
  const short = off || q.length < MIN_QUERY;
  const lat = near?.lat, lng = near?.lng;
  const asked = `${q}|${lang}|${lat},${lng}`;

  useEffect(() => {
    if (short) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      const at = lat != null && lng != null ? { lat, lng } : undefined;
      try {
        const places = await searchPlaces(q, at, lang, stop.signal);
        if (!stop.signal.aborted) setAnswer({ state: 'found', places, to: asked });
      } catch (e) {
        if (stop.signal.aborted) return;
        if (devMode.on() && e instanceof PlaceSearchError) setAnswer({ state: 'found', places: demoPlaces(q), to: asked });
        else setAnswer({ state: 'failed', places: [], to: asked });
      }
    }, 300);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [q, short, lat, lng, lang, asked]);

  if (short) return IDLE;
  // still looking: what was found for the last words stays in sight meanwhile
  if (answer.to !== asked) return { state: 'loading', places: answer.state === 'found' ? answer.places : [] };
  return answer;
}
