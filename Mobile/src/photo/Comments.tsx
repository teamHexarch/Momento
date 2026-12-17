import { memo, useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { api, type Comment } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, motion, radius, space } from '@/theme/tokens';
import { IconButton } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { timeAgo } from '@/ui/format';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { confirmed, dropped, pending, restored } from './optimistic';

type Row = Comment & { sending?: boolean; key?: string };

const GLIDE = Easing.bezier(...motion.ease.glide);
let made = 0;

/**
 * Comments on one photo, in a sheet up from the bottom: up to 50, 200 characters each; your own (or any, for the host)
 * can be deleted. Yours shows the moment you send it, faded and "Sending…", until the server has it (taken back, with
 * the words back in the box, if it can't). `onCount` changes the photo's count of comments.
 */
export function Comments({ photoId, onClose, onCount }: {
  photoId: string; onClose: () => void;
  onCount: (change: (n: number) => number) => void;
}) {
  const { still } = useTheme();
  const { t } = useI18n();
  const { fail, confirm } = useFeedback();
  const [list, setList] = useState<Row[] | null>(null);
  const [off, setOff] = useState(false);
  const [busy, setBusy] = useState(false);
  // how much of the list's bottom the text box covers with the keyboard up (only when the keyboard is very tall)
  const [covered, setCovered] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  /** the list scrolls to its end the next time it changes size: as it loads, and after you comment */
  const stick = useRef(true);
  const count = useRef(onCount);
  useEffect(() => { count.current = onCount; });

  useEffect(() => {
    api.photos.comments(photoId)
      .then((r) => { setList(r.comments); if (r.allowComments === false) setOff(true); })
      .catch((e) => { fail(e); setList([]); });
  }, [photoId, fail]);

  const end = useCallback(() => scroller.current?.scrollToEnd({ animated: !still }), [still]);

  const send = useCallback(async (text: string) => {
    made += 1;
    const id = `sending-${made}`;
    stick.current = true;
    setBusy(true);
    setList((cur) => pending(cur, { id, text, by: t('You'), at: new Date().toISOString() }));
    count.current((n) => n + 1);
    try {
      const r = await api.photos.comment(photoId, text);
      setList((cur) => confirmed(cur, id, r.comment));
      count.current(() => r.commentCount);
      return true;
    } catch (e) {
      setList((cur) => dropped(cur, id));
      count.current((n) => Math.max(0, n - 1));
      fail(e, t('Couldn’t post your comment.'));
      return false;
    } finally { setBusy(false); }
  }, [photoId, fail, t]);

  const remove = useCallback(async (cm: Row) => {
    if (!(await confirm({ title: t('Delete this comment?'), ok: t('Delete'), danger: true }))) return;
    let at = -1;
    setList((cur) => { at = (cur ?? []).findIndex((x) => x.id === cm.id); return dropped(cur, cm.id); });
    count.current((n) => Math.max(0, n - 1));
    try {
      await api.photos.deleteComment(photoId, cm.id);
    } catch (e) {
      setList((cur) => restored(cur, cm, at));
      count.current((n) => n + 1);
      fail(e, t('Couldn’t delete the comment.'));
    }
  }, [photoId, confirm, fail, t]);

  const keyboard = useCallback((up: boolean, cover: number) => {
    setCovered(cover);
    // the newest comments stay in sight above the keyboard
    if (up) { stick.current = true; setTimeout(end, 0); }
  }, [end]);

  const enter = still ? undefined : FadeInDown.duration(280).easing(GLIDE).withInitialValues({ transform: [{ translateY: 12 }] });
  const leave = still ? undefined : FadeOut.duration(180);
  const move = still ? undefined : LinearTransition.duration(240).easing(GLIDE);

  return (
    <Sheet
      title={t('Comments')} onClose={onClose} onKeyboard={keyboard}
      footer={off ? <Text tone="ink3" variant="small" style={styles.off}>{t('The host has turned comments off for this album.')}</Text>
        : <Composer onSend={send} busy={busy} />}
    >
      <ScrollView
        ref={scroller} style={styles.fill} contentContainerStyle={[styles.list, { paddingBottom: space[3] + covered }]}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        onContentSizeChange={() => { if (stick.current) { stick.current = false; end(); } }}
      >
        {list === null ? <Text tone="ink3">{t('Loading…')}</Text> : list.length === 0 ? (
          <Animated.View entering={still ? undefined : FadeIn.duration(200)}>
            <Text tone="ink3">{t('No comments yet. Say something nice.')}</Text>
          </Animated.View>
        ) : list.map((cm) => (
          <Animated.View key={cm.key ?? cm.id} entering={enter} exiting={leave} layout={move}>
            <CommentRow comment={cm} onDelete={remove} />
          </Animated.View>
        ))}
      </ScrollView>
    </Sheet>
  );
}

const CommentRow = memo(function CommentRow({ comment: cm, onDelete }: { comment: Row; onDelete: (cm: Row) => void }) {
  const { t } = useI18n();
  return (
    <View style={[styles.row, cm.sending && styles.sending]}>
      <View style={styles.fill}>
        <Text variant="small" tone="ink3">{cm.by} · {cm.sending ? t('Sending…') : timeAgo(cm.at)}</Text>
        <Text>{cm.text}</Text>
      </View>
      {cm.canDelete && !cm.sending && <IconButton name="trash" size={18} label={t('Delete comment')} onPress={() => onDelete(cm)} />}
    </View>
  );
});

/**
 * The text box and its send button, on their own: typing changes only this, never the list above. Sending clears the
 * box at once; while one is on its way the button waits, with a spinner, so a comment can't go twice.
 */
const Composer = memo(function Composer({ onSend, busy }: { onSend: (text: string) => Promise<boolean>; busy: boolean }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const [text, setText] = useState('');
  const ready = !!text.trim() && !busy;
  const go = async () => {
    const v = text.trim();
    if (!v || busy) return;
    setText('');
    // not sent: the words come back, unless something new was typed meanwhile
    if (!(await onSend(v))) setText((now) => now || v);
  };
  return (
    <View style={styles.composer}>
      <TextInput
        value={text} onChangeText={setText} maxLength={200} placeholder={t('Add a comment')} placeholderTextColor={c.ink3}
        style={[styles.input, { color: c.ink, borderColor: c.rule, backgroundColor: c.paper }]}
        onSubmitEditing={go} submitBehavior="submit" returnKeyType="send" accessibilityLabel={t('Add a comment')}
      />
      <View>
        <IconButton name="forward" label={t('Send')} onPress={go} disabled={!ready} color={busy ? 'transparent' : c.tide} />
        {busy && <ActivityIndicator pointerEvents="none" size="small" color={c.tide} style={StyleSheet.absoluteFill} />}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { gap: space[3], paddingHorizontal: space[5], paddingTop: space[1] },
  row: { flexDirection: 'row', gap: space[2], alignItems: 'flex-start' },
  sending: { opacity: 0.55 },
  off: { paddingVertical: space[3] },
  composer: { flexDirection: 'row', gap: space[2], alignItems: 'center' },
  input: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space[4], fontFamily: fonts.body, fontSize: 16 },
});
