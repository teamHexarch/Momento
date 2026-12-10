import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, onSignedOut, type Config, type User } from '@/api';
import { clearCookies } from '../../modules/momento-cookies';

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
      if (err instanceof ApiError && err.status === 0) {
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
    return onSignedOut(() => setUser(null));
  }, [refresh]);

  const logout = useCallback(async () => {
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
