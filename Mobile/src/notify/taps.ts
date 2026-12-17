import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { targetOf } from './target';

/**
 * Tapping one of the app's notifications on the phone (announce.ts puts the album, the photo and the kind in its data)
 * opens what it's about, as the inbox does: a reaction to your photo opens that photo in its album (Audit #2,
 * Issue 13). One with nothing to open, such as "3 more new notifications", opens the inbox. Before, a tap only
 * brought the app up. Used once, in the root layout, so the screens are there to open.
 */
export function useNotificationTaps() {
  const last = Notifications.useLastNotificationResponse();
  const done = useRef(new Set<string>());
  useEffect(() => {
    if (!last || last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = last.notification.request.identifier;
    if (done.current.has(id)) return;
    done.current.add(id);
    const data = (last.notification.request.content.data ?? {}) as { albumId?: string; photoId?: string; type?: string };
    const to = targetOf(data);
    // a frame later, as the root layout opens a screen at start, so the navigator is ready even from a cold start
    requestAnimationFrame(() => {
      try {
        if (!to) router.push('/notifications');
        else if (to.pathname === '/events') router.navigate(to);
        else router.push(to);
      } catch { /* not ready: the app just opens */ }
      // handled: it isn't opened again when the app restarts (a language that turns the layout round)
      Notifications.clearLastNotificationResponse();
    });
  }, [last]);
}
