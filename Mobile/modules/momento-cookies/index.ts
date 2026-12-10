import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

type Native = {
  cookieHeader(url: string): string;
  storeSetCookie(url: string, setCookie: string): boolean;
  clearAll(): boolean;
};

const native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('MomentoCookies') : null;

/** The Cookie header Android would send to this address (includes the HttpOnly login cookie) */
export function cookieHeader(url: string): string {
  return native?.cookieHeader(url) ?? '';
}

/** Save a Set-Cookie header from a native upload/download, so a rotated login isn't lost */
export function storeSetCookie(url: string, setCookie: string | undefined | null): void {
  if (!native || !setCookie) return;
  // Several cookies can arrive joined with ", " before the next name=value; split on that boundary
  for (const one of setCookie.split(/,(?=\s*[A-Za-z0-9_\-]+=)/)) native.storeSetCookie(url, one.trim());
}

export function clearCookies(): void {
  native?.clearAll();
}
