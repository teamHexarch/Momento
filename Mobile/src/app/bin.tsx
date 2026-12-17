import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { api, type HiddenPhoto, type TrashPhoto } from '@/api';
import { useI18n } from '@/i18n';
import { useBackdropScroll } from '@/ui/Backdrop';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Empty, Loading, TopBar } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { formatDate } from '@/ui/format';
import { imageUri } from '@/ui/imageUri';

type Tab = 'deleted' | 'hidden';

/** Recently deleted (kept 30 days, then gone) and the photos you hid from your own view */
export default function Bin() {
  // tab=hidden opens on the hidden photos (the Albums page's Hidden, Audit #2 Issue 9)
  const { album, tab: first } = useLocalSearchParams<{ album?: string; tab?: string }>();
  const { c } = useTheme();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const backdrop = useBackdropScroll();
  const { toast, fail, confirm } = useFeedback();
  const [tab, setTab] = useState<Tab>(first === 'hidden' ? 'hidden' : 'deleted');
  const [trash, setTrash] = useState<TrashPhoto[] | null>(null);
  const [hidden, setHidden] = useState<HiddenPhoto[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([api.trash.list(album), api.hidden(album)]);
      setTrash(a.photos); setHidden(b.photos); setPicked(new Set());
    } catch (e) { fail(e); setTrash([]); setHidden([]); }
  }, [album, fail]);
  useEffect(() => { load(); }, [load]);

  const list = tab === 'deleted' ? trash : hidden;
  const tile = (width - space[1] * 4) / 3;
  const ids = [...picked];

  const restore = async () => {
    try {
      if (tab === 'deleted') { const r = await api.trash.restore(ids.length ? { photoIds: ids } : { all: true, album }); toast(t('%1 photos restored', r.restored)); }
      else {
        const byAlbum = new Map<string, string[]>();
        for (const p of hidden ?? []) if (!ids.length || picked.has(p.id)) byAlbum.set(p.albumId, [...(byAlbum.get(p.albumId) ?? []), p.id]);
        for (const [albumId, photoIds] of byAlbum) await api.albums.hide(albumId, { photoIds, hidden: false });
        toast(t('Photos shown again'));
      }
      load();
    } catch (e) { fail(e); }
  };
  const purge = async () => {
    if (!(await confirm({ title: ids.length ? t('Delete %1 photos for good?', ids.length) : t('Empty Recently deleted?'), body: t('This can’t be undone.'), ok: t('Delete'), danger: true }))) return;
    try { const r = await api.trash.purge(ids.length ? { photoIds: ids } : { all: true, album }); toast(t('%1 photos deleted for good', r.purged)); load(); } catch (e) { fail(e); }
  };

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={t('Deleted and hidden')} onBack={() => router.back()} />
      <View style={styles.tabs}>
        {(['deleted', 'hidden'] as Tab[]).map((k) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => { setTab(k); setPicked(new Set()); }}
            style={[styles.tab, { borderColor: tab === k ? c.ink : c.rule, backgroundColor: tab === k ? c.ink : 'transparent' }]}>
            <Text variant="small" style={{ color: tab === k ? c.paper : c.ink2 }}>
              {k === 'deleted' ? t('Recently deleted') : t('Hidden')} {k === 'deleted' ? trash?.length ?? '' : hidden?.length ?? ''}
            </Text>
          </Pressable>
        ))}
      </View>
      {list === null ? <Loading /> : (
        <Animated.FlatList
          {...backdrop}
          data={list as (TrashPhoto | HiddenPhoto)[]} numColumns={3} keyExtractor={(p) => p.id}
          contentContainerStyle={{ gap: space[1], padding: space[1], paddingBottom: 120 }} columnWrapperStyle={{ gap: space[1] }}
          ListHeaderComponent={tab === 'deleted' && list.length ? <Text variant="small" tone="ink3" style={{ padding: space[3] }}>{t('Photos stay here for 30 days, then they’re deleted for good.')}</Text> : undefined}
          ListEmptyComponent={<Empty icon={tab === 'deleted' ? 'trash' : 'eyeOff'} title={tab === 'deleted' ? t('Nothing deleted') : t('Nothing hidden')} />}
          renderItem={({ item: p }) => {
            const on = picked.has(p.id);
            return (
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                onPress={() => setPicked((cur) => { const n = new Set(cur); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })}>
                <Image source={{ uri: imageUri(p.miniUrl || p.thumbnailUrl) }} style={{ width: tile, height: tile, borderRadius: 4, backgroundColor: c.paper2, opacity: on ? 0.6 : 1 }} />
                {on && <View style={[styles.tick, { backgroundColor: c.tide }]}><Icon name="check" size={14} color="#fff" strokeWidth={2.6} /></View>}
                {'purgeAt' in p && <Text variant="caption" style={styles.until}>{t('Until $1', formatDate(p.purgeAt))}</Text>}
              </Pressable>
            );
          }}
        />
      )}
      {!!list?.length && (
        <View style={[styles.bar, { backgroundColor: c.print, borderColor: c.rule }]}>
          <Button small kind="glass" icon={tab === 'deleted' ? 'refresh' : 'eye'} title={ids.length ? (tab === 'deleted' ? t('Restore') : t('Show')) : (tab === 'deleted' ? t('Restore all') : t('Show all'))} onPress={restore} />
          {tab === 'deleted' && <Button small kind="danger" icon="trash" title={ids.length ? t('Delete for good') : t('Empty')} onPress={purge} />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: space[2], padding: space[3] },
  tab: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  tick: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  until: { position: 'absolute', bottom: 4, left: 6, color: '#fff', textShadowColor: '#000', textShadowRadius: 3 },
  bar: { position: 'absolute', left: space[3], right: space[3], bottom: space[6], flexDirection: 'row', justifyContent: 'space-around', borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, padding: space[2], elevation: 8 },
});
