import { File, UploadType } from 'expo-file-system';
import { devMode } from '@/dev/devMode';
import { api, API_BASE, ApiError, rawRequest, USER_AGENT, type User } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { t } from '@/i18n';
import { cookieHeader, storeSetCookie } from '../../modules/momento-cookies';

export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * A call that checks the password. The server answers a wrong one with 401, which api's request() takes to mean
 * "logged out"; only a login that has really ended should say that.
 */
export function usePasswordCall() {
  const { refresh } = useAccount();
  return async <T,>(method: 'POST' | 'DELETE', path: string, body: object): Promise<T> => {
    const res = await rawRequest(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    if (!res.ok) {
      if (data.code === 'login-required') refresh();
      throw new ApiError(data.error || t('Something went wrong. Please try again.'), res.status, data.code);
    }
    return data as T;
  };
}

/** POST /api/auth/avatar, through the native file client (which needs the login sent by hand) */
export async function uploadAvatar(uri: string, mimeType: string): Promise<User> {
  // dev mode: the demo account takes the picture on the phone; nothing is sent
  if (devMode.on()) return { ...(await api.auth.me()).user!, avatarUrl: uri, hasAvatar: true };
  await api.notifications.unread().catch(() => {}); // let a due login rotation happen on the app's own connection
  const out = await new File(uri).upload(`${API_BASE}/api/auth/avatar`, {
    httpMethod: 'POST', uploadType: UploadType.MULTIPART, fieldName: 'avatar', mimeType,
    headers: { Cookie: cookieHeader(API_BASE), 'User-Agent': USER_AGENT, Accept: 'application/json' },
  });
  storeSetCookie(API_BASE, out.headers['set-cookie'] ?? out.headers['Set-Cookie']);
  let data: { user?: User; error?: string } = {};
  try { data = JSON.parse(out.body || '{}'); } catch { /* not JSON: a proxy's error page */ }
  if (out.status >= 300 || !data.user) throw new ApiError(data.error || t('The picture didn’t upload. Try again.'), out.status);
  return data.user;
}
