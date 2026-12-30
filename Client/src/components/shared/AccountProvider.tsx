'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { onLegacyReady } from '@/lib/legacy';
import { api } from '@/lib/api';

/** Which emails a person gets. Pages differ in the defaults they assume (see NOTIFY below) */
export type Notify = { photos: boolean; closing: boolean; recap: boolean; activity?: boolean; feedback?: boolean };
/** The signed-in person, as the server sends it (GET /api/auth/me), plus whatever the pages have updated */
export type Account = { name: string; email: string; notify: Notify; [k: string]: unknown };

/** The notification defaults the pages have always assumed. My albums, Settings and Social also list `activity: true`;
 *  Home and Support never did (`activity` prop). */
const NOTIFY: Notify = { photos: true, closing: true, recap: false, feedback: true };

const AKEY = 'momento-account';
/** Set while the server has said nobody is signed in (this tab), so the next page can start with the guest header */
const GKEY = 'momento-guest';
/** Kept on this device while the server says someone is signed in (wiped on log out by api.js forget()): the next page, in any
 *  tab, doesn't draw its signed-out version first (html.was-in, headScripts.ts) */
const WKEY = 'momento-was-in';
const AccountContext = createContext<Account | null>(null);

/** The signed-in person, or null (also while the page is still asking the server) */
export const useAccount = () => useContext(AccountContext);

/**
 * The account: who is signed in, kept for the tab (sessionStorage 'momento-account'), shared by every page.
 * Replaces the account part of the old shared script and provides window.Momento.account and Momento.sessionReady
 * for the old scripts (about 56 places) until they are converted.
 *
 * As before: on start-up the page asks the server who is signed in (GET /api/auth/me) and sets or clears the account;
 * Momento.sessionReady is that request. The answer is applied once every old script has loaded and registered its
 * listeners (the old script only started asking once it ran, so no script ever saw the answer before it was listening).
 */
export default function AccountProvider({ activity = false, children }: { activity?: boolean; children: React.ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);

  useEffect(() => {
    const notify: Notify = activity ? { ...NOTIFY, activity: true } : NOTIFY;
    const norm = (a: Partial<Account> | null): Account | null =>
      a && ({ name: '', email: '', ...a, notify: { ...notify, ...(a.notify || {}) } } as Account);
    const listeners = new Set<(a: Account | null) => void>();
    let current: Account | null = null;
    const persist = () => {
      try {
        if (current) { sessionStorage.setItem(AKEY, JSON.stringify(current)); sessionStorage.removeItem(GKEY); localStorage.setItem(WKEY, '1'); }
        else { sessionStorage.removeItem(AKEY); sessionStorage.removeItem('momento-user'); sessionStorage.setItem(GKEY, '1'); localStorage.removeItem(WKEY); localStorage.removeItem('momento-quiet'); }
      } catch {}
    };
    const root = document.documentElement;
    const emit = () => {
      root.classList.toggle('has-account', !!current);
      root.classList.toggle('is-guest', !current);
      setAccount(current); listeners.forEach((fn) => fn(current));
    };

    // Signed in earlier in this tab: the header and the page show that account now, as the first paint already did
    // (html.has-account, headScripts.ts), rather than "signed out" until the server answers below. Only what React
    // draws uses it; the old scripts still get the account when the server has confirmed it, as before.
    try {
      const saved = JSON.parse(sessionStorage.getItem(AKEY) || 'null');
      if (saved) setAccount(norm(saved));
    } catch {}
    const store = {
      get: () => current,
      set(patch: Partial<Account>) {
        current = norm({ ...(current || {}), ...patch, notify: { ...(current && current.notify), ...patch.notify } as Notify });
        persist(); emit();
        return current;
      },
      clear() { current = null; persist(); emit(); },
      onChange(fn: (a: Account | null) => void) { listeners.add(fn); },
      /** An account with every field at its default: what the settings window shows when there is no account */
      blank: () => norm({}) as Account,
    };

    const w = window as unknown as { Momento?: Record<string, unknown> };
    const M = (w.Momento ||= {});
    M.account = store;
    let live = true;
    let said = false;   // the server's answer, before the page has been told (sessionReady waits for every old script)
    const asked = api.auth.me();
    // No answer (offline, or none within 15 s): the header stops waiting and offers Log in after all (html.was-in, home.css)
    const noAnswer = () => root.classList.add('no-answer');
    const late = setTimeout(noAnswer, 15000);
    asked.then(({ user }) => { said = !!user; clearTimeout(late); }, () => { clearTimeout(late); noAnswer(); });
    M.sessionReady = asked.then(({ user }) => new Promise((resolve) => {
      onLegacyReady(() => {
        if (live) { if (user) store.set(user as Partial<Account>); else store.clear(); }
        resolve(user);
      });
    }));
    (M.sessionReady as Promise<unknown>).catch(() => {});
    // For a button that needs an account (create, join, new group): is someone signed in? On a slow connection the page is
    // ready before the server has said, so the button waits for that answer, showing that it's working ([data-waiting] in
    // glass.css), instead of asking a signed-in person to log in. null: an earlier press is still waiting, so ignore this one.
    // (No answer at all, or none within 15 s: false, as when nobody is signed in. Only the scripts still loading by then: the
    // server's answer counts)
    let waiting = false;
    M.signedIn = async (from?: Element | null): Promise<boolean | null> => {
      if (waiting) return null;
      if (current) return true;
      waiting = true;
      from?.setAttribute('aria-busy', 'true'); from?.setAttribute('data-waiting', '');
      try { await Promise.race([M.sessionReady, new Promise((done) => setTimeout(done, 15000))]); }
      catch {}
      finally { waiting = false; from?.removeAttribute('aria-busy'); from?.removeAttribute('data-waiting'); }
      return !!current || said;
    };
    return () => { live = false; clearTimeout(late); if (M.account === store) delete M.account; };
  }, [activity]);

  return <AccountContext.Provider value={account}>{children}</AccountContext.Provider>;
}
