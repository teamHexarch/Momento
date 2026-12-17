/**
 * The accounts kept on this phone, for Switch account (Audit #2, Issue 6). Pure: no React Native here, so
 * tests/accounts.test.ts can run it.
 *
 * Each account keeps its own login: the server's `momento_session` cookie, a signed token that only works for that
 * one login (Server/src/utils/session.js). The one in use lives in Android's cookie store as before; the others wait
 * here until switched back to. A waiting token is never sent, so the server never rotates it and it stays the
 * current one; it ends on its own after a week unused, like any login, and then that account shows as logged out.
 */
export const SESSION_COOKIE = 'momento_session';
export const MAX_ACCOUNTS = 5;

export type SavedAccount = {
  id: string; name: string; email: string; avatarUrl?: string;
  /** this account's login, while it's waiting; none once it has logged out or ended */
  token?: string;
  /** when it was last the one in use (ms), newest first */
  usedAt: number;
};

type Who = { id: string; name: string; email: string; avatarUrl?: string };

/** Keep this account (and, when given, its login), as the one most recently used; at most MAX_ACCOUNTS */
export function remember(list: SavedAccount[], who: Who, token: string | undefined, now: number): SavedAccount[] {
  const old = list.find((a) => a.id === who.id);
  const entry: SavedAccount = {
    id: who.id, name: who.name, email: who.email, ...(who.avatarUrl && { avatarUrl: who.avatarUrl }),
    ...((token || old?.token) && { token: token || old?.token }), usedAt: now,
  };
  return [entry, ...list.filter((a) => a.id !== who.id)].slice(0, MAX_ACCOUNTS);
}

/** Take the account off this phone (Log out) */
export function forget(list: SavedAccount[], id: string): SavedAccount[] {
  return list.filter((a) => a.id !== id);
}

/** Its login ended (logged out elsewhere, expired): keep the account to log back in to, without the token */
export function loggedOut(list: SavedAccount[], id: string): SavedAccount[] {
  return list.map((a) => (a.id === id ? { id: a.id, name: a.name, email: a.email, ...(a.avatarUrl && { avatarUrl: a.avatarUrl }), usedAt: a.usedAt } : a));
}

/** The other accounts, newest first: the ones still logged in, then the ones to log back in to */
export function others(list: SavedAccount[], currentId: string | undefined): SavedAccount[] {
  return list.filter((a) => a.id !== currentId).sort((a, b) => Number(!!b.token) - Number(!!a.token) || b.usedAt - a.usedAt);
}

/** The login token in a Cookie header ("a=1; momento_session=xyz"), or '' */
export function tokenFromCookies(header: string): string {
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SESSION_COOKIE) return rest.join('=');
  }
  return '';
}

/** When a token ends (seconds), from its signed payload; 0 when it can't be read */
export function tokenExpiry(token: string): number {
  const exp = claims(token)?.exp;
  return typeof exp === 'number' ? exp : 0;
}

function claims(token: string): { sub?: unknown; exp?: unknown } | null {
  try {
    const part = token.split('.')[1] ?? '';
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (part.length % 4)) % 4));
    return JSON.parse(json);
  } catch { return null; }
}

/**
 * The Set-Cookie line that puts a waiting login back, as the server itself sets it (httpOnly, Lax, path /), or null
 * when it has already ended. `secure` follows the address (https).
 */
export function sessionCookie(token: string, nowMs: number, secure: boolean): string | null {
  const left = tokenExpiry(token) - Math.floor(nowMs / 1000);
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token) || left <= 60) return null;
  return `${SESSION_COOKIE}=${token}; Max-Age=${left}; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}

/** The Set-Cookie line that takes the login out of the cookie store (to log in to another account) */
export function noSessionCookie(secure: boolean): string {
  return `${SESSION_COOKIE}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}

// Local consistency check only. The server still validates the signature and session.
export function ownsSession(owner: string, current: string | undefined, cookies: string): boolean {
  const sessions = cookies.split(';').filter((part) => part.trim().startsWith(SESSION_COOKIE + '='));
  return !!owner && owner === current && sessions.length === 1 && claims(tokenFromCookies(cookies))?.sub === owner;
}
