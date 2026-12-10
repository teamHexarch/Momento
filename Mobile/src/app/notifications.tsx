import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { router } from 'expo-router';
import { api, type AppNotification } from '@/api';
import { useI18n } from '@/i18n';
import { useBackdropScroll } from '@/ui/Backdrop';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { useUnread } from '@/notify/UnreadProvider';
import { Avatar } from '@/ui/Avatar';
import { imageUri } from '@/ui/imageUri';
import { Button } from '@/ui/Button';
import { Empty, Loading, TopBar } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { timeAgo } from '@/ui/format';

/** The inbox (the site's bell): newest 30 at a time; join requests can be answered right here */
export default function NotificationsScreen() {
  const { c } = useTheme();
  const { t } = useI18n();
  const { fail, confirm } = useFeedback();
  const backdrop = useBackdropScroll();
  const { setUnread } = useUnread();
  const [list, setList] = useState<AppNotification[] | null>(null);
  const [more, setMore] = useState(false);
  const [answered, setAnswered] = useState<Record<string, 'approved' | 'declined'>>({});

  const load = useCallback(async () => {
    try {
      const r = await api.notifications.list();
      setList(r.notifications); setMore(r.more);
      if (r.unread) { const after = await api.notifications.read({ all: true }); setUnread(after.unread); }
    } catch (e) { fail(e); setList([]); }
  }, [fail, setUnread]);
  useEffect(() => { load(); }, [load]);

  const older = async () => {
    const last = list?.at(-1);
    if (!last) return;
    try { const r = await api.notifications.list(last.at); setList((cur) => [...(cur ?? []), ...r.notifications]); setMore(r.more); } catch (e) { fail(e); }
  };

  const answer = async (n: AppNotification, approve: boolean) => {
    if (!n.albumId || !n.actor?.id) return;
    try { await api.events.answerRequest(n.albumId, n.actor.id, approve); setAnswered((a) => ({ ...a, [n.id]: approve ? 'approved' : 'declined' })); }
    catch (e) { fail(e); }
  };

  const open = (n: AppNotification) => {
    if (n.photoId && n.albumId) router.push({ pathname: '/album/[id]', params: { id: n.albumId } });
    else if (n.albumId) router.push({ pathname: '/album/[id]', params: { id: n.albumId } });
  };

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={t('Notifications')} onBack={() => router.back()} right={list?.length ? (
        <Button small kind="plain" title={t('Clear all')} onPress={async () => {
          if (!(await confirm({ title: t('Clear all notifications?'), ok: t('Clear all') }))) return;
          try { await api.notifications.clear(list[0]?.at); setList([]); } catch (e) { fail(e); }
        }} />
      ) : null} />
      {list === null ? <Loading /> : (
        <Animated.FlatList
          {...backdrop}
          data={list}
          keyExtractor={(n) => n.id}
          onRefresh={load}
          refreshing={false}
          contentContainerStyle={{ paddingVertical: space[2] }}
          ListEmptyComponent={<Empty icon="bell" title={t('No notifications')} detail={t('New photos, join requests and replies show up here.')} />}
          ListFooterComponent={more ? <Button kind="plain" title={t('Show older')} onPress={older} /> : undefined}
          renderItem={({ item: n }) => (
            <Pressable accessibilityRole="button" onPress={() => open(n)} style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.paper2 : n.read ? 'transparent' : c.print }]}>
              <Avatar name={n.by || n.actor?.name} uri={n.avatarUrl || n.actor?.avatarUrl} size={40} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text>{n.text}</Text>
                {!!n.body && <Text variant="small" tone="ink3">{n.body}</Text>}
                <Text variant="caption" tone="ink3">{timeAgo(n.at)}</Text>
                {n.type === 'request' && n.actor?.id && (
                  answered[n.id] ? <Text variant="small" tone="tide">{answered[n.id] === 'approved' ? t('Let in') : t('Declined')}</Text> : (
                    <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[1] }}>
                      <Button small title={t('Let in')} onPress={() => answer(n, true)} />
                      <Button small kind="glass" title={t('Decline')} onPress={() => answer(n, false)} />
                    </View>
                  )
                )}
              </View>
              {!!imageUri(n.thumbUrl) && <Image source={{ uri: imageUri(n.thumbUrl) }} style={styles.thumb} />}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3], alignItems: 'flex-start' },
  thumb: { width: 48, height: 48, borderRadius: 8 },
});
