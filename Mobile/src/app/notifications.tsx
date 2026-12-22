import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { api, ApiError, USER_AGENT, type AppNotification } from '@/api';
import { useI18n } from '@/i18n';
import { afterClear, groupNotifications, iconOf, stillWaiting, wordsOf, type Group, type Level } from '@/notify/groups';
import { targetOf } from '@/notify/target';
import { useUnread } from '@/notify/UnreadProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space, type Palette } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { timeAgo } from '@/ui/format';
import { tick } from '@/ui/haptics';
import { Icon, type IconName } from '@/ui/Icon';
import { imageUri } from '@/ui/imageUri';
import { Card, Divider, Empty, Loading, Screen, TopBar } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { cookieHeader } from '../../modules/momento-cookies';
import { go, type From } from '@/ui/bubble';

/** Activity can run long: this many show before "Show all" */
const ACTIVITY_SHOWN = 5;

/**
 * A "Clear all" waiting for its Undo: the inbox empties at once, and the server is told only when the toast goes
 * without Undo pressed (Audit #2, Issue 14). Outside the screen, so the inbox opened again meanwhile stays empty too.
 */
let clearing: { before?: string } | null = null;
const unlessCleared = <T extends { at: string }>(list: T[]) => (clearing ? afterClear(list, clearing.before) : list);

/** Only the join requests someone is still waiting on: the albums you host say who that is */
async function current(list: AppNotification[]) {
  if (!list.some((n) => n.type === 'request')) return list;
  return stillWaiting(list, await api.albums.list().then((r) => r.albums).catch(() => null));
}

/** Each part's colour, title and icon: the accent for what needs you, tide for news about you, quiet for the rest */
function lookOf(level: Level, c: Palette, t: (en: string) => string): { color: string; title: string; icon: IconName; hint?: string } {
  if (level === 'needs') return { color: c.link, title: t('Needs you'), icon: 'zap', hint: t('Only you can answer these') };
  if (level === 'you') return { color: c.tide, title: t('For you'), icon: 'star' };
  return { color: c.ink3, title: t('Activity'), icon: 'bell' };
}

/**
 * The inbox (the site's bell) in three glass cards, most important first: Needs you (join requests, group invites,
 * albums about to close), For you (wins, approvals) and Activity (new photos, joins, likes), which shows its newest few
 * until "Show all". New ones carry a dot; each avatar has a badge for its kind. Join requests are answered right here,
 * and leave once they are, wherever that was. Newest 30 at a time, as the site does.
 */
