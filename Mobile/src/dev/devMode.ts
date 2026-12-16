import { store } from '@/store';
import { demoAnswer, resetDemo } from './demo';

/**
 * Dev mode: look round the whole app signed in as a demo account, without logging in. Every call to the server is
 * answered on the phone from demo data (demo.ts), so nothing reaches api.hexarch.org: no real album, photo or account
 * is read or changed, whatever is pressed. It stays on between launches until it's left (the menu, or Log out).
 *
 * The switch shows in the menu of a development build. In any other build it appears once the Momento button at the
 * top left has been held for three seconds, so people the app is sent to don't come across it.
 */
const KEY = 'dev-mode';
const UNLOCK = 'dev-unlocked';
const listeners = new Set<() => void>();

export const devMode = {
  on: () => store.get(KEY) === '1',
  /** whether the menu offers it */
  offered: () => __DEV__ || store.get(UNLOCK) === '1',
  unlock() { store.set(UNLOCK, '1'); listeners.forEach((fn) => fn()); },
  enter() { resetDemo(); store.set(KEY, '1'); listeners.forEach((fn) => fn()); },
  leave() { store.remove(KEY); listeners.forEach((fn) => fn()); },
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
};

/** The demo server's answer, as fetch would give it, after a moment (as a real call takes) */
export async function demoResponse(path: string, init: RequestInit): Promise<Response> {
  let body: unknown;
  try { body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined; } catch { body = undefined; }
  const { status, data } = demoAnswer((init.method ?? 'GET').toUpperCase(), path, body);
  await new Promise((done) => setTimeout(done, 150));
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
