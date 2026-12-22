import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api, API_BASE, ApiError, onSignedOut, type Config, type User } from '@/api';
import { clearCookies, cookieHeader, storeSetCookie } from '../../modules/momento-cookies';
import { devMode } from '@/dev/devMode';
import { store } from '@/store';
import * as SecureStore from 'expo-secure-store';
import { forget, ownsSession, loggedOut, noSessionCookie, remember, sessionCookie, tokenFromCookies, type SavedAccount } from './accountList';

const SECURE = API_BASE.startsWith('https:');
const LIST_KEY = 'momento.accounts.v1';
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
function loadAccounts(): SavedAccount[] {
  try {
    const saved = JSON.parse(SecureStore.getItem(LIST_KEY, options) ?? '[]');
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}

type Account = {
  /** undefined while the first check runs, null when signed out */
  user: User | null | undefined;
  config: Config | null;
  /** true when the server couldn't be reached at start */
  offline: boolean;
  refresh: () => Promise<User | null>;
  setUser: (u: User | null) => void;
  /**
   * Logs out of this account only; another account still logged in on this phone takes over (returned), unless
   * `takeOver` is false: while photos are still uploading, the rest of the queue mustn't go out as someone else
   */
  logout: (o?: { takeOver?: boolean }) => Promise<SavedAccount | null>;
  /** The accounts kept on this phone (Audit #2, Issue 6), the one in use included */
  accounts: SavedAccount[];
  /** Use another account kept on this phone: 'ok', or 'logged-out' when its login has ended (log in to it again) */
  switchAccount: (id: string) => Promise<'ok' | 'logged-out'>;
  /** Keep the account in use waiting, and go to the login screen for another one */
  addAccount: () => void;
};
const Ctx = createContext<Account | null>(null);

/** Who is signed in (GET /api/auth/me), and the server's public settings (GET /api/config) */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [config, setConfig] = useState<Config | null>(null);
  const [offline, setOffline] = useState(false);
  const [accounts, setAccounts] = useState<SavedAccount[]>(loadAccounts);
  const list = useRef(accounts);
  const saveList = useCallback((next: SavedAccount[]) => {
    try {
      SecureStore.setItem(LIST_KEY, JSON.stringify(next), options);
    } catch {
      // Never fall back to plaintext. Drop waiting logins if storage is unavailable.
      next = next.map(({ id, name, email, avatarUrl, usedAt }) => ({ id, name, email, avatarUrl, usedAt }));
      void SecureStore.deleteItemAsync(LIST_KEY, options).catch(() => {});
    }
    list.current = next;
    setAccounts(next);
  }, []);
  // who is in use, updated at once (state only changes on the next render), so a step right after a switch or a
  // log out doesn't put the account just left back on the list
  const current = useRef<User | null | undefined>(undefined);
  useLayoutEffect(() => { current.current = user; }, [user]);
  const put = useCallback((u: User | null | undefined) => { current.current = u; setUser(u); }, []);

  const refresh = useCallback(async () => {
    try {
      const { user: u } = await api.auth.me();
      setUser(u ?? null);
      setOffline(false);
      return u ?? null;
    } catch (err) {
      // no connection, or the server failing for a moment (5xx): that says nothing about the login, so keep it
      if (err instanceof ApiError && (err.status === 0 || err.status >= 500)) {
        setOffline(true);
        setUser((cur) => (cur === undefined ? null : cur));
        return null;
      }
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
    api.config().then(setConfig).catch(() => {});
    // the login ended (logged out elsewhere, expired): keep the account in the list, to log back in to
    const off = onSignedOut(() => {
      const who = current.current;
      if (who && !devMode.on()) saveList(loggedOut(list.current, who.id));
      put(null);
    });
    // entering or leaving dev mode: ask again who this is (the demo account, or the real one)
    const offDev = devMode.subscribe(() => { setUser(undefined); refresh(); api.config().then(setConfig).catch(() => {}); });
    return () => { off(); offDev(); };
  }, [put, refresh, saveList]);

  // Whoever logs in (or is found logged in) is kept on this phone's list, newest first. Not the demo account.
  useEffect(() => {
    if (!user || devMode.on()) return;
    saveList(remember(loggedOut(list.current, user.id), user, undefined, Date.now()));
  }, [user?.id, user?.name, user?.email, user?.avatarUrl, saveList]); // eslint-disable-line react-hooks/exhaustive-deps

  // for the next start, which has to know before the account check has answered (Home's opening). Without a connection
  // nothing is known, so what was known stays
  useEffect(() => {
    if (user === undefined || offline) return;
    store.set('signed-in', user && user.emailVerified !== false ? '1' : '0');
  }, [user, offline]);

  /** Put the account in use aside with its current login, and take the login out of the cookie store */
  const stash = useCallback(() => {
    const who = current.current;
    if (who) {
      const cookies = cookieHeader(API_BASE);
      const token = ownsSession(who.id, who.id, cookies) ? tokenFromCookies(cookies) : undefined;
      saveList(remember(loggedOut(list.current, who.id), who, token, Date.now()));
    }
    storeSetCookie(API_BASE, noSessionCookie(SECURE));
    current.current = null;
  }, [saveList]);

  const switchAccount = useCallback(async (id: string): Promise<'ok' | 'logged-out'> => {
    const to = list.current.find((a) => a.id === id);
    if (!to || devMode.on()) return 'logged-out';
    if (current.current?.id === id) return 'ok';
    stash();
    const cookie = to.token ? sessionCookie(to.token, Date.now(), SECURE) : null;
    if (!cookie) { saveList(loggedOut(list.current, id)); put(null); return 'logged-out'; }
    storeSetCookie(API_BASE, cookie);
    put(undefined);   // the loading screen, rather than a moment of the last account's pages
    const u = await refresh();
    if (u?.id === id) return 'ok';
    // its login had ended on the server (or the cookie belonged to someone else): log in to it again
    saveList(loggedOut(list.current, id));
    if (u) { storeSetCookie(API_BASE, noSessionCookie(SECURE)); put(null); }
    return 'logged-out';
  }, [put, refresh, saveList, stash]);

  const addAccount = useCallback(() => {
    if (devMode.on()) return;
    stash();
    put(null);
  }, [put, stash]);

  // The server couldn't be reached (no signal at start, or it was busy): the login on this phone is still good, so
  // ask again every 15 seconds, and as soon as the app comes back to the front, instead of staying logged out
  useEffect(() => {
    if (!offline) return;
    const again = () => { refresh(); api.config().then(setConfig).catch(() => {}); };
    const timer = setInterval(again, 15000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') again(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [offline, refresh]);

  const logout = useCallback(async ({ takeOver = true }: { takeOver?: boolean } = {}): Promise<SavedAccount | null> => {
    // logging out of the demo account leaves dev mode, and doesn't touch the real login
    if (devMode.on()) { devMode.leave(); return null; }
    const who = current.current;
    try { await api.auth.logout(); } finally {
      // The server ends this login only (other phones, and the other accounts here, stay logged in). Clearing the
      // store as well leaves nothing of it behind on a shared phone; the waiting accounts' logins are in the list.
      clearCookies();
      if (who) saveList(forget(list.current, who.id));
      put(null);
    }
    // another account still logged in here takes over
    if (!takeOver) return null;
    for (const next of list.current.filter((a) => a.token)) {
      if ((await switchAccount(next.id)) === 'ok') return next;
    }
    return null;
  }, [put, saveList, switchAccount]);

  const value = useMemo(() => ({ user, config, offline, refresh, setUser, logout, accounts, switchAccount, addAccount }),
    [user, config, offline, refresh, logout, accounts, switchAccount, addAccount]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAccount(): Account {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAccount outside AccountProvider');
  return v;
}
