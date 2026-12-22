import { useCallback, useState, type ReactNode } from 'react';
import { Image, Pressable, Share, StyleSheet, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { asking } from '@/albums/waiting';
import { api, API_BASE, type AlbumList, type AlbumSummary } from '@/api';
import { useI18n } from '@/i18n';
import { displayCode } from '@/join/code';
import { useTheme } from '@/theme/ThemeProvider';
import { margin, radius, space } from '@/theme/tokens';
import { AlbumCard } from '@/ui/AlbumCard';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { formatDateTime, timeAgo } from '@/ui/format';
import { Icon } from '@/ui/Icon';
import { Card, Empty, Loading, Pill } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { imageUri } from '@/ui/imageUri';
import { Hairline, RiseIn } from './scroll';
import { go, type From } from '@/ui/bubble';

const DAY = 864e5;
const TODO_MAX = 5;
const FEED_SHOWN = 3;
const ALBUMS_SHOWN = 3;

const openAlbum = (id: string, from?: From, invite?: boolean) =>
  go({ pathname: '/album/[id]', params: invite ? { id, invite: '1' } : { id } }, from);
const create = (from?: From) => go('/create', from);
const join = () => router.navigate('/scan');

/**
 * GET /api/albums for the signed-in Home, again each time Home comes back into view. `who` is the signed-in
 * person's id (null when there's nobody): what was loaded for someone else is never shown.
 */
export function useHome(who: string | null) {
  const { fail } = useFeedback();
  const [got, setGot] = useState<{ who: string; data: AlbumList | null; failed: boolean } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    if (!who) return;
    try {
      const data = await api.albums.list();
      setGot({ who, data, failed: false });
    } catch (e) {
      setGot((g) => ({ who, data: g?.who === who ? g.data : null, failed: true }));
      fail(e);
    }
  }, [who, fail]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const refresh = useCallback(async () => { setRefreshing(true); await load(); setRefreshing(false); }, [load]);
  const mine = got && got.who === who ? got : null;
  return { data: mine?.data ?? null, failed: !!mine?.failed, refreshing, refresh };
}

/**
 * Home when you're signed in: what's happening now, what's waiting on you (the website's to-do list on /albums),
 * who just added photos, and your latest albums. Every part hides when it has nothing to show.
 */
export function MyHome({ name, data, failed, retry }: { name: string; data: AlbumList | null; failed: boolean; retry: () => void }) {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const side = { paddingHorizontal: margin(width) };

  const top = (
    <View style={styles.greeting}>
      <Text variant="display" accessibilityRole="header">{greeting(t, name)}</Text>
    </View>
  );
  if (!data) {
    return (
      <View style={[side, styles.page]}>
        {top}
        {failed ? (
          <Empty icon="refresh" title={t('Could not load your albums.')} detail={t('Reload to try again.')}>
            <Button title={t('Try again')} kind="glass" onPress={retry} />
          </Empty>
        ) : <Loading />}
      </View>
    );
  }

  const albums = data.albums;
  const invites = data.invites ?? [];
  if (!albums.length && !invites.length) {
    return (
      <View style={[side, styles.page]}>
        {top}
        <Empty icon="albums" title={t('No albums yet')} detail={t('Create an album for your event, or join one with its code. Reminders and albums about to close show up here.')}>
          <View style={styles.stack}>
            <Button big icon="plus" title={t('Create an album')} onPress={create} />
            <Button big kind="glass" icon="scan" title={t('Join with a code')} onPress={join} />
          </View>
        </Empty>
      </View>
    );
  }

  const now = happeningNow(albums);
  const shown = new Set(now.map((a) => a.id));
  const latest = albums.filter((a) => !shown.has(a.id)).slice(0, ALBUMS_SHOWN);

  return (
    <View style={[side, styles.page]}>
      {top}
      <View style={styles.actions}>
        <Button icon="plus" title={t('Create an album')} onPress={create} style={styles.action} />
        <Button kind="glass" icon="scan" title={t('Join with a code')} onPress={join} style={styles.action} />
      </View>

      {now.length > 0 && (
        <Part title={t('Happening now')}>
          {now.map((a) => <NowCard key={a.id} album={a} />)}
        </Part>
      )}

      <Todos data={data} />
      <JustAdded data={data} />

      {latest.length > 0 && (
        <Part title={t('My albums')} more={{ label: t('See all'), onPress: () => router.navigate('/albums') }}>
          {latest.map((a) => <AlbumCard key={a.id} album={a} onPress={(e) => openAlbum(a.id, e)} />)}
        </Part>
      )}
    </View>
  );
}

function greeting(t: (en: string, ...v: (string | number)[]) => string, name: string) {
  const first = name.trim().split(/\s+/)[0] ?? '';
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return t('Good morning, $1', first);
  if (hour >= 12 && hour < 18) return t('Good afternoon, $1', first);
  return t('Good evening, $1', first);
}

/**
 * Events taking photos right now, and ones opening within a day. Plain albums are left out: they take photos any
 * time, so the server always calls them live.
 */
