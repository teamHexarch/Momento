import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { api, API_BASE, type Photo } from '@/api';
import { useI18n } from '@/i18n';
import { useBackdropScroll } from '@/ui/Backdrop';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, radius, space } from '@/theme/tokens';
import { displayCode } from '@/join/code';
import { useAlbum, type Sort } from '@/poll/useAlbum';
import { useUploads } from '@/upload/UploadProvider';
import { useUnread } from '@/notify/UnreadProvider';
import { downloadPhotos, downloadAlbumZip } from '@/files/download';
import { bookmarkTarget, setBookmarks } from '@/files/bookmarks';
import { Button, IconButton } from '@/ui/Button';
import { Empty, Loading, Pill, TopBar } from '@/ui/Layout';
import { Icon, type IconName } from '@/ui/Icon';
import { Menu } from '@/ui/Menu';
import { QrCode } from '@/ui/QrCode';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { RequireLogin } from '@/ui/RequireLogin';
import { formatDate } from '@/ui/format';
import { tick } from '@/ui/haptics';
import { imageUri } from '@/ui/imageUri';
import { zoomTile } from '@/ui/zoom';

export default function AlbumRoute() {
  return <RequireLogin><AlbumScreen /></RequireLogin>;
}

/** How the photos can be sorted, and the order each starts in */
const SORTS: Sort['by'][] = ['uploaded', 'taken', 'name', 'uploader'];
const sortName = (by: Sort['by'], t: (s: string) => string) =>
  ({ uploaded: t('Newest added'), taken: t('Date taken'), name: t('File name'), uploader: t('Who added them') })[by];
const sortOf = (by: Sort['by']): Sort => ({ by, order: by === 'uploaded' || by === 'taken' ? 'desc' : 'asc' });

type Bulk = 'download' | 'bookmark' | 'hide' | 'delete';

/**
 * One album (the site's album viewer): photos in a grid, kept live; add photos from the gallery or the camera;
 * share the code, QR and link; select photos to download, bookmark, hide or delete; host settings, games, deleted photos.
 * Sorting and the album's bookmark sit in sight in the header; less used things are under ⋯ (Audit #2 Issue 11).
 */
