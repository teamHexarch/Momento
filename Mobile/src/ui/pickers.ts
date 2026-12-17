import { openPicker } from './DatePicker';

/** The app's own date or time sheet (DatePicker.tsx), as a promise: the chosen value, or null when put away */
export function pick(value: Date, mode: 'date' | 'time', minimumDate?: Date): Promise<Date | null> {
  return openPicker({ mode, value, min: minimumDate });
}

/** A date and its time, on one sheet */
export function pickDateTime(value: Date, minimumDate?: Date, maximumDate?: Date): Promise<Date | null> {
  return openPicker({ mode: 'datetime', value, min: minimumDate, max: maximumDate });
}

/** YYYY-MM-DD in the phone's time zone (the server's album date) */
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** A birthday: the same calendar, opening on the list of years, since it's decades back */
export function pickBirthday(value: Date | null): Promise<Date | null> {
  return openPicker({ mode: 'date', value: value ?? new Date(2000, 0, 1), min: new Date(1900, 0, 1), max: new Date(), years: !value });
}
