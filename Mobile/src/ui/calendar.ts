/** The month grid behind the app's date picker. Pure, so it can be checked in Node */

export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Midnight at the start of that day */
export const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * Six weeks of days, Sunday first, that show `month` of `year` (0-11) whole: the last days of the month before
 * and the first of the month after fill the gaps, marked `inMonth: false`. Always 42, so the sheet never jumps.
 */
export function monthGrid(year: number, month: number): { date: Date; inMonth: boolean }[] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    return { date, inMonth: date.getMonth() === month };
  });
}

/** Whether a day can be picked: on or after `min`'s day and on or before `max`'s */
export function allowed(day: Date, min?: Date, max?: Date): boolean {
  const d = dayOf(day).getTime();
  return (!min || d >= dayOf(min).getTime()) && (!max || d <= dayOf(max).getTime());
}

/** The same time of day moved onto another day; the day of the month is kept within that month */
export function onDay(time: Date, day: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes(), 0, 0);
}

/** A month later or earlier, landing on the 1st (moving from 31 Jan doesn't skip February) */
export const shiftMonth = (year: number, month: number, by: number) => {
  const d = new Date(year, month + by, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
};
