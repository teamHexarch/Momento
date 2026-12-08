import { useCallback, useEffect, useRef, useState } from 'react';
import * as ExpoLocation from 'expo-location';
import { api, type NearbyEvent } from '@/api';
import { t } from '@/i18n';
import { currentLocation, LocationError } from '@/join/location';
import { store } from '@/store';
import { DEFAULT_RANGE, distanceM, fmtRange, isRange, type Spot } from './geo';

const RANGE_KEY = 'scan-range';
const MIN_SCAN_MS = 1600;   // the flight and the ring: results never land mid-flight
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

export type ScanState =
  | { kind: 'idle' }
  | { kind: 'scanning'; label: string }
  | { kind: 'done'; label: string }
  | { kind: 'error'; title: string; text: string; reason?: LocationError['reason'] | 'network' };

/**
 * The website's scan (events.js look(), approximateArea(), following) for the app: how far to look (remembered),
 * where to look from (you, a place you searched, or your rough area from the internet connection), and
 * following you as you move, which scans again once you've gone far enough.
 */
export function useScan() {
  const saved = Number(store.get(RANGE_KEY));
  const [rangeM, setRangeM] = useState(isRange(saved) ? saved : DEFAULT_RANGE);
  const [at, setAt] = useState<Spot | null>(null);
  const [me, setMe] = useState<Spot | null>(null);
  const [events, setEvents] = useState<NearbyEvent[]>([]);
  const [state, setState] = useState<ScanState>({ kind: 'idle' });
  const [following, setFollowing] = useState(false);
  const req = useRef(0);
  const last = useRef<{ at: Spot; label: string } | null>(null);
  const watch = useRef<ExpoLocation.LocationSubscription | null>(null);

  const look = useCallback(async (spot: Spot, label: string, radius: number, { quiet = false } = {}) => {
    const n = ++req.current;
    last.current = { at: spot, label };
    if (!quiet) { setAt(spot); setEvents([]); setState({ kind: 'scanning', label }); }
    try {
      const [r] = await Promise.all([api.events.nearby(spot.lat, spot.lng, radius), wait(quiet ? 0 : MIN_SCAN_MS)]);
      if (n !== req.current) return;   // a newer scan has started
      if (quiet) setAt(spot);
      setEvents([...r.events].sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0)));   // the closest first
      setState({ kind: 'done', label });
    } catch (e) {
      if (n !== req.current) return;
      setState({ kind: 'error', reason: 'network', title: t('Couldn’t look for events'), text: e instanceof Error ? e.message : String(e) });
    }
  }, []);

  const stopFollowing = useCallback(() => { watch.current?.remove(); watch.current = null; setFollowing(false); }, []);
  useEffect(() => stopFollowing, [stopFollowing]);

  /** Scan around where you are now */
  const useMyLocation = useCallback(async (radius = rangeM) => {
    setState({ kind: 'scanning', label: t('you') });
    try {
      const fix = await currentLocation();
      const spot: Spot = { lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy };
      setMe(spot);
      await look(spot, t('you'), radius);
    } catch (e) {
      if (e instanceof LocationError) setState({ kind: 'error', reason: e.reason, title: t('Couldn’t use your location'), text: e.message });
      else setState({ kind: 'error', reason: 'network', title: t('Couldn’t look for events'), text: e instanceof Error ? e.message : String(e) });
    }
  }, [look, rangeM]);

  /** Roughly where you are from your internet connection (the nearest town): 5 km around it */
  const useApproxArea = useCallback(async () => {
    stopFollowing();
    setState({ kind: 'scanning', label: t('your area') });
    try {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
      const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: ctl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error();
      const r = (await res.json()) as { latitude?: string; longitude?: string; city?: string };
      const spot: Spot = { lat: Number(r.latitude), lng: Number(r.longitude), approx: true };
      if (!Number.isFinite(spot.lat) || !Number.isFinite(spot.lng)) throw new Error();
      setRangeM(5000);
      await look(spot, r.city || t('your area'), 5000);
    } catch {
      setState({ kind: 'error', reason: 'network', title: t('Couldn’t find your area'), text: t('Search a town or place above.') });
    }
  }, [look, stopFollowing]);

  /** Look around somewhere else (a place from the search) */
  const lookAt = useCallback((spot: Spot, label: string) => { stopFollowing(); return look(spot, label, rangeM); }, [look, rangeM, stopFollowing]);

  /** How far to look: remembered, and scans again from wherever you last looked */
  const changeRange = useCallback((m: number) => {
    if (!isRange(m)) return;
    setRangeM(m);
    store.set(RANGE_KEY, String(m));
    if (last.current) look(last.current.at, last.current.label, m);
  }, [look]);

  /** Following you: the dot moves as you move, and it scans again once you've gone a quarter of the range */
  const follow = useCallback(async () => {
    if (watch.current) { stopFollowing(); return; }
    try {
      const perm = await ExpoLocation.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new LocationError('denied', t('Allow location to follow where you are.'));
      setFollowing(true);
      watch.current = await ExpoLocation.watchPositionAsync(
        { accuracy: ExpoLocation.Accuracy.High, distanceInterval: 15, timeInterval: 5000 },
        (p) => {
          const spot: Spot = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy ?? undefined };
          setMe(spot);
          const from = last.current;
          const r = Number(store.get(RANGE_KEY)) || DEFAULT_RANGE;
          if (!from || from.at.approx || from.label !== t('you') || distanceM(from.at, spot) > Math.max(150, r / 4)) {
            look(spot, t('you'), r, { quiet: !!from && from.label === t('you') });
          }
        },
      );
    } catch (e) {
      stopFollowing();
      setState({ kind: 'error', reason: e instanceof LocationError ? e.reason : 'failed', title: t('Couldn’t use your location'), text: e instanceof Error ? e.message : String(e) });
    }
  }, [look, stopFollowing]);

  const summary = (() => {
    if (state.kind !== 'done') return '';
    const live = events.filter((e) => e.live).length;
    const exact = at?.approx ? ` ${t('This is your approximate area, from your internet connection.')}` : '';
    if (!events.length) return t('Nothing public within $1 of $2 right now.', fmtRange(rangeM), state.label) + exact;
    const head = t(events.length === 1 ? '%1 event within $2 of $3' : '%1 events within $2 of $3', events.length, fmtRange(rangeM), state.label);
    return `${head}${live ? t(', %1 happening now', live) : ''}.${exact}`;
  })();

  return { rangeM, changeRange, at, me, events, state, summary, following, follow, useMyLocation, useApproxArea, lookAt };
}
