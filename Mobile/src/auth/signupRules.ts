/**
 * The sign-up rules, as on the website (Client/src/components/home/authLogic.ts). The server checks them again.
 * No imports here: the tests read this file with plain Node.
 */

/** Whole years from a YYYY-MM-DD birthday to today, or null when it isn't a date */
export function ageOf(iso: string, now = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  let age = now.getFullYear() - +m[1];
  if (now.getMonth() + 1 < +m[2] || (now.getMonth() + 1 === +m[2] && now.getDate() < +m[3])) age--;
  return age;
}

/** 16 and 17 need a parent or guardian's OK */
export const needsGuardian = (age: number | null) => age !== null && age >= 16 && age < 18;

export type SignupFields = { name: string; email: string; password: string; birthDate: string; guardianOk: boolean };
/** What's wrong; the sign-up screen has the words for each */
export type SignupProblem = 'name' | 'email' | 'password' | 'birthDate' | 'tooYoung' | 'guardian';

/** The first thing to fix, in the order of the form, or null */
export function checkSignup(f: SignupFields, now = new Date()): SignupProblem | null {
  if (!f.name.trim()) return 'name';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return 'email';
  if (f.password.length < 8) return 'password';
  const age = ageOf(f.birthDate, now);
  if (age === null || age > 120 || age < 0) return 'birthDate';
  if (age < 16) return 'tooYoung';
  if (needsGuardian(age) && !f.guardianOk) return 'guardian';
  return null;
}
