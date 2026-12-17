import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { api, API_BASE, type Comment, type Photo } from '@/api';
import { albumPhotos } from '@/poll/useAlbum';
import { binActions, binKind, binNotes, type BinAction } from '@/files/bin';
import { downloadPhotos } from '@/files/download';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { pageOf, SCREEN_LEFT } from '@/ui/rtl';
import { IconButton } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { formatDate, timeAgo } from '@/ui/format';
import { imageUri } from '@/ui/imageUri';
import { findTile, fitRect, onScreen, rememberShape, shapeOf, type Rect } from '@/ui/zoom';

/** The quick reactions; any single emoji works on the server, these are the ones offered first */
const QUICK = ['❤️', '😂', '😍', '🔥', '👏', '😮', '🥹', '🎉'];

/** The zoom between a grid tile and the photo: quick to open, a little quicker to close; a fade with no tile to go to */
const OPEN = { duration: 320, easing: Easing.bezier(0.2, 0, 0, 1) };
const CLOSE = { duration: 260, easing: Easing.bezier(0.3, 0, 0.2, 1) };
const FADE = { duration: 200, easing: Easing.out(Easing.ease) };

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
  const key = params.album ?? params.list ?? '';
  const [photos, setPhotos] = useState<Photo[]>(() => albumPhotos.get(key) ?? []);
  const start = Math.max(0, photos.findIndex((p) => p.id === params.id));
  const [index, setIndex] = useState(start);
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<'react' | 'comments' | null>(null);
  const list = useRef<FlatList<Photo>>(null);
  const photo = photos[index];

  /*
   * Opening and closing (Audit #2, Issue 12). The screen is see-through and has no animation of its own: the album
   * stays behind it while the tapped tile grows into the photo, shown whole, and the black fades in; closing, the photo
   * shrinks back into its tile. With no tile on screen to go to (opened from a notification, or swiped to a photo
   * scrolled out of the grid) it fades. Less motion: it just opens and closes.
   */
  const dim = useSharedValue(still ? 1 : 0);
  const shown = useSharedValue(still ? 1 : 0);
  const k = useSharedValue(0);
  const [fly, setFly] = useState<Fly | null>(null);
  const [loaded, setLoaded] = useState<Record<string, true>>({});
  const [gone, setGone] = useState(still);
  const [landed, setLanded] = useState(false);
  const closing = useRef(false);
  const fadeOut = useRef(false);
  /** carries on with the back (or other way out) that was held while the photo flew home */
  const go = useRef(() => {});

  useEffect(() => {
    if (still) return;
    const first = photos[start];
    const uri = first && imageUri(first.miniUrl || first.thumbnailUrl);
    findTile(params.id, (tile) => {
      if (first && uri && tile && onScreen(tile, width, height)) {
        setFly({ id: first.id, uri, tile, whole: fitRect(shapeOf(first.id), width, height) });
        k.set(withTiming(1, OPEN, (done) => { 'worklet'; if (done) { shown.set(1); scheduleOnRN(setLanded, true); } }));
        dim.set(withTiming(1, OPEN));
      } else {
        dim.set(withTiming(1, FADE));
        shown.set(withTiming(1, FADE));
      }
    });
    // once, as the screen opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  usePreventRemove(!gone, ({ repeat }) => {
    if (closing.current) return;
    closing.current = true;
    go.current = repeat;
    const leave = () => { setGone(true); repeat(); };
    const fade = () => {
      setFly(null);
      dim.set(withTiming(0, FADE));
      // done or cut short, it leaves: a back must never be lost
      shown.set(withTiming(0, FADE, () => { 'worklet'; scheduleOnRN(leave); }));
    };
    if (!photo || fadeOut.current) { fade(); return; }
    const uri = imageUri(loaded[photo.id] ? photo.url : photo.miniUrl || photo.thumbnailUrl);
    findTile(photo.id, (tile) => {
      if (!uri || !tile || !onScreen(tile, width, height)) { fade(); return; }
      // from where it is: full size, or still on its way out of the tile
      if (!fly) k.set(1);
      setFly({ id: photo.id, uri, tile, whole: fitRect(shapeOf(photo.id), width, height), closing: true });
    });
  });

  // the flying picture is on screen: the photo itself makes way, and it shrinks into its tile
  useEffect(() => {
    if (!fly?.closing) return;
    const leave = () => { setGone(true); go.current(); };
    shown.set(0);
    dim.set(withTiming(0, CLOSE));
    k.set(withTiming(0, CLOSE, () => { 'worklet'; scheduleOnRN(leave); }));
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

  const update = useCallback((id: string, p: Partial<Photo>) => {
    setPhotos((cur) => {
      const out = cur.map((x) => (x.id === id ? { ...x, ...p } : x));
      if (key) albumPhotos.set(key, out);
      return out;
    });
  }, [key]);

  const react = async (emoji: string | null) => {
    if (!photo) return;
    setPanel(null);
    try {
      const r = await api.photos.react(photo.id, photo.reaction === emoji ? null : emoji);
      update(photo.id, { reactions: r.reactions, reaction: r.reaction });
    } catch (e) { fail(e); }
  };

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
  // the picture that flew in stays under the photo until the full-size one has loaded over it
  const flying = fly && (fly.closing || !landed || shownBelow(fly, photo, loaded));

  return (
    <View style={{ flex: 1 }}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, black]} />
      {flying && <Flyer fly={fly} k={k} />}
      <Animated.View style={[{ flex: 1 }, pager]}>
        <FlatList
          // drawn again once the album is in, to open at this photo's place in it
          key={widened ? 'album' : 'photo'}
          ref={list}
          data={photos}
          horizontal
          pagingEnabled
          initialScrollIndex={start}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(p) => p.id}
          showsHorizontalScrollIndicator={false}
          // right to left the first photo is at the right end: count from there (Audit #2 Issue 23)
          onMomentumScrollEnd={(e) => setIndex(pageOf(e, width))}
          windowSize={3}
          renderItem={({ item }) => (
            <Pressable onPress={() => setChrome((v) => !v)} style={{ width, height, justifyContent: 'center' }} accessibilityLabel={item.by ? t('Photo by $1', item.by) : binNotes.get(item.id)?.albumName ?? t('Photo')}>
              <Image source={{ uri: imageUri(item.url) }} defaultSource={undefined} style={{ width, height }} resizeMode="contain"
                onLoad={(e) => { rememberShape(item.id, e.nativeEvent.source.width, e.nativeEvent.source.height); setLoaded((l) => (l[item.id] ? l : { ...l, [item.id]: true })); }} />
            </Pressable>
          )}
        />
      </Animated.View>

      {chrome && photo && (
        <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, black]}>
          <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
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
          </View>
          <View style={[styles.bottom, { paddingBottom: insets.bottom + space[3] }]}>
            {!bin && reactions.length > 0 && (
              <View style={styles.counts}>
                {reactions.slice(0, 6).map(([e, n]) => <Text key={e} style={{ color: '#fff' }}>{e} {n}</Text>)}
              </View>
            )}
            {bin ? <View style={styles.actions}>{binActions(bin, note?.canDelete).map(binAction)}</View> : <View style={styles.actions}>
              <Action icon="smile" label={photo.reaction ? photo.reaction : t('React')} onPress={() => setPanel('react')} emoji={photo.reaction ?? undefined} />
              <Action icon="comment" label={photo.commentCount ? String(photo.commentCount) : t('Comment')} onPress={() => setPanel('comments')} />
              <Action icon="bookmark" label={photo.bookmarked ? t('Saved') : t('Bookmark')} onPress={bookmark} on={photo.bookmarked} />
              <Action icon="download" label={t('Save')} onPress={save} />
            </View>}
          </View>
        </Animated.View>
      )}

      <Modal visible={panel === 'react'} transparent animationType="fade" onRequestClose={() => setPanel(null)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setPanel(null)} accessibilityLabel={t('Close')} />
        <View style={[styles.emojiBar, { bottom: insets.bottom + 110 }]}>
          {QUICK.map((e) => (
            <Pressable key={e} accessibilityRole="button" accessibilityLabel={e} onPress={() => react(e)}
              style={[styles.emoji, photo?.reaction === e && { backgroundColor: 'rgba(255,255,255,0.25)' }]}>
              <Text style={{ fontSize: 28, lineHeight: 34 }}>{e}</Text>
            </Pressable>
          ))}
        </View>
      </Modal>

      {photo && panel === 'comments' && (
        <Comments photo={photo} onClose={() => setPanel(null)} onCount={(n) => update(photo.id, { commentCount: n })} />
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
 * picture covering it, so the tile's square crop opens out into the whole photo (and closes back into it)
 */
function Flyer({ fly, k }: { fly: Fly; k: SharedValue<number> }) {
  const { tile: a, whole: b } = fly;
  const box = useAnimatedStyle(() => ({
    // tile and photo are measured from the screen's left, also right to left
    [SCREEN_LEFT]: a.x + (b.x - a.x) * k.value,
    top: a.y + (b.y - a.y) * k.value,
    width: a.width + (b.width - a.width) * k.value,
    height: a.height + (b.height - a.height) * k.value,
    borderRadius: 4 * (1 - k.value),
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.flyer, box]}>
      <Image source={{ uri: fly.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
    </Animated.View>
  );
}

function Action({ icon, label, onPress, on, emoji }: { icon: IconName; label: string; onPress: () => void; on?: boolean; emoji?: string }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.action} hitSlop={6}>
      {emoji ? <Text style={{ fontSize: 24, lineHeight: 28 }}>{emoji}</Text> : <Icon name={icon} color={on ? (c.scheme === 'dark' ? c.link : '#FFB27A') : '#fff'} size={26} />}
      <Text variant="caption" style={{ color: '#EEF3F2' }} numberOfLines={1}>{emoji ? '' : label}</Text>
    </Pressable>
  );
}

/** Comments on one photo: up to 50, 200 characters each; your own (or any, for the host) can be deleted */
function Comments({ photo, onClose, onCount }: { photo: Photo; onClose: () => void; onCount: (n: number) => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const { fail, confirm } = useFeedback();
  const insets = useSafeAreaInsets();
  const [list, setList] = useState<Comment[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [off, setOff] = useState(false);

  useEffect(() => {
    api.photos.comments(photo.id).then((r) => { setList(r.comments); if (r.allowComments === false) setOff(true); }).catch((e) => { fail(e); setList([]); });
  }, [photo.id, fail]);

  const send = async () => {
    const v = text.trim();
    if (!v) return;
    setBusy(true);
    try {
      const r = await api.photos.comment(photo.id, v);
      setList((cur) => [...(cur ?? []), r.comment]);
      onCount(r.commentCount);
      setText('');
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }]} onPress={onClose} accessibilityLabel={t('Close')} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheetWrap} pointerEvents="box-none">
        <View style={[styles.sheet, { backgroundColor: c.print, paddingBottom: insets.bottom + space[3] }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text variant="heading" style={{ flex: 1 }}>{t('Comments')}</Text>
            <IconButton name="close" label={t('Close')} onPress={onClose} />
          </View>
          <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: space[3] }}>
            {list === null ? <Text tone="ink3">{t('Loading…')}</Text> : list.length === 0 ? (
              <Text tone="ink3">{t('No comments yet. Say something nice.')}</Text>
            ) : list.map((cm) => (
              <View key={cm.id} style={{ flexDirection: 'row', gap: space[2], alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  <Text variant="small" tone="ink3">{cm.by} · {timeAgo(cm.at)}</Text>
                  <Text>{cm.text}</Text>
                </View>
                {cm.canDelete && (
                  <IconButton name="trash" size={18} label={t('Delete comment')} onPress={async () => {
                    if (!(await confirm({ title: t('Delete this comment?'), ok: t('Delete'), danger: true }))) return;
                    try {
                      await api.photos.deleteComment(photo.id, cm.id);
                      setList((cur) => (cur ?? []).filter((x) => x.id !== cm.id));
                      onCount(Math.max(0, (photo.commentCount ?? 1) - 1));
                    } catch (e) { fail(e); }
                  }} />
                )}
              </View>
            ))}
          </ScrollView>
          {off ? <Text tone="ink3" variant="small">{t('The host has turned comments off for this album.')}</Text> : (
            <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}>
              <TextInput
                value={text} onChangeText={setText} maxLength={200} placeholder={t('Add a comment')} placeholderTextColor={c.ink3}
                style={[styles.input, { color: c.ink, borderColor: c.rule, backgroundColor: c.paper }]} onSubmitEditing={send} returnKeyType="send"
                accessibilityLabel={t('Add a comment')}
              />
              <IconButton name="forward" label={t('Send')} onPress={send} color={busy ? c.ink3 : c.tide} />
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flyer: { position: 'absolute', overflow: 'hidden' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[2], paddingBottom: space[2], backgroundColor: 'rgba(0,0,0,0.45)' },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingTop: space[3], backgroundColor: 'rgba(0,0,0,0.45)', gap: space[2] },
  counts: { flexDirection: 'row', gap: space[3], justifyContent: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'space-around' },
  action: { alignItems: 'center', gap: 2, minWidth: 64, minHeight: 48 },
  emojiBar: { position: 'absolute', left: space[4], right: space[4], flexDirection: 'row', justifyContent: 'space-between', backgroundColor: 'rgba(20,40,48,0.94)', borderRadius: radius.pill, padding: space[2] },
  emoji: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, padding: space[5], gap: space[3] },
  input: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space[4], fontFamily: fonts.body, fontSize: 16 },
});
