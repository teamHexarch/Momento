import * as Notifications from 'expo-notifications';
import { api } from '@/api';
import { store } from '@/store';
import { t } from '@/i18n';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }),
});

export async function setUpChannel() {
  await Notifications.setNotificationChannelAsync('momento', {
    name: 'Momento', importance: Notifications.AndroidImportance.DEFAULT, lightColor: '#2F7F77',
  }).catch(() => {});
}

/** Tell the phone about notifications newer than the last one we told it about */
export async function announceNew(): Promise<number> {
  const { notifications, unread } = await api.notifications.list();
  const seen = store.get('announced-at');
  const fresh = notifications.filter((n) => !n.read && (!seen || n.at > seen));
  if (fresh.length && store.get('alerts') !== '0') {
    const { status } = await Notifications.getPermissionsAsync();
    if (status === 'granted') {
      await setUpChannel();
      for (const n of fresh.slice(0, 3).reverse()) {
        await Notifications.scheduleNotificationAsync({
          content: { title: 'Momento', body: n.text, data: { albumId: n.albumId, photoId: n.photoId, type: n.type } },
          trigger: { channelId: 'momento' } as Notifications.NotificationTriggerInput,
        });
      }
      if (fresh.length > 3) {
        await Notifications.scheduleNotificationAsync({
          content: { title: 'Momento', body: t('%1 more new notifications', fresh.length - 3) },
          trigger: { channelId: 'momento' } as Notifications.NotificationTriggerInput,
        });
      }
    }
  }
  if (notifications[0]) store.set('announced-at', notifications[0].at);
  return unread;
}