export default function NotificationsScreen() {
  const { c } = useTheme();
  const { t } = useI18n();
  const { toast, fail, confirm } = useFeedback();
  const { setUnread } = useUnread();
  const [list, setList] = useState<AppNotification[] | null>(null);
  const [more, setMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [allActivity, setAllActivity] = useState(false);
  const answering = useRef(new Set<string>());

  const load = useCallback(async () => {
    try {
      const r = await api.notifications.list();
      const now = await current(r.notifications);
      setList(unlessCleared(now)); setMore(r.more);
      // Seen now; this list keeps its dots until it's opened again, so they still show what's new
      if (r.unread) { const after = await api.notifications.read({ all: true }); setUnread(after.unread); }
    } catch (e) { fail(e); setList((cur) => cur ?? []); }
  }, [fail, setUnread]);
  useEffect(() => { load(); }, [load]);

  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const older = async () => {
    const last = list?.at(-1);
    if (!last) return;
    try { const r = await api.notifications.list(last.at); const now = await current(r.notifications); setList((cur) => [...(cur ?? []), ...unlessCleared(now)]); setMore(r.more); setAllActivity(true); }
    catch (e) { fail(e); }
  };

  const answer = async (n: AppNotification, approve: boolean) => {
    if (!n.albumId || !n.actor?.id || answering.current.has(n.id)) return;
    answering.current.add(n.id);
    // answered, it has nothing left to ask, so it goes
    const settled = (said: string) => { setList((cur) => cur && cur.filter((x) => x.id !== n.id)); toast(said, n.actor?.name); };
    try { await api.events.answerRequest(n.albumId, n.actor.id, approve); settled(approve ? t('Let in') : t('Declined')); }
    catch (e) {
      // 404: someone answered it meanwhile (another phone, the website)
      if (e instanceof ApiError && e.status === 404) settled(t('Already answered'));
      else fail(e);
    } finally { answering.current.delete(n.id); }
  };

  const open = (n: AppNotification, from?: From) => {
    const to = targetOf(n);
    if (!to) return;
    if (to.pathname === '/events') router.navigate(to);
    else go(to, from);
  };

  // Up to the newest one showing, so one that arrives meanwhile stays. Undo puts the list back as it was
  const clearAll = async () => {
    if (!list?.length || !(await confirm({ title: t('Clear all notifications?'), ok: t('Clear all') }))) return;
    const kept = { list, more };
    const mine = { before: list[0]?.at };
    clearing = mine;
    setList([]); setMore(false);
    const restore = () => { setList(kept.list); setMore(kept.more); };
    toast(t('Notifications cleared'), undefined, {
      action: { label: t('Undo'), onPress: () => { if (clearing !== mine) return; clearing = null; restore(); } },
      onDismiss: () => {
        if (clearing !== mine) return;
        api.notifications.clear(mine.before)
          .catch((e) => { fail(e); restore(); })
          .finally(() => { if (clearing === mine) clearing = null; });
      },
    });
  };

  const groups = list ? groupNotifications(list) : [];
  const needs = groups.find((g) => g.level === 'needs');
  const fresh = groups.reduce((sum, g) => sum + g.unread, 0);

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={t('Notifications')} onBack={() => router.back()}
        right={list?.length ? <Button kind="glass" title={t('Clear all')} onPress={clearAll} /> : null} />
      {list === null ? <Loading /> : !list.length ? (
        <Screen onRefresh={refresh} refreshing={refreshing}>
          <Empty icon="bell" title={t('No notifications')} detail={t('New photos, join requests and replies show up here.')} />
        </Screen>
      ) : (
        <Screen onRefresh={refresh} refreshing={refreshing}>
          {/* At a glance: how many need an answer, how many are new */}
          <View style={styles.summary}>
            {needs ? <Chip color={c.link} c={c} text={needs.items.length === 1 ? t('1 needs you') : t('%1 need you', needs.items.length)} /> : null}
            {fresh ? <Chip color={c.tide} c={c} text={fresh === 1 ? t('1 new') : t('%1 new', fresh)} /> : null}
            {!needs && !fresh ? <Text variant="small" tone="ink2">{t('You’re all caught up')}</Text> : null}
          </View>

          {groups.map((g) => (
            <Part key={g.level} group={g} c={c} t={t} onAnswer={answer} onOpen={open}
              limit={g.level === 'activity' && !allActivity ? ACTIVITY_SHOWN : undefined}
              onShowAll={() => { tick(); setAllActivity(true); }} />
          ))}

          {more ? <Button kind="glass" title={t('Show older')} onPress={older} /> : null}
        </Screen>
      )}
    </View>
  );
}

/** A small rounded count, in its part's colour */
function Chip({ text, color, c }: { text: string; color: string; c: Palette }) {
  return (
    <View style={[styles.chip, { backgroundColor: `${color}1F`, borderColor: `${color}55` }]}>
      <View style={[styles.chipDot, { backgroundColor: color }]} />
      <Text variant="caption" style={{ color: c.ink, fontFamily: fonts.bodySemibold }}>{text}</Text>
    </View>
  );
}

