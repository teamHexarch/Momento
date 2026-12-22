import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Share, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { api, API_BASE, type Photo } from '@/api';
import { useI18n } from '@/i18n';
import { useBackdropScroll, usePageScrollY } from '@/ui/Backdrop';
import { useTheme } from '@/theme/ThemeProvider';
import { gutter, motion, radius, softBar, space } from '@/theme/tokens';
import { displayCode } from '@/join/code';
import { groups, moves, places, rows, type Look } from '@/albums/arrange';
import { keeps, people, type Show } from '@/albums/filters';
import { asking } from '@/albums/waiting';
import { footOf, Glide, Heading, HEADING, REACTED, type Gliding } from '@/albums/Glide';
import { guestsOf } from '@/albums/sections';
import { useSweep } from '@/albums/useSweep';
import { albumPhotos, useAlbum, type Sort } from '@/poll/useAlbum';
import { useUploads } from '@/upload/UploadProvider';
import { useUnread } from '@/notify/UnreadProvider';
import { downloadPhotos, downloadAlbumZip } from '@/files/download';
import { bookmarkTarget, setBookmarks } from '@/files/bookmarks';
import { Button, IconButton } from '@/ui/Button';
import { Empty, Loading, Pill, TopBar } from '@/ui/Layout';
import { GrowingTitle } from '@/ui/GrowingTitle';
import { Icon, type IconName } from '@/ui/Icon';
import { Menu } from '@/ui/Menu';
import { LiftModal } from '@/ui/LiftModal';
import { PhotoFoot } from '@/ui/PhotoFoot';
import { PopupPanel } from '@/ui/PopupPanel';
import { GRID, gridTile } from '@/ui/photoGrid';
import { QrCode } from '@/ui/QrCode';
import { Segmented } from '@/ui/Segmented';
import { SoftEdges } from '@/ui/SoftEdges';
import { facts } from '@/ui/facts';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { RequireLogin } from '@/ui/RequireLogin';
import { formatDate } from '@/ui/format';
import { tick } from '@/ui/haptics';
import { imageUri } from '@/ui/imageUri';
import { zoomTile } from '@/ui/zoom';
import { go, usePageWidth } from '@/ui/bubble';

export default function AlbumRoute() {
  return <RequireLogin><AlbumScreen /></RequireLogin>;
}

/** How the photos can be sorted, and the order each starts in */
const SORTS: Look[] = ['uploaded', 'added', 'taken', 'uploader'];
const sortName = (by: Look, t: (s: string) => string) =>
  ({ uploaded: t('Newest added'), added: t('Date added'), taken: t('Date taken'), uploader: t('Who added them') })[by];
const sortOf = (by: Look): Sort => ({ by, order: by === 'uploader' ? 'asc' : 'desc' });

type Bulk = 'download' | 'bookmark' | 'hide' | 'delete';

/**
 * One album (the site's album viewer): photos in a grid, kept live; add photos from the gallery or the camera;
 * share the code, QR and link; select photos to download, bookmark, hide or delete; host settings, games, deleted photos.
 * Laid out as the website's: its name once, in the window's header, with the details, sorting and filters under it, and
 * adding photos in a bar at the foot. Less used things are under ⋯ (Audit #2 Issue 11).
 */
