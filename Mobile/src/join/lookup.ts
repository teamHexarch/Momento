/** No imports here: the tests read this file with plain Node */
export type LookupProblem = 'unknown' | 'offline' | 'other';

/** Why a code's album could not be found: nobody has that code, there is no connection, or something else (the server says what) */
export function lookupProblem(error: unknown): LookupProblem {
  const status = (error as { status?: number } | null)?.status;
  if (status === 0) return 'offline';
  return status === 404 || status === 400 ? 'unknown' : 'other';
}

/** What the code field shows: the letters typed, the album being looked for, or what went wrong */
export type LookupState = { at: 'typing' } | { at: 'checking' } | { at: 'problem'; problem: LookupProblem; said?: string };

/** An album found before its page opens (Home looks a code up as it is typed): the page takes it once, so it opens filled in */
let found: { code: string; album: unknown } | null = null;
export const keepFound = (code: string, album: unknown) => { found = { code, album }; };
export function takeFound<T>(code: string): T | null {
  const f = found;
  found = null;
  return f?.code === code ? (f.album as T) : null;
}
