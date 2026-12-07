import * as ExpoLocation from 'expo-location';
import type { Location } from '@/api';
import { t } from '@/i18n';

export class LocationError extends Error {
  reason: 'denied' | 'off' | 'failed';
  constructor(reason: 'denied' | 'off' | 'failed', message: string) {
    super(message);
    this.reason = reason;
  }
}

/**
 * The phone's position for a venue check: asks for location once (while the app is open only), then takes a
 * fresh, accurate fix. The server wants it less than 2 minutes old, so it's never a cached one.
 */
export async function currentLocation(): Promise<Location> {
  const perm = await ExpoLocation.requestForegroundPermissionsAsync();
  if (!perm.granted) {
    throw new LocationError('denied', perm.canAskAgain
      ? t('Allow location to check you’re at the event.')
      : t('Location is off for Momento. Turn it on in your phone’s settings to join this event.'));
  }
  if (!(await ExpoLocation.hasServicesEnabledAsync())) {
    throw new LocationError('off', t('Turn on your phone’s location, then try again.'));
  }
  try {
    const fix = await ExpoLocation.getCurrentPositionAsync({ accuracy: ExpoLocation.Accuracy.High });
    return {
      lat: fix.coords.latitude, lng: fix.coords.longitude,
      accuracy: Math.max(0, fix.coords.accuracy ?? 100), timestamp: Date.now(),
    };
  } catch {
    throw new LocationError('failed', t('Couldn’t find where you are. Step outside or near a window, then try again.'));
  }
}
