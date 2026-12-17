/**
 * How early an event's uploads open: minutes before it starts. The server takes any whole number from 0 to 1440
 * (albumController.js readEventFields), so a time picked by hand works as well as the presets.
 * No imports here: the tests read this file with plain Node.
 */
export const LEADS = [0, 30, 60, 120, 1440];
export const MAX_LEAD = 1440;

export const isPreset = (lead: number) => LEADS.includes(lead);

/** When uploads open for an event starting at `startsAt` */
export const opensAt = (startsAt: Date, lead: number) => new Date(startsAt.getTime() - lead * 60000);

/** The lead for uploads opening at `opens`: whole minutes before the start, kept within what the server takes */
export function leadFor(startsAt: Date, opens: Date): number {
  const min = Math.round((startsAt.getTime() - opens.getTime()) / 60000);
  return Math.min(Math.max(min, 0), MAX_LEAD);
}

/** The earliest and latest times a picked opening may be: from a day before the start to the start */
export const openingRange = (startsAt: Date) => ({ min: opensAt(startsAt, MAX_LEAD), max: new Date(startsAt) });