function Part({ group, c, t, onAnswer, onOpen, limit, onShowAll }: {
  group: Group<AppNotification>; c: Palette; t: ReturnType<typeof useI18n>['t'];
  onAnswer: (n: AppNotification, approve: boolean) => void;
  onOpen: (n: AppNotification, from?: From) => void; limit?: number; onShowAll: () => void;
}) {
  const look = lookOf(group.level, c, t);
  const shown = limit ? group.items.slice(0, limit) : group.items;
  const hidden = group.items.length - shown.length;
  return (
    <View style={{ gap: space[2] }}>
      <View style={styles.head} accessibilityRole="header">
        <View style={[styles.headIcon, { backgroundColor: `${look.color}26` }]}>
          <Icon name={look.icon} size={16} color={look.color} strokeWidth={2.2} />
        </View>
        <Text variant="heading" style={{ flexShrink: 1 }}>{look.title}</Text>
        <Text variant="small" tone="ink3">{group.items.length}</Text>
        <View style={{ flex: 1 }} />
        {group.unread ? <Text variant="caption" style={{ color: look.color, fontFamily: fonts.bodySemibold }}>{group.unread === 1 ? t('1 new') : t('%1 new', group.unread)}</Text> : null}
      </View>
      {look.hint ? <Text variant="small" tone="ink2" style={styles.hint}>{look.hint}</Text> : null}
      {/* Needs you gets a coloured rim, so it stands out from the cards under it */}
      <Card style={[styles.card, group.level === 'needs' && { borderWidth: 1.5, borderColor: `${look.color}66` }]}>
        {shown.map((n, i) => (
          <View key={n.id}>
            {i > 0 && <Divider after={42 + space[3]} />}
            <Item n={n} c={c} t={t} accent={look.color} onAnswer={onAnswer} onOpen={onOpen} />
          </View>
        ))}
        {hidden > 0 ? (
          <>
            <Divider />
            <Button kind="plain" title={t('Show all %1', group.items.length)} onPress={onShowAll} />
          </>
        ) : null}
      </Card>
    </View>
  );
}

function Item({ n, c, t, accent, onAnswer, onOpen }: {
  n: AppNotification; c: Palette; t: ReturnType<typeof useI18n>['t']; accent: string;
  onAnswer: (n: AppNotification, approve: boolean) => void; onOpen: (n: AppNotification, from?: From) => void;
}) {
  const words = wordsOf(n, t);
  const thumb = imageUri(n.thumbUrl);
  const asking = n.type === 'request' && !!n.actor?.id;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${n.read ? '' : `${t('New')}: `}${words.text}`} onPress={(e) => onOpen(n, e)}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.paper2 }]}>
      <View>
        <Avatar name={n.by || n.actor?.name} uri={n.avatarUrl || n.actor?.avatarUrl} size={42} />
        <View style={[styles.badge, { backgroundColor: accent, borderColor: c.print }]}>
          <Icon name={iconOf(n.type)} size={11} color={c.print} strokeWidth={2.6} />
        </View>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant={n.read ? 'body' : 'bodyStrong'}>{words.text}</Text>
        {!!words.body && <Text variant="small" tone="ink2">{words.body}</Text>}
        <View style={styles.when}>
          {!n.read && <View style={[styles.newDot, { backgroundColor: accent }]} />}
          <Text variant="caption" tone="ink3">{timeAgo(n.at)}</Text>
        </View>
        {asking && (
          <View style={styles.answer}>
            <Button small title={t('Let in')} onPress={() => onAnswer(n, true)} />
            <Button small kind="glass" title={t('Decline')} onPress={() => onAnswer(n, false)} />
          </View>
        )}
      </View>
      {thumb ? <Thumb uri={thumb} c={c} /> : null}
    </Pressable>
  );
}

/**
 * The photo a notification is about. Its address is the server's own (/api/photos/…), which needs the login, and the
 * image loader doesn't share the app's cookies, so the login goes along by hand. If it still can't load, nothing
 * shows rather than an empty box.
 */
function Thumb({ uri, c }: { uri: string; c: Palette }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <Image source={{ uri, headers: { Cookie: cookieHeader(uri), 'User-Agent': USER_AGENT } }} onError={() => setFailed(true)}
      style={[styles.thumb, { backgroundColor: c.paper2 }]} accessibilityIgnoresInvertColors />
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: 1 },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  headIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  hint: { marginTop: -space[1] },
  card: { paddingHorizontal: 0, paddingVertical: space[1], overflow: 'hidden' },
  row: { flexDirection: 'row', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3], alignItems: 'flex-start' },
  badge: { position: 'absolute', end: -3, bottom: -3, width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  when: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  newDot: { width: 8, height: 8, borderRadius: 4 },
  answer: { flexDirection: 'row', gap: space[2], marginTop: space[2] },
  thumb: { width: 52, height: 52, borderRadius: 10 },
});
