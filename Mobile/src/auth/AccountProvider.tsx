import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api, ApiError, onSignedOut, type Config, type User } from '@/api';
import { clearCookies } from '../../modules/momento-cookies';
import { devMode } from '@/dev/devMode';

type Account = {
  /** undefined while the first check runs, null when signed out */
  user: User | null | undefined;
  config: Config | null;
  /** true when the server couldn't be reached at start */
  offline: boolean;
  refresh: () => Promise<User | null>;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
};
const Ctx = createContext<Account | null>(null);

/** Who is signed in (GET /api/auth/me), and the server's public settings (GET /api/config) */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [config, setConfig] = useState<Config | null>(null);
  const [offline, setOffline] = useState(false);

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
    refresh();
    api.config().then(setConfig).catch(() => {});
    const off = onSignedOut(() => setUser(null));
    // entering or leaving dev mode: ask again who this is (the demo account, or the real one)
    const offDev = devMode.subscribe(() => { setUser(undefined); refresh(); api.config().then(setConfig).catch(() => {}); });
    return () => { off(); offDev(); };
  }, [refresh]);

  // The server couldn't be reached (no signal at start, or it was busy): the login on this phone is still good, so
  // ask again every 15 seconds, and as soon as the app comes back to the front, instead of staying logged out
  useEffect(() => {
    if (!offline) return;
    const again = () => { refresh(); api.config().then(setConfig).catch(() => {}); };
    const timer = setInterval(again, 15000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') again(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [offline, refresh]);

  const logout = useCallback(async () => {
    // logging out of the demo account leaves dev mode, and doesn't touch the real login
    if (devMode.on()) { devMode.leave(); return; }
    try { await api.auth.logout(); } finally {
      // The server clears the cookie; clearing the store as well leaves nothing behind on a shared phone
      clearCookies();
      setUser(null);
    }
  }, []);

  const value = useMemo(() => ({ user, config, offline, refresh, setUser, logout }), [user, config, offline, refresh, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAccount(): Account {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAccount outside AccountProvider');
  return v;
}
