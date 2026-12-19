import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type Ref } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { FlatList } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { api, API_BASE, type Photo } from '@/api';
import { albumPhotos } from '@/poll/useAlbum';
import { binActions, binKind, binNotes, type BinAction } from '@/files/bin';
import { downloadPhotos } from '@/files/download';
import { useI18n } from '@/i18n';
import { Comments } from '@/photo/Comments';
import { enterViewer } from '@/photo/guard';
import { liked, picked, withReaction } from '@/photo/optimistic';
import { ReactionBar } from '@/photo/ReactionBar';
import { shapeFor } from '@/photo/shape';
import { ZoomablePhoto } from '@/photo/ZoomablePhoto';
import { useTheme } from '@/theme/ThemeProvider';
import { space, spring } from '@/theme/tokens';
import { pageOf, SCREEN_LEFT } from '@/ui/rtl';
import { IconButton } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { formatDate, timeAgo } from '@/ui/format';
import { success } from '@/ui/haptics';
import { imageUri } from '@/ui/imageUri';
import { Popover } from '@/ui/Popover';
import { findTile, fitRect, onScreen, rememberShape, shapeOf, type Rect } from '@/ui/zoom';

/**
 * The zoom between a grid tile and the photo: out on a spring that just settles past its mark (a little over 1%), home
 * on a quicker one that stops dead in the tile; the photo itself fades in over the picture that flew once it's nearly
 * there, and the bars slide in after. A fade with no tile to go to.
 */
const FLY = { ...spring(18, 1), overshootClamping: true };
const HOME = { ...spring(20, 0.85), overshootClamping: true };
const DIM = { duration: 280, easing: Easing.bezier(0.2, 0, 0, 1) };
const CLOSE = { duration: 240, easing: Easing.bezier(0.3, 0, 0.2, 1) };
const FADE = { duration: 200, easing: Easing.out(Easing.ease) };
const LAND = { duration: 150, easing: Easing.out(Easing.ease) };
const BARS = spring(16, 0.9);
const BOUNCE = spring(18, 0.82);

/** The picture flying between its tile and full screen: from `tile` (at 0) to `whole` (at 1) */
type Fly = { id: string; uri: string; tile: Rect; whole: Rect; closing?: boolean };

/**
 * A photo full size: swipe through the album, react, comment, bookmark, save to the gallery, report. Opened from Deleted
 * and Hidden (`from`), it swipes through those instead, with what can be done to them there (Audit #2 Issue 10).
 */
