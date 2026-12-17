import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { api, type HiddenPhoto, type Photo, type TrashPhoto } from '@/api';
import { binList, binNotes, stillThere, toggled, type BinKind } from '@/files/bin';
import { useI18n } from '@/i18n';
import { albumPhotos } from '@/poll/useAlbum';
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
import { zoomTile } from '@/ui/zoom';
import { go } from '@/ui/bubble';

type Tab = BinKind;

/**
 * Recently deleted (kept 30 days, then gone) and the photos you hid from your own view. A tap opens a photo full size,
 * in the album's viewer, with what can be done to it there (Audit #2 Issue 10); Select, or a long press, chooses several,
 * and every photo then shows its circle.
 */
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
  const [selecting, setSelecting] = useState(false);
  // what the viewer needs that the lists don't say: which hidden photos you've bookmarked, and the albums you host
  const [marks, setMarks] = useState<Set<string>>(new Set());
  const [hosted, setHosted] = useState<Set<string> | null>(null);

  const load = useCallback(async () => {
    albumPhotos.delete(binList('deleted'));
    albumPhotos.delete(binList('hidden'));
    try {
      const [a, b] = await Promise.all([api.trash.list(album), api.hidden(album)]);
      setTrash(a.photos); setHidden(b.photos); setPicked(new Set()); setSelecting(false);
    } catch (e) { fail(e); setTrash([]); setHidden([]); }
    api.photos.bookmarked().then((r) => setMarks(new Set(r.photos.map((p) => p.id)))).catch(() => {});
    api.albums.list().then((r) => setHosted(new Set(r.albums.filter((x) => x.role === 'host').map((x) => x.id)))).catch(() => {});
  }, [album, fail]);
  useEffect(() => { load(); }, [load]);

  // back from a photo full size: what was shown again, restored or deleted there has gone from here too
  useFocusEffect(useCallback(() => {
    const now = (kind: BinKind) => albumPhotos.get(binList(kind));
    const keep = <P extends { id: string }>(kind: BinKind) => (cur: P[] | null) => {
      const there = now(kind);
      if (!cur || !there) return cur;
      const ids = new Set(there.map((p) => p.id));
      return cur.length === ids.size ? cur : cur.filter((p) => ids.has(p.id));
    };
    setTrash(keep<TrashPhoto>('deleted'));
    setHidden(keep<HiddenPhoto>('hidden'));
    const seen = now('hidden');
    if (seen) setMarks((cur) => { const n = new Set(cur); for (const p of seen) { if (p.bookmarked) n.add(p.id); else n.delete(p.id); } return n; });
  }, []));

  const list = tab === 'deleted' ? trash : hidden;
  const tile = (width - space[1] * 4) / 3;
  // what's chosen and still here (a photo shown again, restored or deleted full size has gone)
  const ids = [...stillThere(picked, (list ?? []).map((p) => p.id))];
  const endSelect = () => { setSelecting(false); setPicked(new Set()); };

  // full size, in the album's viewer: it gets this list (and what it needs to know of each) to swipe through
  const open = (index: number) => {
    if (!list) return;
    const photos: Photo[] = list.map((p) => ({
      id: p.id, url: p.url, thumbnailUrl: p.thumbnailUrl, miniUrl: p.miniUrl, downloadUrl: p.downloadUrl,
      by: 'by' in p ? p.by : '', mine: 'by' in p && p.by === 'You', bookmarked: marks.has(p.id),
    }));
    for (const p of list) {
      binNotes.set(p.id, {
        albumId: p.albumId, albumName: p.albumName, purgeAt: 'purgeAt' in p ? p.purgeAt : undefined,
        // not knowing which albums you host, the server decides
        canDelete: 'by' in p && (p.by === 'You' || !hosted || hosted.has(p.albumId)),
      });
    }
    albumPhotos.set(binList(tab), photos);
    go({ pathname: '/photo/[id]', params: { id: list[index].id, list: binList(tab), from: tab, index: String(index) } });
  };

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
      <TopBar
        title={selecting ? t('%1 selected', picked.size) : t('Deleted and Hidden')}
        onBack={selecting ? endSelect : () => router.back()}
        right={!selecting && !!list?.length && <Button small kind="plain" title={t('Select')} onPress={() => setSelecting(true)} />}
      />
      <View style={styles.tabs}>
        {(['deleted', 'hidden'] as Tab[]).map((k) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => { setTab(k); endSelect(); }}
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
          ListHeaderComponent={tab === 'deleted' && list.length ? <Text variant="small" tone="ink3" style={{ padding: space[3] }}>{t('Photos stay here for 30 days, then they’re deleted for good.')}</Text> : undefined}
          ListEmptyComponent={<Empty icon={tab === 'deleted' ? 'trash' : 'eyeOff'} title={tab === 'deleted' ? t('Nothing deleted') : t('Nothing hidden')} />}
          contentContainerStyle={{ gap: space[1], padding: space[1], paddingBottom: 120 }} columnWrapperStyle={{ gap: space[1] }}
          renderItem={({ item: p, index }) => {
            const on = picked.has(p.id);
            const pick = () => setPicked((cur) => toggled(cur, p.id));
            // the photo opens out of its tile, and goes back into it (see src/ui/zoom.ts)
            const zoom = zoomTile(p.id);
            return (
              <Pressable ref={zoom.ref} accessibilityRole={selecting ? 'checkbox' : 'imagebutton'} accessibilityState={selecting ? { checked: on } : undefined}
                accessibilityLabel={'by' in p ? t('Photo by $1', p.by) : p.albumName}
                onPress={() => (selecting ? pick() : open(index))}
                onLongPress={() => { if (!selecting) setSelecting(true); pick(); }}>
                <Image source={{ uri: imageUri(p.miniUrl || p.thumbnailUrl) }} onLoad={zoom.onLoad} style={{ width: tile, height: tile, borderRadius: 4, backgroundColor: c.paper2, opacity: on ? 0.6 : 1 }} />
                {/* choosing: an empty circle on every photo, ticked once chosen */}
                {selecting && (
                  <View style={[styles.tick, { backgroundColor: on ? c.tide : 'rgba(0,0,0,0.25)', borderColor: '#fff' }]}>
                    {on && <Icon name="check" size={14} color="#fff" strokeWidth={2.6} />}
                  </View>
                )}
                {'purgeAt' in p && <Text variant="caption" style={styles.until}>{t('Until $1', formatDate(p.purgeAt))}</Text>}
              </Pressable>
            );
          }}
        />
      )}
      {/* choosing, the buttons are for the photos chosen (none chosen, none to do); otherwise for all of them */}
      {!!list?.length && (
        <View style={[styles.bar, { backgroundColor: c.print, borderColor: c.rule }]}>
          <Button small kind="glass" icon={tab === 'deleted' ? 'refresh' : 'eye'} disabled={selecting && !ids.length} onPress={restore}
            title={selecting ? (tab === 'deleted' ? t('Restore') : t('Show')) : (tab === 'deleted' ? t('Restore all') : t('Show all'))} />
          {tab === 'deleted' && <Button small kind="danger" icon="trash" disabled={selecting && !ids.length} title={selecting ? t('Delete for good') : t('Empty')} onPress={purge} />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: space[2], padding: space[3] },
  tab: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  tick: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  until: { position: 'absolute', bottom: 4, left: 6, color: '#fff', textShadowColor: '#000', textShadowRadius: 3 },
  bar: { position: 'absolute', left: space[3], right: space[3], bottom: space[6], flexDirection: 'row', justifyContent: 'space-around', borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, padding: space[2], elevation: 8 },
});
