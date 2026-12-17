/**
 * An event's sharing zone: how close to the venue people must be to join from the Social page (a public event), or
 * with the code when Venue check is on. Not how far away it can be found: Social lists public events up to 10 km from
 * whoever is looking, whatever their zone. The server takes whole metres from 1 to 10 km for a new event
 * (albumController.js readEventFields); the slider moves in half kilometres, as the website's does.
 * No imports here: the tests read this file with plain Node.
 */
export const ZONE_KM = { min: 1, max: 10, step: 0.5 } as const;
export const DEFAULT_ZONE_M = 1000;

/** The slider's kilometres as the server's metres: a whole number, within what it takes */
export function zoneMetres(km: number): number {
  const steps = Math.round((Math.min(ZONE_KM.max, Math.max(ZONE_KM.min, km)) - ZONE_KM.min) / ZONE_KM.step);
  return Math.round((ZONE_KM.min + steps * ZONE_KM.step) * 1000);
}