export default function PhotoViewer() {
  const params = useLocalSearchParams<{ id: string; album?: string; index?: string; list?: string; from?: string }>();
  const bin = binKind(params.from);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { still } = useTheme();
  const { toast, fail, choose, confirm } = useFeedback();
  // a list of its own (Saved, the bin, an album's filter) before the whole album
  const key = params.list ?? params.album ?? '';
  const [photos, setPhotos] = useState<Photo[]>(() => albumPhotos.get(key) ?? []);
  const start = Math.max(0, photos.findIndex((p) => p.id === params.id));
  const [index, setIndex] = useState(start);
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<'react' | 'comments' | null>(null);
  /** pinched or zoomed in: the pager holds still (see ZoomablePhoto) */
  const [zoomed, setZoomed] = useState(false);
  /** counts your reactions here, so the React button bounces as one is given */
  const [bump, setBump] = useState(0);
  const reactAt = useRef<ComponentRef<typeof View>>(null);
  const photo = photos[index];
  const current = useRef(photos);
  useEffect(() => { current.current = photos; });

  // A tile tapped twice quickly may push a second viewer over the first: it goes again at once, unseen (see guard.ts)
  const [entry] = useState(() => enterViewer());
  useEffect(() => {
    if (entry.dupe) router.back();
    return entry.leave;
  }, [entry]);

  /*
   * Opening and closing (Audit #2, Issue 12). The screen is see-through and has no animation of its own: the album
   * stays behind it while the tapped tile grows into the photo, shown whole, and the black fades in; closing, the photo
   * shrinks back into its tile. It always lands on the photo's own shape: not known yet, it waits a moment to learn it,
   * and fades in rather than flying to the wrong one. With no tile on screen to go to (opened from a notification, or
   * swiped to a photo scrolled out of the grid) it fades. Less motion: it just opens and closes.
   */
  const dim = useSharedValue(still ? 1 : 0);
  const shown = useSharedValue(still ? 1 : 0);
  const k = useSharedValue(0);
  /** flying out of the tile, until it's nearly landed */
  const opening = useSharedValue(false);
  /** the bars: in once it's landed, and as they're shown or hidden with a tap */
  const ui = useSharedValue(still ? 1 : 0);
  const [fly, setFly] = useState<Fly | null>(null);
  const [loaded, setLoaded] = useState<Record<string, true>>({});
  const [gone, setGone] = useState(still || entry.dupe);
  const [landed, setLanded] = useState(still);
  const closing = useRef(false);
  const fadeOut = useRef(false);
  /** carries on with the back (or other way out) that was held while the photo flew home */
  const go = useRef(() => {});

  useEffect(() => {
    if (still || entry.dupe) return;
    let live = true;
    const fade = () => {
      dim.set(withTiming(1, FADE));
      shown.set(withTiming(1, FADE, () => { 'worklet'; scheduleOnRN(setLanded, true); }));
    };
    const first = photos[start];
    const uri = first && imageUri(first.miniUrl || first.thumbnailUrl);
    findTile(params.id, (tile) => {
      if (!live) return;
      if (!first || !uri || !tile || !onScreen(tile, width, height)) { fade(); return; }
      shapeFor(first.id, uri, (shape) => {
        if (!live || closing.current) return;
        if (!shape) { fade(); return; }
        setFly({ id: first.id, uri, tile, whole: fitRect(shape, width, height) });
        opening.set(true);
        k.set(withSpring(1, FLY));
        dim.set(withTiming(1, DIM));
      });
    });
    return () => { live = false; };
    // once, as the screen opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // nearly landed: the photo itself fades in over the picture that flew, which stays under it until it has loaded
  useAnimatedReaction(() => opening.value && k.value > 0.96, (now) => {
    if (!now) return;
    opening.set(false);
    shown.set(withTiming(1, LAND));
    scheduleOnRN(setLanded, true);
  });

  // the bars slide in once it's landed, and out and in again with a tap on the photo
  useEffect(() => {
    if (!landed || closing.current) return;
    ui.set(still ? (chrome ? 1 : 0) : withSpring(chrome ? 1 : 0, BARS));
  }, [landed, chrome, still, ui]);

  usePreventRemove(!gone, ({ repeat }) => {
    if (closing.current) return;
    closing.current = true;
    go.current = repeat;
    setPanel(null);
    opening.set(false);
    ui.set(withTiming(0, FADE));
    const leave = () => { setGone(true); repeat(); };
    const fade = () => {
      setFly(null);
      dim.set(withTiming(0, FADE));
      // done or cut short, it leaves: a back must never be lost
      shown.set(withTiming(0, FADE, () => { 'worklet'; scheduleOnRN(leave); }));
    };
    if (!photo || fadeOut.current) { fade(); return; }
    const uri = imageUri(loaded[photo.id] ? photo.url : photo.miniUrl || photo.thumbnailUrl);
    const shape = shapeOf(photo.id);
    findTile(photo.id, (tile) => {
      if (!uri || !shape || !tile || !onScreen(tile, width, height)) { fade(); return; }
      // from where it is: full size, or still on its way out of the tile
      if (!fly) k.set(1);
      setFly({ id: photo.id, uri, tile, whole: fitRect(shape, width, height), closing: true });
    });
  });

  // the flying picture is on screen: the photo itself makes way, and it shrinks into its tile
  useEffect(() => {
    if (!fly?.closing) return;
    const leave = () => { setGone(true); go.current(); };
    shown.set(0);
    dim.set(withTiming(0, CLOSE));
    k.set(withSpring(0, HOME, () => { 'worklet'; scheduleOnRN(leave); }));
  }, [fly, shown, dim, k]);

  // Opened from a notification or link without the album loaded: this photo straight away, then, given its album,
  // the album's photos around it, so swiping goes through the album as it does from the grid (Audit #2, Issue 13)
  const [widened, setWidened] = useState(false);
  useEffect(() => {
    if (photos.some((p) => p.id === params.id)) return;
    setPhotos([{ id: params.id, url: `${API_BASE}/api/photos/${params.id}`, thumbnailUrl: `${API_BASE}/api/photos/${params.id}?size=thumb`, by: '' }]);
    const album = params.album;
    if (!album) return;
    let live = true;
    (async () => {
      // pages of 200, newest first as the album opens; an older photo is looked for a few pages back
      let all: Photo[] = [];
      let before: string | null | undefined;
      for (let i = 0; i < 5; i++) {
        const page = await api.albums.page(album, { limit: 200, before });
        all = [...all, ...page.photos.filter((p) => !all.some((x) => x.id === p.id))];
        if (all.some((p) => p.id === params.id) || !page.nextBefore) break;
        before = page.nextBefore;
      }
      const at = all.findIndex((p) => p.id === params.id);
      // gone from the album (deleted, or hidden from you): it stays on its own
      if (!live || at < 0) return;
      albumPhotos.set(album, all);
      setPhotos(all);
      setIndex(at);
      setWidened(true);
    })().catch(() => { /* offline: the one photo is still there */ });
    return () => { live = false; };
    // once, as the screen opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = useCallback((id: string, p: Partial<Photo> | ((p: Photo) => Partial<Photo>)) => {
    setPhotos((cur) => {
      const out = cur.map((x) => (x.id === id ? { ...x, ...(typeof p === 'function' ? p(x) : p) } : x));
      if (key) albumPhotos.set(key, out);
      return out;
    });
  }, [key]);

  /*
   * Reactions show at once (and the grid's too), before the server has them; if it says no they go back as they were,
   * with a toast. Only the latest change to a photo's reaction is kept or taken back: an older answer arriving late
   * changes nothing.
   */
  const sent = useRef<Record<string, number>>({});
  const setReaction = useCallback(async (id: string, emoji: string | null) => {
    const p = current.current.find((x) => x.id === id);
    if (!p) return;
    const before = { reactions: p.reactions, reaction: p.reaction ?? null };
    const n = (sent.current[id] ?? 0) + 1;
    sent.current[id] = n;
    update(id, (x) => withReaction(x, emoji));
    setBump((b) => b + 1);
    try {
      const r = await api.photos.react(id, emoji);
      if (sent.current[id] === n) update(id, { reactions: r.reactions, reaction: r.reaction });
    } catch (e) {
      if (sent.current[id] !== n) return;
      update(id, before);
      fail(e, t('Couldn’t save your reaction.'));
    }
  }, [update, fail, t]);

  /** A double tap: a heart (ZoomablePhoto draws it), and a like unless it's liked already; never un-liked */
  const like = useCallback((id: string) => {
    success();
    const p = current.current.find((x) => x.id === id);
    const next = p && liked(p.reaction);
    if (next) setReaction(id, next);
  }, [setReaction]);

  /** An emoji from the bar: it bounces, the bar shrinks back into the button, and the reaction shows at once */
  const react = (emoji: string) => {
    if (!photo) return;
    setReaction(photo.id, picked(photo.reaction, emoji));
    setTimeout(() => setPanel((v) => (v === 'react' ? null : v)), still ? 0 : 170);
  };

  const toggle = useCallback(() => setChrome((v) => !v), []);
  const onLoaded = useCallback((id: string, w: number, h: number) => {
    rememberShape(id, w, h);
    setLoaded((l) => (l[id] ? l : { ...l, [id]: true }));
  }, []);
  const comments = useCallback((change: (n: number) => number) => {
    if (photo) update(photo.id, (x) => ({ commentCount: change(x.commentCount ?? 0) }));
  }, [photo, update]);

  const bookmark = async () => {
    if (!photo) return;
    try {
      const { bookmarked } = await api.photos.bookmark(photo.id, !photo.bookmarked);
      update(photo.id, { bookmarked });
      toast(bookmarked ? t('Bookmarked') : t('Bookmark removed'));
    } catch (e) { fail(e); }
  };

  const save = async () => {
    if (!photo) return;
    try { await downloadPhotos([photo]); toast(t('Saved to your gallery')); } catch (e) { fail(e); }
  };

  const more = async () => {
    if (!photo) return;
    const act = await choose<'report' | 'delete'>({ title: t('Photo'), choices: [
      { value: 'report', label: t('Report this photo') },
      ...(photo.mine ? [{ value: 'delete' as const, label: t('Delete'), danger: true }] : []),
    ] });
    if (act === 'report') {
      const reason = await choose<'nudity' | 'abuse' | 'privacy' | 'copyright' | 'other'>({ title: t('What’s wrong with it?'), choices: [
        { value: 'nudity', label: t('Nudity or sexual content') }, { value: 'abuse', label: t('Bullying, hate or violence') },
        { value: 'privacy', label: t('It shows me and I want it removed') }, { value: 'copyright', label: t('It’s my photo, used without permission') },
        { value: 'other', label: t('Something else') },
      ] });
      if (!reason) return;
      try { await api.photos.report(photo.id, reason); toast(t('Thanks for telling us'), t('Our team will look at it.')); } catch (e) { fail(e); }
    }
    if (act === 'delete') await remove();
  };

  /** A photo gone from this list (deleted; or, from Deleted and Hidden, shown again, restored or deleted for good) */
  const drop = (id: string, done: string) => {
    const rest = photos.filter((p) => p.id !== id);
    if (key) albumPhotos.set(key, rest);
    // its tile is going too: the viewer fades rather than flying into it
    if (!rest.length) fadeOut.current = true;
    toast(done);
    if (!rest.length) { router.back(); return; }
    setPhotos(rest);
    setIndex((i) => Math.min(i, rest.length - 1));
  };

  const remove = async () => {
    if (!photo || !await confirm({ title: t('Delete this photo?'), body: t('It goes to Recently deleted for 30 days.'), ok: t('Delete'), danger: true })) return;
    try { await api.trash.move([photo.id]); drop(photo.id, t('Photo deleted')); } catch (e) { fail(e); }
  };

  // Deleted and Hidden: shown again in its album, back from the bin, or gone for good
  const unhide = async () => {
    const albumId = photo && binNotes.get(photo.id)?.albumId;
    if (!photo || !albumId) return;
    try { await api.albums.hide(albumId, { photoIds: [photo.id], hidden: false }); drop(photo.id, t('Photo shown again')); } catch (e) { fail(e); }
  };
  const restore = async () => {
    if (!photo) return;
    try {
      const r = await api.trash.restore({ photoIds: [photo.id] });
      // one hidden after reports stays in the bin until the team has looked at it
      if (!r.restored) { toast(t('This photo can’t be restored'), t('It was reported and is waiting for our team.'), { danger: true }); return; }
      drop(photo.id, t('Photo restored'));
    } catch (e) { fail(e); }
  };
  const purge = async () => {
    if (!photo || !await confirm({ title: t('Delete this photo for good?'), body: t('This can’t be undone.'), ok: t('Delete'), danger: true })) return;
    try { await api.trash.purge({ photoIds: [photo.id] }); drop(photo.id, t('Photo deleted for good')); } catch (e) { fail(e); }
  };

  const reactions = useMemo(() => Object.entries(photo?.reactions ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]), [photo]);
  const note = photo ? binNotes.get(photo.id) : undefined;
  const binAction = (a: BinAction) => {
    if (!photo) return null;
    if (a === 'unhide') return <Action key={a} icon="eye" label={t('Unhide')} onPress={unhide} />;
    if (a === 'bookmark') return <Action key={a} icon="bookmark" label={photo.bookmarked ? t('Saved') : t('Bookmark')} onPress={bookmark} on={photo.bookmarked} />;
    if (a === 'save') return <Action key={a} icon="download" label={t('Save')} onPress={save} />;
    if (a === 'delete') return <Action key={a} icon="trash" label={t('Delete')} onPress={remove} />;
    if (a === 'restore') return <Action key={a} icon="refresh" label={t('Restore')} onPress={restore} />;
    return <Action key={a} icon="trash" label={t('Delete for good')} onPress={purge} />;
  };

  const black = useAnimatedStyle(() => ({ opacity: dim.value }));
  const pager = useAnimatedStyle(() => ({ opacity: shown.value }));
  const topBar = useAnimatedStyle(() => ({ opacity: Math.min(Math.max(ui.value, 0), 1), transform: [{ translateY: -14 * (1 - ui.value) }] }));
  const bottomBar = useAnimatedStyle(() => ({ opacity: Math.min(Math.max(ui.value, 0), 1), transform: [{ translateY: 18 * (1 - ui.value) }] }));
  // the picture that flew in stays under the photo until the full-size one has loaded over it
  const flying = fly && (fly.closing || !landed || shownBelow(fly, photo, loaded));
  const bars = landed && chrome ? 'box-none' : 'none';

  if (entry.dupe) return null;
  return (
    <View style={{ flex: 1 }}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, black]} />
      {flying && <Flyer fly={fly} k={k} />}
      <Animated.View style={[{ flex: 1 }, pager]}>
        <FlatList
          // drawn again once the album is in, to open at this photo's place in it
          key={widened ? 'album' : 'photo'}
          data={photos}
          extraData={index}
          horizontal
          pagingEnabled
          // zoomed in, one finger moves the photo, not the pager; and a pinch can take over from a pager that has just
          // begun to move (it settles back on its page), rather than the pinch being lost
          scrollEnabled={!zoomed}
          disallowInterruption={false}
          initialScrollIndex={start}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(p) => p.id}
          showsHorizontalScrollIndicator={false}
          // right to left the first photo is at the right end: count from there (Audit #2 Issue 23)
          onMomentumScrollEnd={(e) => setIndex(pageOf(e, width))}
          windowSize={3}
          renderItem={({ item, index: i }) => (
            <ZoomablePhoto
              photo={item} width={width} height={height} active={i === index}
              label={item.by ? t('Photo by $1', item.by) : binNotes.get(item.id)?.albumName ?? t('Photo')}
              onTap={toggle} onLike={bin ? undefined : like} onZoom={setZoomed} onLoaded={onLoaded}
            />
          )}
        />
      </Animated.View>

      {photo && (
        <View pointerEvents={bars} style={StyleSheet.absoluteFill}>
          <Animated.View style={[styles.top, { paddingTop: insets.top + 4 }, topBar]}>
            <IconButton name="back" label={t('Back')} color="#fff" onPress={() => router.back()} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong" style={{ color: '#fff' }} numberOfLines={1}>{photo.by || note?.albumName}</Text>
              {bin ? (
                <Text variant="caption" style={{ color: '#C3D2D1' }} numberOfLines={1}>
                  {note?.purgeAt ? t('Until $1', formatDate(note.purgeAt)) : photo.by ? note?.albumName : ''}
                </Text>
              ) : !!photo.at && <Text variant="caption" style={{ color: '#C3D2D1' }}>{timeAgo(photo.at)}</Text>}
            </View>
            <Text variant="caption" style={{ color: '#C3D2D1' }}>{index + 1} / {photos.length}</Text>
            {!bin && <IconButton name="more" label={t('More')} color="#fff" onPress={more} />}
          </Animated.View>
          <Animated.View style={[styles.bottom, { paddingBottom: insets.bottom + space[3] }, bottomBar]}>
            {!bin && reactions.length > 0 && (
              <View style={styles.counts}>
                {reactions.slice(0, 6).map(([e, n]) => <Text key={e} style={{ color: '#fff' }}>{e} {n}</Text>)}
              </View>
            )}
            {bin ? <View style={styles.actions}>{binActions(bin, note?.canDelete).map(binAction)}</View> : <View style={styles.actions}>
              <Action anchor={reactAt} icon="smile" label={photo.reaction ? photo.reaction : t('React')} onPress={() => setPanel('react')} emoji={photo.reaction ?? undefined} bump={bump} />
              <Action icon="comment" label={photo.commentCount ? String(photo.commentCount) : t('Comment')} onPress={() => setPanel('comments')} />
              <Action icon="bookmark" label={photo.bookmarked ? t('Saved') : t('Bookmark')} onPress={bookmark} on={photo.bookmarked} />
              <Action icon="download" label={t('Save')} onPress={save} />
            </View>}
          </Animated.View>
        </View>
      )}

      {!bin && (
        <Popover anchor={reactAt} open={panel === 'react'} onClose={() => setPanel(null)} label={t('React')}>
          <ReactionBar current={photo?.reaction} onPick={react} />
        </Popover>
      )}

      {photo && panel === 'comments' && (
        <Comments photoId={photo.id} onClose={() => setPanel(null)} onCount={comments} />
      )}
    </View>
  );
}

