import { router } from 'expo-router';
import type { User } from '@/api';
import { DRAFT_KEY, readDraft } from '@/create/draft';
import { store } from '@/store';

/** After logging in or signing up: carry on to the album code they scanned first, what they were creating, or their albums */
export function afterLogin(user?: User | null) {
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
  // filled in while logged out: back to it (an email not confirmed yet: Create says how to confirm it, then shows it)
  if (readDraft(store.get(DRAFT_KEY), Date.now())) { router.replace('/new'); return; }
  // The first tab, which shows your albums once signed in (Audit #2, Issue 1). An email not confirmed yet: the Albums
  // tab, which says how to confirm it
  router.replace(user?.emailVerified === false ? '/albums' : '/');
}
