import { useEffect } from 'react';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { api, type NearbyEvent } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { store } from '@/store';
import { useFeedback } from '@/ui/Feedback';

/** A public event that is on, around you, not joined and not told about in the last two days */
async function findNearby(): Promise<NearbyEvent | undefined> {
  if (store.get('nearby') !== '1' || AppState.currentState !== 'active') return;
  // never asks: only looks when location is already allowed
  if (!(await Location.getForegroundPermissionsAsync()).granted) return;
  const { coords } = (await Location.getLastKnownPositionAsync({ maxAge: 300000 }))
    ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  const rough = (n: number) => Math.round(n * 1000) / 1000;
  const { events } = await api.events.nearby(rough(coords.latitude), rough(coords.longitude), 5000);
  const seen = store.getJSON<Record<string, number>>('nearby-seen', {});
  for (const id of Object.keys(seen)) if (Date.now() - seen[id] > 2 * 864e5) delete seen[id];
  const found = events.find((e) => e.live && e.inside && !e.joined && !seen[e.id]);
  if (found) store.setJSON('nearby-seen', { ...seen, [found.id]: Date.now() });
  return found;
}

/**
 * "Public events near me" (the website's assets/nearby.js): while the app is open, says when you're inside a live
 * public event's zone. Mounted once, inside the account and feedback providers.
 */
export function NearbyWatch() {
  const { user } = useAccount();
  const { t } = useI18n();
  const { toast } = useFeedback();
  const verified = !!user?.emailVerified;

  useEffect(() => {
    if (!verified) return;
    let busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      try {
        const found = await findNearby();
        if (found) {
          toast(t('$1 is happening near you', found.name), t('You’re inside its zone, so you can join and add your photos.'),
            { action: { label: t('See it'), onPress: () => router.navigate('/events') } });
        }
      } catch { /* offline or no fix: next time */ } finally { busy = false; }
    };
    const first = setTimeout(check, 2500);
    const every = setInterval(check, 10 * 60000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    return () => { clearTimeout(first); clearInterval(every); sub.remove(); };
  }, [verified]);

  return null;
}