/** Whether the picture that flew in still shows under the photo: until its full size has loaded, or it's swiped away */
function shownBelow(fly: Fly, photo: Photo | undefined, loaded: Record<string, true>) {
  return photo?.id === fly.id && !loaded[fly.id];
}

/**
 * The picture flying between its tile and the photo: a box growing from the tile to where the photo sits whole, the
 * picture covering it, so the tile's square crop opens out into the whole photo (and closes back into it). Moved and
 * scaled only: the box is the photo's whole size, squeezed to the tile's shape, and the picture in it is squeezed back
 * the other way, so it's never stretched.
 */
function Flyer({ fly, k }: { fly: Fly; k: SharedValue<number> }) {
  const { tile: a, whole: b } = fly;
  const box = useAnimatedStyle(() => {
    const p = k.value;
    const sx = (a.width + (b.width - a.width) * p) / b.width;
    const sy = (a.height + (b.height - a.height) * p) / b.height;
    const ax = a.x + a.width / 2;
    const ay = a.y + a.height / 2;
    return {
      // tile and photo are measured from the screen's left, also right to left; a transform is too
      transform: [
        { translateX: (ax + (b.x + b.width / 2 - ax) * p) - (b.x + b.width / 2) },
        { translateY: (ay + (b.y + b.height / 2 - ay) * p) - (b.y + b.height / 2) },
        { scaleX: sx }, { scaleY: sy },
      ],
    };
  });
  const picture = useAnimatedStyle(() => {
    const p = k.value;
    const sx = (a.width + (b.width - a.width) * p) / b.width;
    const sy = (a.height + (b.height - a.height) * p) / b.height;
    const cover = Math.max(sx, sy);
    return { transform: [{ scaleX: cover / sx }, { scaleY: cover / sy }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.flyer, { [SCREEN_LEFT]: b.x, top: b.y, width: b.width, height: b.height }, box]}>
      <Animated.Image source={{ uri: fly.uri }} style={[StyleSheet.absoluteFill, picture]} resizeMode="cover" />
    </Animated.View>
  );
}

function Action({ icon, label, onPress, on, emoji, anchor, bump }: {
  icon: IconName; label: string; onPress: () => void; on?: boolean; emoji?: string;
  /** for the emoji bar to grow out of */
  anchor?: Ref<ComponentRef<typeof View>>;
  /** changes as a reaction is given: the emoji bounces */
  bump?: number;
}) {
  const { c, still } = useTheme();
  const pop = useSharedValue(1);
  const seen = useRef(bump);
  useEffect(() => {
    if (seen.current === bump) return;
    seen.current = bump;
    if (!still) pop.set(withSequence(withSpring(1.15, BOUNCE), withSpring(1, BOUNCE)));
  }, [bump, still, pop]);
  const bounce = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <Pressable ref={anchor} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.action} hitSlop={6}>
      <Animated.View style={bounce}>
        {emoji ? <Text style={{ fontSize: 24, lineHeight: 28 }}>{emoji}</Text> : <Icon name={icon} color={on ? (c.scheme === 'dark' ? c.link : '#FFB27A') : '#fff'} size={26} />}
      </Animated.View>
      <Text variant="caption" style={{ color: '#EEF3F2' }} numberOfLines={1}>{emoji ? '' : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flyer: { position: 'absolute', overflow: 'hidden', borderRadius: 2 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[2], paddingBottom: space[2], backgroundColor: 'rgba(0,0,0,0.45)' },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingTop: space[3], backgroundColor: 'rgba(0,0,0,0.45)', gap: space[2] },
  counts: { flexDirection: 'row', gap: space[3], justifyContent: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'space-around' },
  action: { alignItems: 'center', gap: 2, minWidth: 64, minHeight: 48 },
});
