import { File, UploadType } from 'expo-file-system';
import { api, API_BASE, ApiError, request, USER_AGENT } from '@/api';
import { devMode } from '@/dev/devMode';
import { t } from '@/i18n';
import { cookieHeader, storeSetCookie } from '../../modules/momento-cookies';

/**
 * One file to an API address as multipart (avatar, album cover, game entry). The native upload doesn't share the
 * app's cookie jar, so the login goes along by hand, and a rotated login that comes back is saved.
 */
export async function uploadForm<T>(path: string, uri: string, field: string, mimeType = 'image/jpeg', method: 'POST' | 'PUT' = 'POST'): Promise<T> {
  // dev mode: the demo server answers; the picture isn't sent
  if (devMode.on()) return request<T>(path, { method });
  // If the login is due to rotate, let it happen on the app's own connection first
  await api.notifications.unread().catch(() => {});
  const res = await new File(uri).upload(API_BASE + path, {
    httpMethod: method, uploadType: UploadType.MULTIPART, fieldName: field, mimeType,
    headers: { Cookie: cookieHeader(API_BASE), 'User-Agent': USER_AGENT, Accept: 'application/json' },
  });
  const setCookie = Object.entries(res.headers).find(([k]) => k.toLowerCase() === 'set-cookie')?.[1];
  storeSetCookie(API_BASE, setCookie);
  let data: Record<string, unknown> = {};
  try { data = JSON.parse(res.body || '{}'); } catch { data = {}; }
  if (res.status < 200 || res.status >= 300) {
    throw new ApiError(typeof data.error === 'string' ? data.error : t('The upload didn’t work. Try again.'), res.status, typeof data.code === 'string' ? data.code : undefined, data);
  }
  return data as T;
}