function AlbumScreen() {
  // invite=1 (from Home's Invite button) opens with the code, QR and link showing
  const { id, invite } = useLocalSearchParams<{ id: string; invite?: string }>();
  const { c, still } = useTheme();
  const { t } = useI18n();
  const width = usePageWidth();
  const backdrop = useBackdropScroll();
  const { toast, fail, confirm, choose } = useFeedback();
  const uploads = useUploads();
  const { refresh: refreshUnread } = useUnread();
  const [sort, setSort] = useState<Sort>({ by: 'uploaded', order: 'desc' });
  const a = useAlbum(id, sort);
  const [show, setShow] = useState<Show>('all');
  const [who, setWho] = useState<string | null>(null);
  const filtered = show !== 'all' || who !== null;
  const { look } = a;
  const kept = useMemo(() => (filtered ? a.photos.filter((p) => keeps(p, show, who)) : a.photos), [a.photos, filtered, show, who]);
  // sorted, they go in groups under headings; the plain grid is just the photos (see src/albums/arrange.ts)
  const grouped = useMemo(() => groups(kept, look), [kept, look]);
  const photos = useMemo(() => grouped.flatMap((g) => g.photos), [grouped]);
  const own = filtered || look !== 'uploaded';
  const everyone = useMemo(() => people(a.photos), [a.photos]);
  // a filter looks through the whole album, and a heading counts it, so the rest of it is fetched for either
  const { hasMore, loadingMore, loadMore } = a;
  useEffect(() => { if (own && hasMore && !loadingMore) loadMore(); }, [own, hasMore, loadingMore, loadMore]);
  // what the viewer swipes through
  const list = `filter:${id}`;
  useEffect(() => { if (own) albumPhotos.set(list, photos); }, [own, photos, list]);
  useEffect(() => () => { albumPhotos.delete(list); }, [list]);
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
  const tile = gridTile(width, cols);
  const drawn = useMemo(() => rows(grouped, look, cols), [grouped, look, cols]);
  const laid = useMemo(() => places(drawn, { tile, gap: GRID.gap, pad: GRID.pad, heading: HEADING }), [drawn, tile]);

  // Sorted another way, the photos in view glide to their new places and the headings and labels come in behind them:
  // for that half second they are drawn by Glide, over a list whose own photos wait, unseen, where they will land
  const scrolled = usePageScrollY();
  const [top, setTop] = useState(0);
  const [tall, setTall] = useState(0);
  const [glide, setGlide] = useState<Gliding | null>(null);
  const seen = useSharedValue(1);
  const words = useSharedValue(1);
  const labels = useSharedValue(1);
  const was = useRef({ look, laid, grouped, photos });
  useLayoutEffect(() => {
    const before = was.current;
    was.current = { look, laid, grouped, photos };
    if (before.look === look) return;
    if (still || !top || !tall) {
      seen.value = 0;
      seen.value = withTiming(1, { duration: 200 });
      words.value = 1;
      labels.value = 1;
      return;
    }
    const from = (scrolled?.value ?? 0) - top;
    seen.value = 0;
    words.value = 0;
    labels.value = 0;
    words.value = withDelay(260, withTiming(1, { duration: 280 }));
    setGlide({
      key: Date.now(), was: before.look, photos: new Map([...before.photos, ...photos].map((p) => [p.id, p])), tile,
      moves: moves(before.laid.photos, laid.photos, tile, from, from + tall),
      headings: before.look === 'uploaded' ? [] : before.grouped.map((group) => ({ group, at: before.laid.headings.get(`h:${group.key}`)! })),
      y: -from, tall,
    });
  }, [look, laid, grouped, photos, still, top, tall, tile, scrolled, seen, words, labels]);
  // landed: the list's own photos show in the same places, and a moment later the ones that flew are taken away
  const landed = useCallback(() => {
    seen.value = 1;
    labels.value = withDelay(80, withTiming(1, { duration: 220 }));
    setTimeout(() => setGlide((g) => (g && Date.now() - g.key > 450 ? null : g)), 60);
  }, [seen, labels]);
  const album = a.album;
  const host = album?.role === 'host';
  const shareLink = album?.code ? `${API_BASE}/s/${album.code}` : null;

  const toggle = (p: Photo) => setSelected((cur) => { const n = new Set(cur); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; });
  const startSelect = () => { tick(); setSelecting(true); };
  const endSelect = () => { setSelecting(false); setSelected(new Set()); };
  // a finger dragged over the photos selects them (see src/albums/useSweep.ts)
  const ids = useMemo(() => photos.map((p) => p.id), [photos]);
  const { list: grid, gesture: sweep, sweeping } = useSweep({
    enabled: !glide && top > 0 && tall > 0, selecting, ids, selected, lines: laid.lines, tile, width, top, tall,
    full: top + laid.height - GRID.gap + softBar.end, foot: softBar.end, scrolled, onStart: startSelect, onChange: setSelected,
  });
  // the same two for every tile, so selecting redraws only the photos it changes
  const press = (p: Photo) => (selecting ? toggle(p) : go({ pathname: '/photo/[id]', params: { id: p.id, album: id, ...(own && { list }) } }));
  // a screen reader's long press comes here; a finger's is the hold that begins a drag
  const hold = (p: Photo) => { if (sweeping()) return; if (!selecting) startSelect(); toggle(p); };
  const acts = useRef({ press, hold });
  acts.current = { press, hold };
  const onPress = useCallback((p: Photo) => acts.current.press(p), []);
  const onHold = useCallback((p: Photo) => acts.current.hold(p), []);
  const chosen = useMemo(() => a.photos.filter((p) => selected.has(p.id)), [a.photos, selected]);


  const more = async () => {
    if (!album) return;
    type Act = 'select' | 'download' | 'bin' | 'settings' | 'games' | 'leave' | 'delete';
    const act = await choose<Act>({
      title: album.name,
      choices: [
        { value: 'select', label: t('Select photos') },
        { value: 'download', label: t('Download all') },
        ...(album.games !== false && (album.startsAt || album.zone) ? [{ value: 'games' as Act, label: t('Games') }] : []),
        { value: 'bin', label: t('Deleted and Hidden') },
        ...(host ? [{ value: 'settings' as Act, label: t('Album settings') }, { value: 'delete' as Act, label: t('Delete album'), danger: true }]
          : [{ value: 'leave' as Act, label: t('Leave album'), danger: true }]),
      ],
    });
    try {
      if (act === 'select') startSelect();
      if (act === 'download') { setBusy(true); await downloadAlbumZip(id, album.name); }
      if (act === 'games') go({ pathname: '/games/[albumId]', params: { albumId: id } });
      if (act === 'bin') go({ pathname: '/bin', params: { album: id } });
      if (act === 'settings') go({ pathname: '/album-settings/[id]', params: { id } });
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

  const guests = guestsOf(album);
  const status = album.live ? t('Live now') : album.status === 'upcoming' ? t('Coming up') : album.status === 'closed' ? t('Closed to new photos') : null;
  const header = (
    <View style={styles.header} onLayout={(e) => setTop(softBar.start + e.nativeEvent.layout.height + GRID.gap)}>
      <View style={styles.details}>
        <Text variant="small" tone="ink2">{facts([formatDate(album.startsAt || album.date), album.venue?.address || album.place])}</Text>
        <Text variant="small" tone="ink2">{facts([host ? t('Hosted by you') : album.hostName && t('Hosted by $1', album.hostName), t('%1 photos', a.total), guests ? t('%1 guests', guests) : '', album.mine ? t('%1 yours', album.mine) : ''])}</Text>
        {(!!status || (host && asking(album) > 0)) && <View style={styles.stats}>
          {!!status && <Pill text={status} tone={album.live ? 'tide' : 'ink2'} dot={album.live ? c.tide : undefined} />}
          {host && asking(album) > 0 && <Pill text={t('%1 waiting', asking(album))} tone="link" />}
        </View>}
      </View>
      {a.total > 0 && (
        <>
          <View style={styles.tools}>
            <Menu
              label={t('Sort photos')} width={220} align="start" style={styles.tool}
              items={[{ heading: t('Sort photos') }, ...SORTS.map((by) => ({ label: sortName(by, t), selected: sort.by === by, onPress: () => setSort(sortOf(by)) }))]}
              trigger={(open) => <Button style={styles.even} kind="glass" icon="sliders" title={sort.by === 'uploader' ? t('By person') : sortName(sort.by, t)} accessibilityLabel={`${t('Sort photos')}: ${sortName(sort.by, t)}`} onPress={open} />}
            />
            <Menu
              label={t('Added by')} width={240} align="end" style={styles.tool}
              items={[{ heading: t('Added by') }, { label: t('Everyone'), selected: who === null, onPress: () => setWho(null) },
                ...everyone.map((p) => ({ label: p.mine ? t('You') : p.name, detail: t('%1 photos', p.count), selected: who === p.name, onPress: () => setWho(p.name) }))]}
              trigger={(open) => <Button style={styles.even} kind="glass" icon="profile" title={who === null ? t('Everyone') : everyone.find((p) => p.name === who)?.mine ? t('You') : who} accessibilityLabel={`${t('Added by')}: ${who ?? t('Everyone')}`} onPress={open} />}
            />
          </View>
          <Segmented<Show>
            label={t('Show')} value={show} onChange={setShow} hug style={styles.filters}
            options={[{ value: 'all', label: t('All') }, { value: 'mine', label: t('Yours') }, { value: 'saved', label: t('Bookmarked') }, { value: 'reacted', label: t('With reactions') }]}
          />
        </>
      )}
      {(sending.length > 0 || failed.length > 0) && (
        <PopupPanel radius={radius.row} style={styles.uploadBar}>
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
        </PopupPanel>
      )}
      {a.checks.some((ch) => ch.state === 'checking' || ch.state === 'review') && (
        <Text variant="small" tone="ink3">{t('Some photos are being checked before they appear.')}</Text>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <TopBar
        title={selecting ? t('%1 selected', selected.size) : undefined}
        heading={selecting ? undefined : <GrowingTitle text={album.name} />}
        onBack={selecting ? endSelect : () => router.back()}
        right={selecting ? null : (
          <>
            <IconButton name="bookmark" active={!!album.saved} label={album.saved ? t('Remove bookmark') : t('Bookmark album')} onPress={bookmarkAlbum} />
            <IconButton name="more" label={t('More')} onPress={more} />
          </>
        )}
      />
      <SoftEdges {...softBar}>
      <GestureDetector gesture={sweep}>
      <View collapsable={false} style={{ flex: 1 }}>
      <Animated.FlatList
        ref={grid}
        {...backdrop}
        data={drawn}
        key={cols}
        keyExtractor={(r) => r.key}
        onLayout={(e) => setTall(e.nativeEvent.layout.height)}
        ListHeaderComponent={header}
        fadingEdgeLength={softBar}
        contentContainerStyle={{ paddingTop: softBar.start, paddingBottom: softBar.end, gap: GRID.gap }}
        onEndReached={a.loadMore}
        onEndReachedThreshold={0.6}
        refreshing={false}
        onRefresh={a.reload}
        ListEmptyComponent={filtered ? (hasMore ? <Loading /> : (
          <Empty icon="image" title={t('No photos match these choices.')}>
            <Button kind="glass" title={t('Show all')} onPress={() => { setShow('all'); setWho(null); }} />
          </Empty>
        )) : <Empty icon="image" title={t('No photos yet')} detail={t('Add the first ones from your gallery or camera.')} />}
        renderItem={({ item: row }) => ('heading' in row ? <Heading group={row.heading} seen={words} /> : (
          // hidden, and shown again, in the very same drawing that puts Glide up and takes it away
          <View style={[styles.row, glide && styles.unseen]}>
            {row.photos.map((p) => (
              <Tile
                key={p.id} photo={p} size={tile} selecting={selecting} on={selected.has(p.id)} picking={picking} foot={footOf(p, look)} seen={seen} words={labels}
                onPress={onPress} onLongPress={onHold}
              />
            ))}
          </View>
        ))}
      />
      </View>
      </GestureDetector>
      {glide && <Glide glide={glide} onDone={landed} />}
      </SoftEdges>

      {!selecting && (
        <PopupPanel radius={radius.pill} style={styles.addBar}>
          <Button icon="upload" title={t('Add photos')} onPress={() => uploads.pick(id, 'library')} style={styles.add} disabled={album.status === 'closed'} />
          {!!album.code && <IconButton name="qr" label={t('Invite')} onPress={() => setSharing(true)} />}
          <IconButton name="camera" label={t('Take a photo')} disabled={album.status === 'closed'} onPress={() => uploads.pick(id, 'camera')} />
        </PopupPanel>
      )}
      {selecting && (
        <PopupPanel radius={radius.menu} style={styles.selectBar}>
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
        </PopupPanel>
      )}

      {sharing && (
        <LiftModal onClose={() => setSharing(false)}>
          {() => (
            <PopupPanel style={styles.share}>
              <Text variant="title" style={{ textAlign: 'center' }}>{album.name}</Text>
              <Text tone="ink3" style={{ textAlign: 'center' }}>{t('Guests scan this to join')}</Text>
              {shareLink && <QrCode value={shareLink} size={240} />}
              <Text style={{ fontSize: 30, letterSpacing: 4 }} variant="title">{displayCode(album.code || '')}</Text>
              <View style={{ flexDirection: 'row', gap: space[2], alignSelf: 'stretch' }}>
                <Button style={{ flex: 1 }} icon="copy" kind="glass" title={t('Copy link')} onPress={async () => { if (shareLink) { await Clipboard.setStringAsync(shareLink); toast(t('Link copied')); } }} />
                <Button style={{ flex: 1 }} icon="share" title={t('Share')} onPress={() => shareLink && Share.share({ message: t('Join $1 on Momento: $2', album.name, shareLink) })} />
              </View>
            </PopupPanel>
          )}
        </LiftModal>
      )}
    </View>
  );
}

/**
 * A photo in the grid. Selecting, it draws in a little and shows its circle, empty or ticked; the change eases in with
 * `picking` (still with less motion), so it's plain that a long press began selecting (Audit #2 Issue 11)
 */
const Tile = memo(function Tile({ photo: p, size, selecting, on, picking, foot, seen, words, onPress, onLongPress }: {
  photo: Photo; size: number; selecting: boolean; on: boolean; picking: SharedValue<number>; onPress: (p: Photo) => void; onLongPress: (p: Photo) => void;
  /** what the sort goes by, at its foot; `words` fades it in, `seen` hides the whole photo while it is drawn gliding here */
  foot: string; seen: SharedValue<number>; words: SharedValue<number>;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  // the photo opens out of its tile, and goes back into it (see src/ui/zoom.ts). The tile itself never changes size,
  // so the viewer still finds it; only the picture inside draws in
  const { ref: mark, onLoad: shape } = zoomTile(p.id);
  const inset = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ scale: 1 - 0.07 * picking.value }] }));
  const circle = useAnimatedStyle(() => ({ opacity: picking.value, transform: [{ scale: 0.5 + 0.5 * picking.value }] }));
  return (
    <Pressable
      ref={mark}
      accessibilityRole="imagebutton"
      accessibilityLabel={foot ? `${t('Photo by $1', p.by)}, ${foot}` : t('Photo by $1', p.by)}
      accessibilityState={selecting ? { selected: on } : undefined}
      onPress={() => onPress(p)}
      onLongPress={() => onLongPress(p)}
      style={{ width: size, height: size }}
    >
      <Animated.View style={[styles.tileInside, inset]}>
        <Image source={{ uri: imageUri(p.miniUrl || p.thumbnailUrl) }} onLoad={shape} style={[styles.thumb, { backgroundColor: c.paper2 }, on && styles.picked]} />
        {!!foot && <PhotoFoot text={foot} seen={words} />}
        {!!p.reaction && <Text style={REACTED}>{p.reaction}</Text>}
      </Animated.View>
      {selecting && (
        <Animated.View style={[styles.tick, { backgroundColor: on ? c.tide : 'rgba(0,0,0,0.25)', borderColor: '#fff' }, circle]}>
          {on && <Icon name="check" size={16} color="#fff" strokeWidth={2.6} />}
        </Animated.View>
      )}
    </Pressable>
  );
});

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
  row: { flexDirection: 'row', gap: GRID.gap, paddingHorizontal: GRID.pad },
  tileInside: { flex: 1 },
  thumb: { width: '100%', height: '100%', borderRadius: GRID.corner },
  picked: { opacity: 0.75 },
  tick: { position: 'absolute', top: 6, end: 6, width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: gutter, paddingBottom: space[2], gap: space[4] },
  details: { gap: space[1] },
  stats: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2], marginTop: space[1] },
  tools: { flexDirection: 'row', gap: space[2] },
  unseen: { opacity: 0 },
  /** they share the width by their words, so neither needs two lines */
  tool: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  /** as tall as the one beside it, when large text takes two lines in either */
  even: { flexGrow: 1 },
  filters: { alignSelf: 'stretch' },
  addBar: { position: 'absolute', start: gutter, end: gutter, bottom: gutter, flexDirection: 'row', alignItems: 'center', gap: space[2], padding: 6 },
  add: { flex: 1 },
  barAction: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 52, borderRadius: radius.group, paddingHorizontal: 2 },
  barIcon: { height: 22 },
  faded: { opacity: 0.45 },
  uploadBar: { padding: space[3], gap: space[2] },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  selectBar: {
    position: 'absolute', start: gutter, end: gutter, bottom: gutter, flexDirection: 'row', gap: space[1],
    padding: space[1],
  },
  share: { padding: space[6], gap: space[4], alignItems: 'center', maxWidth: 420, width: '100%', alignSelf: 'center' },
});
