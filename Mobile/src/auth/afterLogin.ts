import { router } from 'expo-router';
import { store } from '@/store';

/** After logging in or signing up: carry on to the album code they scanned first, or to their albums */
export function afterLogin() {
  const raw = store.get('pending-join');
  store.remove('pending-join');
  if (router.canDismiss()) router.dismissAll();
  if (raw) {
    try {
      const { code, kind } = JSON.parse(raw) as { code: string; kind: 'album' | 'group' };
      router.replace({ pathname: '/join/[code]', params: { code, kind } });
      return;
    } catch { /* fall through */ }
  }
  router.replace('/albums');
}