function AlbumScreen() {
  // invite=1 (from Home's Invite button) opens with the code, QR and link showing
  const { id, invite } = useLocalSearchParams<{ id: string; invite?: string }>();
  const { c, still } = useTheme();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const backdrop = useBackdropScroll();
  const { toast, fail, confirm, choose } = useFeedback();
  const uploads = useUploads();
  const { refresh: refreshUnread } = useUnread();
  const [sort, setSort] = useState<Sort>({ by: 'uploaded', order: 'desc' });
  const a = useAlbum(id, sort);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sharing, setSharing] = useState(invite === '1');
  const [busy, setBusy] = useState(false);
  const [doing, setDoing] = useState<Bulk | null>(null);
  // 0 to 1 as selecting begins: the tiles draw in a little and every one gets its empty circle
  const picking = useSharedValue(0);
  useEffect(() => {
    picking.value = still ? (selecting ? 1 : 0) : withTiming(selecting ? 1 : 0, { duration: 220, easing: Easing.bezier(...motion.ease.out) });
  }, [selecting, still, picking]);

  // Opening the album reads its notifications (not join requests: those still wait for an answer)
  useEffect(() => { api.notifications.read({ album: id }).then(() => refreshUnread()).catch(() => {}); }, [id, refreshUnread]);
  // Photos that finish uploading show straight away
  const poke = useRef(a.poke);
  poke.current = a.poke;
  useEffect(() => uploads.onUploaded((albumId) => { if (albumId === id) poke.current(); }), [uploads.onUploaded, id]);

  const mine = uploads.items.filter((i) => i.albumId === id);
  const sending = mine.filter((i) => i.state === 'waiting' || i.state === 'sending');
  const failed = mine.filter((i) => i.state === 'failed');
  const progress = sending.length ? sending.reduce((s, i) => s + i.sent, 0) / Math.max(1, sending.reduce((s, i) => s + i.size, 0)) : 0;

  const cols = width > 700 ? 5 : 3;
  const tile = (width - space[1] * (cols + 1)) / cols;
  const album = a.album;
  const host = album?.role === 'host';
  const shareLink = album?.code ? `${API_BASE}/s/${album.code}` : null;

  const toggle = (p: Photo) => setSelected((cur) => { const n = new Set(cur); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; });
  const startSelect = () => { tick(); setSelecting(true); };
  const endSelect = () => { setSelecting(false); setSelected(new Set()); };
  const chosen = useMemo(() => a.photos.filter((p) => selected.has(p.id)), [a.photos, selected]);

  const addPhotos = async () => {
    const from = await choose({ title: t('Add photos'), choices: [{ value: 'library', label: t('Choose from gallery') }, { value: 'camera', label: t('Take a photo') }] });
    if (from) uploads.pick(id, from);
  };

  const more = async () => {
    if (!album) return;
    type Act = 'select' | 'download' | 'bin' | 'settings' | 'games' | 'leave' | 'delete';
    const act = await choose<Act>({
      title: album.name,
      choices: [
        { value: 'select', label: t('Select photos') },
        { value: 'download', label: t('Download all') },
        ...(album.games !== false && (album.startsAt || album.zone) ? [{ value: 'games' as Act, label: t('Games') }] : []),
        { value: 'bin', label: t('Deleted and hidden') },
        ...(host ? [{ value: 'settings' as Act, label: t('Album settings') }, { value: 'delete' as Act, label: t('Delete album'), danger: true }]
          : [{ value: 'leave' as Act, label: t('Leave album'), danger: true }]),
      ],
    });
    try {
      if (act === 'select') startSelect();
      if (act === 'download') { setBusy(true); await downloadAlbumZip(id, album.name); }
      if (act === 'games') router.push({ pathname: '/games/[albumId]', params: { albumId: id } });
      if (act === 'bin') router.push({ pathname: '/bin', params: { album: id } });
      if (act === 'settings') router.push({ pathname: '/album-settings/[id]', params: { id } });
      if (act === 'leave' && await confirm({ title: t('Leave this album?'), body: t('Your photos stay in it. You can join again with the code.'), ok: t('Leave'), danger: true })) {
        await api.albums.leave(id); toast(t('You left $1', album.name)); router.back();
      }
      if (act === 'delete' && await confirm({ title: t('Delete this album?'), body: t('Every photo in it is deleted for everyone. This can’t be undone.'), ok: t('Delete'), danger: true })) {
        await api.albums.remove(id); toast(t('Album deleted')); router.back();
      }
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const bookmarkAlbum = async () => {
    if (!album) return;
    try {
      const { saved } = await api.albums.save(id, !album.saved);
      a.setAlbum({ ...album, saved });
      toast(saved ? t('Album bookmarked') : t('Bookmark removed'));
    } catch (e) { fail(e); }
  };

  const selectionActions = async (what: Bulk) => {
    if (!chosen.length) return;
    setBusy(true);
    setDoing(what);
    try {
      if (what === 'download') {
        const n = await downloadPhotos(chosen);
        toast(t('%1 photos saved', n), t('In your gallery, in the Momento album'));
      }
      if (what === 'bookmark') {
        // one request a photo (the server's only way), a few at once; the grid and the viewer learn the new state
        const on = bookmarkTarget(chosen);
        const r = await setBookmarks(chosen, on, (pid, b) => api.photos.bookmark(pid, b).then((x) => x.bookmarked));
        const done = new Set(r.changed);
        if (done.size) a.setList((cur) => cur.map((p) => (done.has(p.id) ? { ...p, bookmarked: on } : p)));
        if (r.error) {
          if (done.size) toast(on ? t('%1 photos added to Saved', done.size) : t('%1 photos removed from Saved', done.size));
          throw r.error;
        }
        toast(on ? t('%1 photos added to Saved', done.size + r.already) : t('%1 photos removed from Saved', done.size),
          on ? t('Find them under Saved, on the Albums page.') : undefined);
      }
      if (what === 'hide') {
        await api.albums.hide(id, { photoIds: chosen.map((p) => p.id), hidden: true });
        a.setList((cur) => cur.filter((p) => !selected.has(p.id)));
        toast(t('%1 photos hidden', chosen.length), t('Only from your view. Show them again from Hidden, on the Albums page.'));
      }
      if (what === 'delete') {
        const ids = chosen.map((p) => p.id);
        const { moved, skipped } = await api.trash.move(ids);
        a.setList((cur) => cur.filter((p) => !selected.has(p.id)));
        toast(t('%1 photos deleted', moved), skipped ? t('%1 weren’t yours to delete', skipped) : undefined, {
          action: { label: t('Undo'), onPress: () => { api.trash.restore({ photoIds: ids }).then(() => a.poke()).catch(fail); } },
        });
      }
      endSelect();
    } catch (e) { fail(e); } finally { setBusy(false); setDoing(null); }
  };

  if (a.error && !album) {
    return (
      <View style={{ flex: 1 }}>
        <TopBar onBack={() => router.back()} />
        <Empty icon="albums" title={t('This album didn’t open')} detail={a.error.message}>
          <Button title={t('Try again')} kind="glass" onPress={a.reload} />
        </Empty>
      </View>
    );
  }
  if (!album) return <View style={{ flex: 1 }}><TopBar onBack={() => router.back()} /><Loading /></View>;

  const header = (
    <View style={{ padding: space[4], gap: space[3] }}>
      <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
        {album.live && <Pill text={t('Live now')} tone="tide" />}
        {album.status === 'upcoming' && <Pill text={t('Coming up')} />}
        {album.status === 'closed' && <Pill text={t('Closed to new photos')} />}
        {host && !!album.waiting && <Pill text={t('%1 waiting', album.waiting)} tone="link" />}
      </View>
      <Text variant="display">{album.name}</Text>
      <Text tone="ink2">{[formatDate(album.startsAt || album.date), album.venue?.address || album.place].filter(Boolean).join(' · ')}</Text>
      <View style={styles.stats}>
        <Text tone="ink3" variant="small" style={{ flex: 1 }}>{t('%1 photos', a.total)} · {t('%1 guests', album.guests)}{album.hostName && !host ? ` · ${t('Hosted by $1', album.hostName)}` : ''}</Text>
        {/* how the grid is sorted, in sight and one tap to change */}
        <Menu
          label={t('Sort photos')} width={220} align="end"
          items={[{ heading: t('Sort photos') }, ...SORTS.map((by) => ({ label: sortName(by, t), selected: sort.by === by, onPress: () => setSort(sortOf(by)) }))]}
          trigger={(open) => (
            <Button small kind="glass" icon="sliders" title={sortName(sort.by, t)} accessibilityLabel={`${t('Sort photos')}: ${sortName(sort.by, t)}`} onPress={open} />
          )}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: space[2] }}>
        <Button icon="upload" title={t('Add photos')} onPress={addPhotos} style={{ flex: 1 }} disabled={album.status === 'closed'} />
        {!!album.code && <Button icon="qr" title={t('Invite')} kind="glass" onPress={() => setSharing(true)} />}
      </View>
      {(sending.length > 0 || failed.length > 0) && (
        <View style={[styles.uploadBar, { backgroundColor: c.print, borderColor: c.rule }]}>
          {sending.length > 0 && (
            <>
              <Text variant="small">{t('Uploading %1 photos…', sending.length)}</Text>
              <View style={[styles.track, { backgroundColor: c.paper2 }]}><View style={[styles.fill, { width: `${Math.round(progress * 100)}%`, backgroundColor: c.tide }]} /></View>
            </>
          )}
          {failed.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Text variant="small" tone="danger" style={{ flex: 1 }}>{t('%1 photos didn’t upload', failed.length)}{failed[0]?.error ? `: ${failed[0].error}` : ''}</Text>
              <Button small kind="glass" title={t('Retry')} onPress={() => uploads.retryFailed(id)} />
              <IconButton name="close" label={t('Dismiss')} size={18} onPress={() => uploads.clearFinished(id)} />
            </View>
          )}
        </View>
      )}
      {a.checks.some((ch) => ch.state === 'checking' || ch.state === 'review') && (
        <Text variant="small" tone="ink3">{t('Some photos are being checked before they appear.')}</Text>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <TopBar
        title={selecting ? t('%1 selected', selected.size) : album.name}
        onBack={selecting ? endSelect : () => router.back()}
        right={selecting ? null : (
          <>
            <IconButton name="bookmark" active={!!album.saved} label={album.saved ? t('Remove bookmark') : t('Bookmark album')} onPress={bookmarkAlbum} />
            <IconButton name="more" label={t('More')} onPress={more} />
          </>
        )}
      />
      <Animated.FlatList
        {...backdrop}
        data={a.photos}
        key={cols}
        numColumns={cols}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: selecting ? 120 : space[12], gap: space[1] }}
        columnWrapperStyle={{ gap: space[1], paddingHorizontal: space[1] }}
        onEndReached={a.loadMore}
        onEndReachedThreshold={0.6}
        refreshing={false}
        onRefresh={a.reload}
        ListEmptyComponent={<Empty icon="image" title={t('No photos yet')} detail={t('Add the first ones from your gallery or camera.')} />}
        renderItem={({ item: p, index }) => (
          <Tile
            photo={p} size={tile} selecting={selecting} on={selected.has(p.id)} picking={picking}
            onPress={() => (selecting ? toggle(p) : router.push({ pathname: '/photo/[id]', params: { id: p.id, album: id, index: String(index) } }))}
            onLongPress={() => { if (!selecting) startSelect(); toggle(p); }}
          />
        )}
      />

      {selecting && (
        <View style={[styles.selectBar, { backgroundColor: c.print, borderColor: c.rule }]}>
          <BarAction icon="download" label={t('Save')} hint={t('In your gallery, in the Momento album')} busy={doing === 'download'} disabled={!selected.size || busy} onPress={() => selectionActions('download')} />
          {(() => {
            const on = bookmarkTarget(chosen);
            return <BarAction icon="bookmark" label={on ? t('Bookmark') : t('Remove')} said={on ? undefined : t('Remove bookmark')} hint={on ? t('Find them under Saved, on the Albums page.') : undefined}
              busy={doing === 'bookmark'} disabled={!selected.size || busy} onPress={() => selectionActions('bookmark')} />;
          })()}
          <BarAction icon="eyeOff" label={t('Hide')} busy={doing === 'hide'} disabled={!selected.size || busy} onPress={() => selectionActions('hide')} />
          <BarAction icon="trash" label={t('Delete')} danger busy={doing === 'delete'} disabled={!selected.size || busy} onPress={async () => {
            if (await confirm({ title: t('Delete %1 photos?', selected.size), body: t('They go to Recently deleted for 30 days.'), ok: t('Delete'), danger: true })) selectionActions('delete');
          }} />
        </View>
      )}

      <Modal visible={sharing} transparent animationType="fade" onRequestClose={() => setSharing(false)} statusBarTranslucent>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }]} onPress={() => setSharing(false)} accessibilityLabel={t('Close')} />
        <View style={styles.shareWrap} pointerEvents="box-none">
          <View style={[styles.share, { backgroundColor: c.print }]}>
            <Text variant="title" style={{ textAlign: 'center' }}>{album.name}</Text>
            <Text tone="ink3" style={{ textAlign: 'center' }}>{t('Guests scan this to join')}</Text>
            {shareLink && <QrCode value={shareLink} size={240} />}
            <Text style={{ fontSize: 30, letterSpacing: 4 }} variant="title">{displayCode(album.code || '')}</Text>
            <View style={{ flexDirection: 'row', gap: space[2], alignSelf: 'stretch' }}>
              <Button style={{ flex: 1 }} icon="copy" kind="glass" title={t('Copy link')} onPress={async () => { if (shareLink) { await Clipboard.setStringAsync(shareLink); toast(t('Link copied')); } }} />
              <Button style={{ flex: 1 }} icon="share" title={t('Share')} onPress={() => shareLink && Share.share({ message: t('Join $1 on Momento: $2', album.name, shareLink) })} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/**
 * A photo in the grid. Selecting, it draws in a little and shows its circle, empty or ticked; the change eases in with
 * `picking` (still with less motion), so it's plain that a long press began selecting (Audit #2 Issue 11)
 */
