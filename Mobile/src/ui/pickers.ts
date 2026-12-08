import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

/** Android's own date or time dialog, as a promise: the chosen value, or null when dismissed */
export function pick(value: Date, mode: 'date' | 'time', minimumDate?: Date): Promise<Date | null> {
  return new Promise((resolve) => {
    DateTimePickerAndroid.open({
      value, mode, minimumDate, is24Hour: undefined,
      onChange: (event, date) => resolve(event.type === 'set' && date ? date : null),
    });
  });
}

/** A date, then a time, on the same value */
export async function pickDateTime(value: Date, minimumDate?: Date): Promise<Date | null> {
  const day = await pick(value, 'date', minimumDate);
  if (!day) return null;
  const time = await pick(day, 'time');
  if (!time) return null;
  const out = new Date(day);
  out.setHours(time.getHours(), time.getMinutes(), 0, 0);
  return out;
}

/** YYYY-MM-DD in the phone's time zone (the server's album date) */
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** A birthday, on spinning wheels: a calendar would take dozens of taps to reach the year */
export function pickBirthday(value: Date | null): Promise<Date | null> {
  return new Promise((resolve) => {
    DateTimePickerAndroid.open({
      value: value ?? new Date(2000, 0, 1), mode: 'date', display: 'spinner',
      minimumDate: new Date(1900, 0, 1), maximumDate: new Date(),
      onChange: (event, date) => resolve(event.type === 'set' && date ? date : null),
    });
  });
}
