import { router } from 'expo-router';
import { api, ApiError } from '@/api';
import { photoOf, type NotificationTarget } from './target';

export type { NotificationTarget } from './target';

/**
 * Opens what a notification is about (Audit #2, Issue 5): the photo itself when it's about one photo, else its album
 * (or Events for an invite). The server sends the photo's id with these (notifyService.js describe). A photo that has
 * since been deleted or hidden opens its album instead, and `gone` is told so it can say why.
 */
export async function openNotification(n: NotificationTarget, gone?: () => void): Promise<void> {
  const photoId = photoOf(n);
  if (photoId && n.albumId) {
    try {
      // the same check the photo's own page makes: 404 when it's deleted, hidden or no longer yours to see
      await api.photos.reactions(photoId);
      router.push({ pathname: '/photo/[id]', params: { id: photoId } });
      return;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) gone?.();
      // offline or another problem: the album is the safe place to land
    }
  }
  if (n.albumId) router.push({ pathname: '/album/[id]', params: { id: n.albumId } });
  else if (n.type === 'invite') router.navigate('/events');
}
