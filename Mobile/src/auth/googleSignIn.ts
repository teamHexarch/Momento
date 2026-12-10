import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { API_BASE } from '@/api/client';

/**
 * "Continue with Google" (Issue 7). Google won't sign in inside an app's own web view, so this opens the server's
 * Google page in the phone's browser (Server: controllers/authController.js, googleApp*). It comes back to the app
 * through momento://google with a one-time ticket, which only works together with `verifier`, the secret made here
 * before the browser opened (the server got only its SHA-256). The app then signs in with POST /api/auth/google/app.
 */
export type GoogleTicket = { ticket: string; verifier: string; until: number };

/** Where Google sends the person back: also the app route src/app/google.tsx, which just returns to this screen */
const RETURN = 'momento://google';
/** The server keeps a ticket for 10 minutes; a little less here */
const TICKET_MS = 9 * 60000;

/** The ?a=b&c=d of a link (React Native's URL doesn't fully read custom-scheme links) */
const query = (url: string): Record<string, string> => Object.fromEntries(
  (url.split('?')[1] ?? '').split('#')[0].split('&').filter(Boolean).map((kv) => kv.split('=').map((x) => decodeURIComponent(x.replace(/\+/g, ' '))) as [string, string]),
);
const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const toBase64Url = (b64: string) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** The browser trip. `null` when the person closed it; throws 'cancelled' or 'failed' when Google or the server says so. */
export async function googleTicket(): Promise<GoogleTicket | null> {
  const verifier = toHex(Crypto.getRandomBytes(32));
  const challenge = toBase64Url(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
  const result = await WebBrowser.openAuthSessionAsync(`${API_BASE}/api/auth/google/app/start?challenge=${challenge}`, RETURN, { showInRecents: false });
  if (result.type !== 'success') return null;
  const params = query(result.url);
  const ticket = params.ticket;
  if (!ticket) throw new Error(params.error === 'cancelled' ? 'cancelled' : 'failed');
  return { ticket, verifier, until: Date.now() + TICKET_MS };
}