function happeningNow(albums: AlbumSummary[]) {
  const soon = Date.now() + DAY;
  const opens = (a: AlbumSummary) => (a.opensAt ? new Date(a.opensAt).getTime() : Infinity);
  return albums
    .filter((a) => !a.anytimeUploads && a.open !== false && (a.live || (a.status === 'upcoming' && opens(a) <= soon)))
    .sort((x, y) => Number(!!y.live) - Number(!!x.live) || opens(x) - opens(y));
}

/** A section: a small heading, maybe a "See all" link, then its cards */
export function Part({ title, more, children }: { title: string; more?: { label: string; onPress: () => void }; children: ReactNode }) {
  return (
    <RiseIn style={styles.part}>
      <View style={styles.partHead}>
        <Text variant="label" tone="ink3" accessibilityRole="header">{title}</Text>
        {more && <Button small kind="plain" title={more.label} onPress={more.onPress} />}
      </View>
      {children}
    </RiseIn>
  );
}

/** An event that's on now (or opens today): how it's going, and the two things you'd do there */
function NowCard({ album: a }: { album: AlbumSummary }) {
  const { t } = useI18n();
  const host = a.role === 'host';
  const note = !a.live ? t('Opens $1', formatDateTime(a.opensAt))
    : a.mine ? `${t('%1 photos', a.photos)} · ${t('%1 guests', a.guests)}`
    : !a.photos ? t('Nobody has added photos yet. Be the first.')
    : a.photos === 1 ? t('%1 photo so far, none from you yet. Add yours while it’s happening.', a.photos)
    : t('%1 photos so far, none from you yet. Add yours while it’s happening.', a.photos);
  return (
    <Card onPress={(e) => openAlbum(a.id, e)} style={styles.now}>
      <View style={styles.pills}>
        {a.live ? <Pill text={t('Live now')} tone="tide" /> : <Pill text={t('Upcoming')} />}
        {host && <Pill text={t('Host')} />}
        {asking(a) > 0 && <Pill text={t('%1 waiting', asking(a))} tone="link" />}
      </View>
      <Text variant="title2" numberOfLines={2}>{a.name}</Text>
      <Text variant="small" tone="ink2">{note}</Text>
      <View style={styles.actions}>
        {a.live && <Button small icon="upload" title={t('Add photos')} onPress={(e) => openAlbum(a.id, e)} style={styles.action} />}
        {host && !!a.code && <Button small kind="glass" icon="qr" title={t('Invite')} onPress={(e) => openAlbum(a.id, e, true)} style={styles.action} />}
      </View>
    </Card>
  );
}

type Todo = { key: string; pic?: string; name: string; title: string; note: string; act: string; run: (e?: GestureResponderEvent) => void | Promise<void> };

/** "Waiting on you": invites to answer, albums about to close, guests to remind (the website's list, Client/src/page-scripts/albums.js) */
function Todos({ data }: { data: AlbumList }) {
  const { t } = useI18n();
  const { toast, fail } = useFeedback();
  const [sent, setSent] = useState<Set<string>>(new Set());
  const todos: Todo[] = [];

  for (const inv of data.invites ?? []) todos.push({
    key: 'invite' + inv.id, name: inv.name, title: inv.name, note: `${t('$1 invited you', inv.by)} · ${displayCode(inv.code)}`,
    act: t('Join'), run: (e) => { go({ pathname: '/join/[code]', params: { code: inv.code, kind: 'album' } }, e); },
  });
  for (const a of data.albums) {
    const days = a.status === 'wrapping' && a.closes ? daysTo(a.closes) : null;
    if (days === null || days > 7) continue;
    todos.push({
      key: 'closing' + a.id, pic: imageUri(a.cover) ?? imageUri(a.pics?.[0]), name: a.name,
      title: days <= 0 ? t('$1 closes today', a.name) : days === 1 ? t('$1 closes tomorrow', a.name) : t('$1 closes in $2 days', a.name, days),
      note: a.photos ? t('Download all %1 photos before it’s archived.', a.photos) : t('Add your photos before it’s archived.'),
      act: a.photos ? t('Download all') : t('Add photos'), run: (e) => { openAlbum(a.id, e); },
    });
  }
  for (const a of data.albums) {
    if (a.role !== 'host' || a.open === false || !a.code) continue;
    const code = a.code;
    if (a.waiting && a.waiting > 0) {
      const n = a.waiting;
      todos.push({
        key: 'remind' + a.id, pic: imageUri(a.cover) ?? imageUri(a.pics?.[0]), name: a.name,
        title: n === 1 ? t('$1 guest hasn’t added photos to $2', n, a.name) : t('$1 guests haven’t added photos to $2', n, a.name),
        note: t('You’re hosting it. A reminder email usually brings a few more in.'),
        act: sent.has(a.id) ? t('Reminder sent') : t('Send a reminder'),
        run: async () => {
          if (sent.has(a.id)) return;
          try {
            await api.albums.remind(a.id);
            setSent((s) => new Set(s).add(a.id));
            toast(t('Reminder sent'), n === 1 ? t('To the $1 guest who haven’t added photos to $2', n, a.name) : t('To the $1 guests who haven’t added photos to $2', n, a.name));
          } catch (e) { fail(e, t('Reminder not sent')); }
        },
      });
    } else if (a.guests <= 1) todos.push({
      key: 'share' + a.id, pic: imageUri(a.cover) ?? imageUri(a.pics?.[0]), name: a.name,
      title: t('Invite people to $1', a.name), note: t('Nobody else has joined yet. Send the link, or share the code $1.', displayCode(code)),
      act: t('Share'), run: () => { Share.share({ message: t('Join $1 on Momento: $2', a.name, `${API_BASE}/s/${code}`) }); },
    });
  }
  if (!todos.length) return null;
  return (
    <Part title={t('Waiting on you')}>
      <Card style={styles.list}>
        {todos.slice(0, TODO_MAX).map((todo, i) => (
          <View key={todo.key}>
            {i > 0 && <Hairline />}
            <TodoRow todo={todo} done={todo.key.startsWith('remind') && sent.has(todo.key.slice(6))} />
          </View>
        ))}
      </Card>
    </Part>
  );
}

