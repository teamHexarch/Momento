import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, API_BASE, type Comment, type Photo } from '@/api';
import { albumPhotos } from '@/poll/useAlbum';
import { downloadPhotos } from '@/files/download';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { IconButton } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { timeAgo } from '@/ui/format';
import { imageUri } from '@/ui/imageUri';

/** The quick reactions; any single emoji works on the server, these are the ones offered first */
const QUICK = ['❤️', '😂', '😍', '🔥', '👏', '😮', '🥹', '🎉'];

/** A photo full size: swipe through the album, react, comment, bookmark, save to the gallery, report */
export default function PhotoViewer() {
  const params = useLocalSearchParams<{ id: string; album?: string; index?: string; list?: string }>();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { toast, fail, choose, confirm } = useFeedback();
  const key = params.album ?? params.list ?? '';
  const [photos, setPhotos] = useState<Photo[]>(() => albumPhotos.get(key) ?? []);
  const start = Math.max(0, photos.findIndex((p) => p.id === params.id));
  const [index, setIndex] = useState(start);
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<'react' | 'comments' | null>(null);
  const list = useRef<FlatList<Photo>>(null);
  const photo = photos[index];

  // Opened from a notification or link without the album loaded: just this photo
  useEffect(() => {
    if (photos.length) return;
    setPhotos([{ id: params.id, url: `${API_BASE}/api/photos/${params.id}`, thumbnailUrl: `${API_BASE}/api/photos/${params.id}?size=thumb`, by: '' }]);
  }, [photos.length, params.id]);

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
    if (act === 'delete' && await confirm({ title: t('Delete this photo?'), body: t('It goes to Recently deleted for 30 days.'), ok: t('Delete'), danger: true })) {
      try {
        await api.trash.move([photo.id]);
        const rest = photos.filter((p) => p.id !== photo.id);
        if (key) albumPhotos.set(key, rest);
        if (!rest.length) { router.back(); return; }
        setPhotos(rest);
        setIndex((i) => Math.min(i, rest.length - 1));
        toast(t('Photo deleted'));
      } catch (e) { fail(e); }
    }
  };

  const reactions = useMemo(() => Object.entries(photo?.reactions ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]), [photo]);

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <FlatList
        ref={list}
        data={photos}
        horizontal
        pagingEnabled
        initialScrollIndex={start}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        keyExtractor={(p) => p.id}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        windowSize={3}
        renderItem={({ item }) => (
          <Pressable onPress={() => setChrome((v) => !v)} style={{ width, height, justifyContent: 'center' }} accessibilityLabel={t('Photo by $1', item.by)}>
            <Image source={{ uri: imageUri(item.url) }} defaultSource={undefined} style={{ width, height }} resizeMode="contain" />
          </Pressable>
        )}
      />

      {chrome && photo && (
        <>
          <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
            <IconButton name="back" label={t('Back')} color="#fff" onPress={() => router.back()} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong" style={{ color: '#fff' }} numberOfLines={1}>{photo.by}</Text>
              {!!photo.at && <Text variant="caption" style={{ color: '#C3D2D1' }}>{timeAgo(photo.at)}</Text>}
            </View>
            <Text variant="caption" style={{ color: '#C3D2D1' }}>{index + 1} / {photos.length}</Text>
            <IconButton name="more" label={t('More')} color="#fff" onPress={more} />
          </View>
          <View style={[styles.bottom, { paddingBottom: insets.bottom + space[3] }]}>
            {reactions.length > 0 && (
              <View style={styles.counts}>
                {reactions.slice(0, 6).map(([e, n]) => <Text key={e} style={{ color: '#fff' }}>{e} {n}</Text>)}
              </View>
            )}
            <View style={styles.actions}>
              <Action icon="smile" label={photo.reaction ? photo.reaction : t('React')} onPress={() => setPanel('react')} emoji={photo.reaction ?? undefined} />
              <Action icon="comment" label={photo.commentCount ? String(photo.commentCount) : t('Comment')} onPress={() => setPanel('comments')} />
              <Action icon="bookmark" label={photo.bookmarked ? t('Saved') : t('Bookmark')} onPress={bookmark} on={photo.bookmarked} />
              <Action icon="download" label={t('Save')} onPress={save} />
            </View>
          </View>
        </>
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
