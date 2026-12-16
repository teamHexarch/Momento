import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { demoResponse, devMode } from '@/dev/devMode';

/**
 * How the app talks to the Momento server.
 *
 * The login is the server's HttpOnly cookie `momento_session` (Server/src/utils/session.js). On Android, React
 * Native's fetch keeps it in the system cookie store (shared with Image and the WebView), sends it with every
 * request and saves the new one when the server rotates it (every 12 hours). So nothing here touches the cookie;
 * copying it by hand would lose a rotation, and the server treats an old cookie reused after 2 minutes as stolen.
 *
 * Native requests carry no Origin header, so the server's CORS and same-origin write checks let them through.
 */
export const API_BASE = 'https://api.hexarch.org';
/** The website: sign-up's robot box runs under its address, and the Terms and email links point there */
export const SITE = 'https://momento.hexarch.org';

const version = Constants.expoConfig?.version ?? '0';
/** The server names the device from this ("Android • Browser" in the device list) */
export const USER_AGENT = `Momento/${version} (${Platform.OS === 'android' ? 'Android' : Platform.OS === 'ios' ? 'iPhone' : Platform.OS}; app)`;

/** A failed call. `message` is written for people; `status` 0 means the server couldn't be reached */
export class ApiError extends Error {
  status: number;
  code?: string;
  data: Record<string, unknown>;
  constructor(message: string, status: number, code?: string, data: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export type RequestOptions = RequestInit & { timeoutMs?: number };

/** Turn a relative API path into a full address; full addresses (photo URLs from the server) pass through */
export const apiUrl = (path: string) => (/^https?:/i.test(path) ? path : API_BASE + path);

/** Listeners told when the server says the login is gone (401), so the app can show the login screen */
const signedOutListeners = new Set<() => void>();
export function onSignedOut(fn: () => void): () => void {
  signedOutListeners.add(fn);
  return () => signedOutListeners.delete(fn);
}

/** The raw call: the Response, after the network part. Throws ApiError(status 0) when offline */
export async function rawRequest(path: string, init: RequestOptions = {}): Promise<Response> {
  // dev mode: answered on the phone from demo data; nothing goes to the server
  if (devMode.on() && (!/^https?:/i.test(path) || path.startsWith(API_BASE))) return demoResponse(path, init);
  const { timeoutMs = 30000, headers, signal, ...rest } = init;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  signal?.addEventListener('abort', () => controller.abort());
  try {
    return await fetch(apiUrl(path), {
      credentials: 'include',
      ...rest,
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT, ...(headers as Record<string, string> | undefined) },
      signal: controller.signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError('Can’t reach Momento right now. Check your internet connection and try again.', 0, 'offline');
  } finally {
    clearTimeout(timer);
  }
}

/** Any call: JSON back, or an ApiError with a readable message from the server */
export async function request<T = unknown>(path: string, init: RequestOptions = {}): Promise<T> {
  const response = await rawRequest(path, init);
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const err = new ApiError(
      typeof data.error === 'string' ? data.error : 'Something went wrong. Please try again.',
      response.status,
      typeof data.code === 'string' ? data.code : undefined,
      data,
    );
    // A login that ended (signed out elsewhere, expired, removed). A wrong password is also a 401, without this code
    if (response.status === 401 && data.code === 'login-required') signedOutListeners.forEach((fn) => fn());
    throw err;
  }
  return data as T;
}

export const send = <T>(method: string, path: string, body?: unknown, init: RequestOptions = {}) =>
  request<T>(path, body === undefined
    ? { ...init, method }
    : { ...init, method, headers: { 'Content-Type': 'application/json', ...(init.headers as Record<string, string> | undefined) }, body: JSON.stringify(body) });

export const enc = encodeURIComponent;