function TodoRow({ todo, done }: { todo: Todo; done: boolean }) {
  return (
    <View style={styles.row}>
      <Tile uri={todo.pic} name={todo.name} />
      <View style={styles.rowText}>
        <Text variant="heading" numberOfLines={2}>{todo.title}</Text>
        <Text variant="small" tone="ink2">{todo.note}</Text>
        <Button small kind={done ? 'plain' : 'glass'} disabled={done} title={todo.act} onPress={todo.run} style={styles.rowAct} />
      </View>
    </View>
  );
}

/** An album's cover, or its first letter when it has no photos yet */
function Tile({ uri: raw, name }: { uri?: unknown; name: string }) {
  const uri = imageUri(raw);
  const { c } = useTheme();
  if (!uri) return <Avatar name={name} size={48} />;
  return <Image source={{ uri }} style={[styles.tile, { backgroundColor: c.paper2 }]} accessibilityIgnoresInvertColors />;
}

/** "Just added": who added how many photos to which album, newest first (the website's feed on /albums) */
function JustAdded({ data }: { data: AlbumList }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const names = new Map(data.albums.map((a) => [a.id, a]));
  const feed = (data.feed ?? []).filter((b) => names.has(b.albumId)).slice(0, FEED_SHOWN);
  if (!feed.length) return null;
  return (
    <Part title={t('Just added')}>
      <Card style={styles.list}>
        {feed.map((b, i) => {
          const album = names.get(b.albumId)!;
          const who = b.by === 'You' ? t('You') : b.by || t('Someone');
          const line = (b.n === 1 ? t('{0} added %1 photo to {1}', b.n) : t('{0} added %1 photos to {1}', b.n))
            .replace('{0}', who).replace('{1}', album.name);
          return (
            <View key={`${b.albumId}-${b.at}`}>
              {i > 0 && <Hairline />}
              <Pressable accessibilityRole="button" accessibilityLabel={line} onPress={(e) => openAlbum(b.albumId, e)}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
                <Avatar name={who} size={36} />
                <View style={styles.rowText}>
                  <Text variant="small" numberOfLines={2}>{line}</Text>
                  <View style={styles.when}>
                    {album.live && !album.anytimeUploads && <View style={[styles.liveDot, { backgroundColor: c.tide }]} />}
                    <Text variant="caption" tone="ink3">{timeAgo(b.at)}</Text>
                  </View>
                  <View style={styles.thumbs}>
                    {b.pics.map((p) => imageUri(p)).filter((uri): uri is string => !!uri).slice(0, 4).map((uri) => (
                      <Image key={uri} source={{ uri }} style={[styles.thumb, { backgroundColor: c.paper2 }]} accessibilityIgnoresInvertColors />
                    ))}
                    {b.n > 4 && (
                      <View style={[styles.thumb, styles.more, { backgroundColor: c.paper2 }]}>
                        <Text variant="caption" tone="ink2">{`+${b.n - 4}`}</Text>
                      </View>
                    )}
                  </View>
                </View>
                <Icon name="forward" size={18} color={c.ink3} />
              </Pressable>
            </View>
          );
        })}
      </Card>
    </Part>
  );
}

/** Whole days from today to a YYYY-MM-DD date, counted at midday as the website does */
function daysTo(day: string) {
  return Math.round((new Date(`${day}T12:00`).getTime() - Date.now()) / DAY);
}

const styles = StyleSheet.create({
  page: { gap: space[6] },
  greeting: { gap: space[1] },
  stack: { gap: space[3], alignSelf: 'stretch' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  action: { flexGrow: 1, paddingHorizontal: space[3] },
  part: { gap: space[3] },
  partHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  now: { gap: space[2] },
  list: { paddingHorizontal: 0, paddingVertical: space[1] },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3] },
  rowText: { flex: 1, gap: 4 },
  rowAct: { alignSelf: 'flex-start', marginTop: space[1] },
  tile: { width: 48, height: 48, borderRadius: radius.menu },
  when: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  thumbs: { flexDirection: 'row', gap: 6, marginTop: 6 },
  thumb: { width: 52, height: 52, borderRadius: 8 },
  more: { alignItems: 'center', justifyContent: 'center' },
});
