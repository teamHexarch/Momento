import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { useI18n } from '@/i18n';
import { useFeedback } from '@/ui/Feedback';
import { openNotification, type NotificationTarget } from './open';

/** The phone notification last acted on, so a screen drawn again doesn't open it twice */
let handled: string | null = null;

/**
 * A tap on one of Momento's phone notifications (announce.ts puts albumId, photoId and type in its data) opens what
 * it's about, as a tap in the inbox does (Audit #2, Issue 5). Before this, a tap only brought the app forward.
 */
export function NotificationTaps() {
  const response = Notifications.useLastNotificationResponse();
  const { t } = useI18n();
  const { toast } = useFeedback();
  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = response.notification.request.identifier;
    if (handled === id) return;
    handled = id;
    Notifications.clearLastNotificationResponse();
    const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
    const target: NotificationTarget = { type: str(data.type), albumId: str(data.albumId), photoId: str(data.photoId) };
    if (!target.albumId && target.type !== 'invite') return;
    openNotification(target, () => toast(t('That photo isn’t available any more, so here’s its album.')));
  }, [response]); // eslint-disable-line react-hooks/exhaustive-deps -- once per tap
  return null;
}