function Tile({ photo: p, size, selecting, on, picking, onPress, onLongPress }: {
  photo: Photo; size: number; selecting: boolean; on: boolean; picking: SharedValue<number>; onPress: () => void; onLongPress: () => void;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  // the photo opens out of its tile, and goes back into it (see src/ui/zoom.ts). The tile itself never changes size,
  // so the viewer still finds it; only the picture inside draws in
  const { ref: mark, onLoad: shape } = zoomTile(p.id);
  const inset = useAnimatedStyle(() => ({ transform: [{ scale: 1 - 0.07 * picking.value }] }));
  const circle = useAnimatedStyle(() => ({ opacity: picking.value, transform: [{ scale: 0.5 + 0.5 * picking.value }] }));
  return (
    <Pressable
      ref={mark}
      accessibilityRole="imagebutton"
      accessibilityLabel={t('Photo by $1', p.by)}
      accessibilityState={selecting ? { selected: on } : undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      style={{ width: size, height: size }}
    >
      <Animated.View style={[styles.tileInside, inset]}>
        <Image source={{ uri: imageUri(p.miniUrl || p.thumbnailUrl) }} onLoad={shape} style={[styles.thumb, { backgroundColor: c.paper2 }, on && styles.picked]} />
        {!!p.reaction && <Text style={styles.emoji}>{p.reaction}</Text>}
      </Animated.View>
      {selecting && (
        <Animated.View style={[styles.tick, { backgroundColor: on ? c.tide : 'rgba(0,0,0,0.25)', borderColor: '#fff' }, circle]}>
          {on && <Icon name="check" size={16} color="#fff" strokeWidth={2.6} />}
        </Animated.View>
      )}
    </Pressable>
  );
}

/** One of the selection bar's actions: its icon over its name, so four fit side by side in any language */
function BarAction({ icon, label, said, hint, onPress, busy, disabled, danger }: {
  icon: IconName; label: string; said?: string; hint?: string; onPress: () => void; busy?: boolean; disabled?: boolean; danger?: boolean;
}) {
  const { c } = useTheme();
  const ink = danger ? c.danger : c.ink;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={said ?? label} accessibilityHint={hint} accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled} onPress={() => { tick(); onPress(); }} hitSlop={4}
      style={({ pressed }) => [styles.barAction, pressed && { backgroundColor: c.track }, disabled && !busy && styles.faded]}
    >
      {busy ? <ActivityIndicator color={ink} style={styles.barIcon} /> : <Icon name={icon} size={22} color={ink} strokeWidth={2} />}
      <Text variant="caption" numberOfLines={1} style={{ color: ink }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tileInside: { flex: 1 },
  thumb: { width: '100%', height: '100%', borderRadius: 4 },
  picked: { opacity: 0.75 },
  tick: { position: 'absolute', top: 6, end: 6, width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  emoji: { position: 'absolute', bottom: 4, start: 6, fontSize: 16 },
  stats: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  barAction: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 52, borderRadius: radius.group, paddingHorizontal: 2 },
  barIcon: { height: 22 },
  faded: { opacity: 0.45 },
  uploadBar: { borderRadius: radius.row, borderWidth: StyleSheet.hairlineWidth, padding: space[3], gap: space[2] },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  selectBar: {
    position: 'absolute', start: space[3], end: space[3], bottom: space[6], flexDirection: 'row', gap: space[1],
    borderRadius: radius.menu, borderWidth: StyleSheet.hairlineWidth, padding: space[1], elevation: 8,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 8 },
  },
  shareWrap: { flex: 1, justifyContent: 'center', padding: space[5] },
  share: { borderRadius: radius.card, padding: space[6], gap: space[4], alignItems: 'center', maxWidth: 420, width: '100%', alignSelf: 'center' },
});
