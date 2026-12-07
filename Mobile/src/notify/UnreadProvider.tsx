import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { store } from '@/store';
import { announceNew } from './announce';
import { registerBackgroundCheck, unregisterBackgroundCheck } from './background';

/**
 * The unread count for the bell, checked every 60 s while the app is open (as the site does), plus a phone
 * notification when new ones arrive. The server only sends Web Push to browsers, so this checking is how the
 * app hears about new photos and join requests; a background task (best effort, about every 15 minutes) does
 * the same while the app is closed.
 */
type Unread = { unread: number; refresh: () => Promise<void>; setUnread: (n: number) => void };
const Ctx = createContext<Unread | null>(null);

export function UnreadProvider({ children }: { children: ReactNode }) {
  const { user } = useAccount();
  const [unread, setUnread] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const signedIn = !!user && user.emailVerified !== false;

  const refresh = useCallback(async () => {
    if (!signedIn) return;
    try {
      const { unread: n } = await api.notifications.unread();
      setUnread((before) => {
        if (n > before) announceNew().catch(() => {});
        return n;
      });
    } catch { /* offline: try again next time */ }
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn) { setUnread(0); unregisterBackgroundCheck().catch(() => {}); return; }
    // Nothing from before this login is announced as new
    if (!store.get('announced-at')) store.set('announced-at', new Date().toISOString());
    registerBackgroundCheck().catch(() => {});
    refresh();
    const start = () => { if (!timer.current) timer.current = setInterval(refresh, 60000); };
    const stop = () => { if (timer.current) clearInterval(timer.current); timer.current = null; };
    start();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { refresh(); start(); } else stop(); });
    return () => { stop(); sub.remove(); };
  }, [signedIn, refresh]);

  const value = useMemo(() => ({ unread, refresh, setUnread }), [unread, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUnread(): Unread {
  const v = useContext(Ctx);
  if (!v) throw new Error('useUnread outside UnreadProvider');
  return v;
}
