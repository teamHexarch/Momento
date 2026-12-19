import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, type AlbumDetail, type GameRound, type GameType, type GamesAnswer, type Photo } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { GAME_INK, GAME_TYPES, gameColor, LIMIT_MINUTES, TIMED, TYPE_ORDER, clockOf, timeLeft } from '@/games/common';
import { Board, Results, RoundBody } from '@/games/Rounds';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Card, Empty, Field, Loading, Screen, SwitchRow, TopBar } from '@/ui/Layout';
import { LiftModal } from '@/ui/LiftModal';
import { PopupPanel } from '@/ui/PopupPanel';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { imageUri } from '@/ui/imageUri';

type View_ = { kind: 'list' } | { kind: 'round'; id: string } | { kind: 'new' };

/** An event's games (GET /api/albums/:id/games, asked again every pollEveryMs while this screen is open) */
export default function Games() {
  const { albumId, round } = useLocalSearchParams<{ albumId: string; round?: string }>();
  const { t } = useI18n();
  const { fail } = useFeedback();
  const [data, setData] = useState<GamesAnswer | null>(null);
  const [album, setAlbum] = useState<AlbumDetail | null>(null);
  const [mine, setMine] = useState<Photo[]>([]);
  const [view, setView] = useState<View_>(round ? { kind: 'round', id: round } : { kind: 'list' });
  const [now, setNow] = useState(Date.now());
  const [picking, setPicking] = useState<{ title: string; done: (id: string | null) => void } | null>(null);

  const load = useCallback(async () => {
    try { setData(await api.games.list(albumId)); } catch (e) { fail(e); }
  }, [albumId, fail]);

  // The album, for its end time and your own photos (bingo tiles and battle entries)
  const loadAlbum = useCallback(async () => {
    try {
      const page = await api.albums.page(albumId, { limit: 200 });
      setAlbum(page.album);
      setMine(page.photos.filter((p) => p.mine));
    } catch { /* the games still work without it */ }
  }, [albumId]);
  useEffect(() => { loadAlbum(); }, [loadAlbum]);

  // Ask again every few seconds while the screen is in front; the clocks tick every second
  const every = data?.pollEveryMs ?? 3000;
  useFocusEffect(useCallback(() => {
    load();
    const poll = setInterval(load, every);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(poll); clearInterval(tick); };
  }, [load, every]));

  const pickMine = useCallback((title: string) => new Promise<string | null>((done) => {
    loadAlbum();
    setPicking({ title, done });
  }), [loadAlbum]);

  const back = () => (view.kind === 'list' ? router.back() : setView({ kind: 'list' }));
  const current = view.kind === 'round' ? data?.rounds.find((r) => r.id === view.id) ?? null : null;
  const title = view.kind === 'new' ? t('New game') : current ? current.title : t('Games');

  let body;
  if (!data) body = <Loading />;
  else if (!data.enabled) {
    body = (
      <Screen>
        <Empty icon="game" title={data.off ? t('Games are off for this event') : t('Games are only for events')}
          detail={data.off && data.host ? t('Turn them back on in the album’s settings.') : undefined} />
      </Screen>
    );
  } else if (view.kind === 'new') body = <NewGame albumId={albumId} album={album} onMade={(id) => { load(); setView({ kind: 'round', id }); }} />;
  else if (view.kind === 'round') {
    body = current
      ? <RoundScreen albumId={albumId} round={current} host={data.host} now={now} reload={load} pickMine={pickMine} onGone={() => { load(); setView({ kind: 'list' }); }} />
      : <Loading />;
  } else body = <GameList data={data} now={now} onOpen={(id) => setView({ kind: 'round', id })} onNew={() => setView({ kind: 'new' })} refresh={load} />;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title={title} onBack={back} />
      {body}
      <MinePicker photos={mine} request={picking} onClose={(id) => { picking?.done(id); setPicking(null); }} />
    </KeyboardAvoidingView>
  );
}

function GameList({ data, now, onOpen, onNew, refresh }: { data: GamesAnswer; now: number; onOpen: (id: string) => void; onNew: () => void; refresh: () => void }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const [board, setBoard] = useState<'points' | 'wins'>('points');
  const order = { live: 0, draft: 1, ended: 2 } as const;
  const rounds = [...data.rounds].sort((a, b) => order[a.status] - order[b.status]);
  const status = { draft: t('Not started'), live: t('Live'), ended: t('Finished') };
  return (
    <Screen onRefresh={refresh}>
      {data.host && <Button icon="plus" title={t('New game')} onPress={onNew} />}
      {rounds.length === 0 ? (
        <Empty icon="game" title={t('No games yet')} detail={data.host ? t('Start a poll, a quiz or a photo game for your guests.') : t('When the host starts a game, it shows here.')} />
      ) : rounds.map((r) => {
        const type = GAME_TYPES[r.type];
        const clock = clockOf(r, now);
        return (
          <Card key={r.id} onPress={() => onOpen(r.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <View style={[styles.badge, { backgroundColor: gameColor(r.type, c) }]}><Text style={{ fontSize: 22 }}>{type.icon}</Text></View>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong" numberOfLines={1}>{r.title}</Text>
              <Text variant="small" tone="ink2">
                {t(type.name)} · {status[r.status]}{clock !== null && clock > 0 ? ` · ${timeLeft(clock)}` : ''}{r.status === 'ended' && r.iWon ? ' · ' + t('You won!') : ''}
              </Text>
            </View>
            {r.status === 'live' && <View style={[styles.dot, { backgroundColor: c.danger }]} />}
          </Card>
        );
      })}
      {(data.leaderboard.length > 0 || data.winsBoard.length > 0) && (
        <Card style={{ gap: space[3] }}>
          <Segmented
            label={t('Games')} value={board} onChange={setBoard}
            options={[{ value: 'points', label: t('Points') }, { value: 'wins', label: t('Games won') }]}
          />
          <Text variant="small" tone="ink2">{board === 'points' ? t('You have %1 points', data.myPoints) : t('You’ve won %1 games', data.myWins)}</Text>
          {board === 'points'
            ? <Board rows={data.leaderboard.map((r) => ({ key: r.rank + r.name, rank: r.rank, name: r.name, mine: r.mine, value: t('%1 points', r.points) }))} />
            : <Board rows={data.winsBoard.map((r) => ({ key: r.rank + r.name, rank: r.rank, name: r.name, mine: r.mine, value: r.wins === 1 ? t('1 win') : t('%1 wins', r.wins) }))} />}
        </Card>
      )}
    </Screen>
  );
}

function RoundScreen({ albumId, round: r, host, now, reload, pickMine, onGone }: {
  albumId: string; round: GameRound; host: boolean; now: number; reload: () => void; pickMine: (title: string) => Promise<string | null>; onGone: () => void;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  const { fail, confirm } = useFeedback();
  const [busy, setBusy] = useState<string | null>(null);
  const type = GAME_TYPES[r.type];
  const clock = clockOf(r, now);
  const run = async (action: 'start' | 'next' | 'end') => {
    if (action === 'end' && !(await confirm({ title: t('End this game now?'), body: t('Points are counted and the winners are shown to everyone.'), ok: t('End game') }))) return;
    setBusy(action);
    try { await api.games.act(albumId, r.id, action); reload(); } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const remove = async () => {
    if (!(await confirm({ title: t('Delete this game?'), body: t('Its points come off the leaderboard.'), ok: t('Delete'), danger: true }))) return;
    try { await api.games.remove(albumId, r.id); onGone(); } catch (e) { fail(e); }
  };
  const quiz = r.type === 'trivia' || r.type === 'crop';
  const lastQuestion = quiz && r.question && r.question.index >= r.questionCount - 1;
  return (
    <Screen onRefresh={reload}>
      <View style={[styles.hero, { backgroundColor: gameColor(r.type, c) }]}>
        <Text style={{ fontSize: 28 }}>{type.icon}</Text>
        <View style={{ flex: 1 }}>
          <Text variant="label" style={{ color: GAME_INK }}>{t(type.name)}</Text>
          <Text variant="small" style={{ color: GAME_INK }}>
            {r.status === 'draft' ? t('Not started') : r.status === 'ended' ? t('Finished') : clock !== null && !quiz ? t('$1 left', timeLeft(clock)) : t('Live')}
          </Text>
        </View>
      </View>
      <Results round={r} />
      <RoundBody albumId={albumId} round={r} host={host} now={now} reload={reload} pickMine={pickMine} />
      {host && (
        <View style={{ gap: space[2], marginTop: space[2] }}>
          {r.status === 'draft' && <Button title={t('Start game')} busy={busy === 'start'} onPress={() => run('start')} />}
          {r.status === 'live' && quiz && <Button title={lastQuestion ? t('Finish') : t('Next')} busy={busy === 'next'} onPress={() => run('next')} />}
          {r.status === 'live' && <Button kind="glass" title={t('End game')} busy={busy === 'end'} onPress={() => run('end')} />}
          <Button kind="plain" title={t('Delete game')} onPress={remove} />
        </View>
      )}
    </Screen>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={onPress}
      style={[styles.chip, { backgroundColor: on ? c.ink : 'transparent', borderColor: on ? c.ink : c.rule }]}>
      <Text variant="small" style={{ color: on ? c.paper : c.ink2 }}>{label}</Text>
    </Pressable>
  );
}

type Question = { text: string; options: string[]; answer: number; seconds: string };
const blankQuestion = (): Question => ({ text: '', options: ['', ''], answer: 0, seconds: '20' });

/** The host's form for a new game (POST /api/albums/:id/games) */
function NewGame({ albumId, album, onMade }: { albumId: string; album: AlbumDetail | null; onMade: (id: string) => void }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { config } = useAccount();
  const { fail } = useFeedback();
  const allowed = config?.features?.gameTypes;
  const types = TYPE_ORDER.filter((x) => !allowed || allowed.includes(x));
  const [type, setType] = useState<GameType>(types[0] ?? 'poll');
  const [title, setTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [questions, setQuestions] = useState<Question[]>([blankQuestion()]);
  const [size, setSize] = useState<3 | 4>(3);
  const [maxEntries, setMaxEntries] = useState(1);
  const [photos, setPhotos] = useState(5);
  const [seconds, setSeconds] = useState(30);
  const [limit, setLimit] = useState<number | 'event' | null>(null);
  const [start, setStart] = useState(true);
  const [busy, setBusy] = useState(false);

  const make = async () => {
    const body: Record<string, unknown> = { type, title: title.trim() || t(GAME_TYPES[type].name), start };
    if (type === 'poll') Object.assign(body, { question: question.trim(), options: options.map((o) => o.trim()).filter(Boolean) });
    if (type === 'trivia') body.questions = questions.map((q) => ({ text: q.text.trim(), options: q.options.map((o) => o.trim()), answer: q.answer, seconds: Number(q.seconds) || 20 }));
    if (type === 'bingo') body.size = size;
    if (type === 'battle' || type === 'contest') body.maxEntries = maxEntries;
    if (type === 'crop') Object.assign(body, { auto: photos, seconds });
    if (TIMED.has(type)) { if (limit === 'event') body.untilEventEnds = true; else if (limit) body.minutes = limit; }
    setBusy(true);
    try { const r = await api.games.create(albumId, body); onMade(r.game.id); } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const setQ = (i: number, patch: Partial<Question>) => setQuestions((qs) => qs.map((q, n) => (n === i ? { ...q, ...patch } : q)));
  const maxFor = type === 'battle' ? 5 : 3;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {types.map((x) => (
          <Pressable key={x} accessibilityRole="radio" accessibilityState={{ selected: type === x }} onPress={() => { setType(x); setMaxEntries(1); }}
            style={[styles.typeChip, { backgroundColor: type === x ? gameColor(x, c) : 'transparent', borderColor: type === x ? gameColor(x, c) : c.rule }]}>
            <Text>{GAME_TYPES[x].icon}</Text>
            <Text variant="small" style={{ color: type === x ? GAME_INK : c.ink2 }}>{t(GAME_TYPES[x].name)}</Text>
          </Pressable>
        ))}
      </View>
      <Text tone="ink2">{t(GAME_TYPES[type].blurb)}</Text>
      <Field label={t('Name')} value={title} onChangeText={setTitle} placeholder={t(GAME_TYPES[type].name)} maxLength={80} />

      {type === 'poll' && (
        <>
          <Field label={t('Question')} value={question} onChangeText={setQuestion} maxLength={300} />
          {options.map((o, i) => (
            <Field key={i} label={t('Option %1', i + 1)} value={o} maxLength={80} onChangeText={(v) => setOptions((os) => os.map((x, n) => (n === i ? v : x)))} />
          ))}
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            {options.length < 6 && <Button small kind="glass" title={t('Add an option')} onPress={() => setOptions((os) => [...os, ''])} />}
            {options.length > 2 && <Button small kind="plain" title={t('Remove the last')} onPress={() => setOptions((os) => os.slice(0, -1))} />}
          </View>
        </>
      )}

      {type === 'trivia' && (
        <>
          {questions.map((q, i) => (
            <Card key={i} style={{ gap: space[3] }}>
              <Text variant="label" tone="ink2">{t('Question %1', i + 1)}</Text>
              <Field label={t('Question')} value={q.text} onChangeText={(v) => setQ(i, { text: v })} maxLength={300} />
              {q.options.map((o, n) => (
                <View key={n} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space[2] }}>
                  <Field style={{ flex: 1 }} label={t('Answer %1', n + 1)} value={o} maxLength={80}
                    onChangeText={(v) => setQ(i, { options: q.options.map((x, m) => (m === n ? v : x)) })} />
                  <Chip label={q.answer === n ? t('Right ✓') : t('Right?')} on={q.answer === n} onPress={() => setQ(i, { answer: n })} />
                </View>
              ))}
              <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
                {q.options.length < 4 && <Button small kind="glass" title={t('Add an answer')} onPress={() => setQ(i, { options: [...q.options, ''] })} />}
                {q.options.length > 2 && <Button small kind="plain" title={t('Remove the last')} onPress={() => setQ(i, { options: q.options.slice(0, -1), answer: Math.min(q.answer, q.options.length - 2) })} />}
              </View>
              <Field label={t('Seconds to answer (5 to 120)')} value={q.seconds} onChangeText={(v) => setQ(i, { seconds: v.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={3} />
            </Card>
          ))}
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            {questions.length < 20 && <Button small kind="glass" title={t('Add a question')} onPress={() => setQuestions((qs) => [...qs, blankQuestion()])} />}
            {questions.length > 1 && <Button small kind="plain" title={t('Remove the last')} onPress={() => setQuestions((qs) => qs.slice(0, -1))} />}
          </View>
        </>
      )}

      {type === 'bingo' && (
        <View style={{ gap: space[2] }}>
          <Text variant="label" tone="ink2">{t('Card size')}</Text>
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            <Chip label="3 × 3" on={size === 3} onPress={() => setSize(3)} />
            <Chip label="4 × 4" on={size === 4} onPress={() => setSize(4)} />
          </View>
          <Text variant="caption" tone="ink3">{t('The card uses Momento’s prompts, like “Candid laugh” and “The cake”.')}</Text>
        </View>
      )}

      {(type === 'battle' || type === 'contest') && (
        <View style={{ gap: space[2] }}>
          <Text variant="label" tone="ink2">{t('Photos each person can enter')}</Text>
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            {Array.from({ length: maxFor }, (_, i) => i + 1).map((n) => <Chip key={n} label={String(n)} on={maxEntries === n} onPress={() => setMaxEntries(n)} />)}
          </View>
        </View>
      )}

      {type === 'crop' && (
        <View style={{ gap: space[2] }}>
          <Text variant="label" tone="ink2">{t('Photos from this event')}</Text>
          <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
            {[3, 5, 8, 10].map((n) => <Chip key={n} label={String(n)} on={photos === n} onPress={() => setPhotos(n)} />)}
          </View>
          <Text variant="label" tone="ink2">{t('Seconds for each photo')}</Text>
          <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
            {[15, 30, 60, 120].map((n) => <Chip key={n} label={String(n)} on={seconds === n} onPress={() => setSeconds(n)} />)}
          </View>
          <Text variant="caption" tone="ink3">{t('Momento picks the photos and asks “Whose photo is this?”.')}</Text>
        </View>
      )}

      {TIMED.has(type) && (
        <View style={{ gap: space[2] }}>
          <Text variant="label" tone="ink2">{t('Time limit')}</Text>
          <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
            <Chip label={t('None')} on={limit === null} onPress={() => setLimit(null)} />
            {LIMIT_MINUTES.map((m) => <Chip key={m} label={m < 60 ? t('%1 min', m) : t('%1 h', m / 60)} on={limit === m} onPress={() => setLimit(m)} />)}
            {album?.endsAt ? <Chip label={t('Until the event ends')} on={limit === 'event'} onPress={() => setLimit('event')} /> : null}
          </View>
        </View>
      )}

      <SwitchRow title={t('Start it now')} value={start} onChange={setStart} />
      <Button big title={t('Make the game')} busy={busy} onPress={make} />
    </Screen>
  );
}

/** Choose one of your own photos in this event */
function MinePicker({ photos, request, onClose }: { photos: Photo[]; request: { title: string } | null; onClose: (id: string | null) => void }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const picked = useRef<string | null>(null);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tile = (width - space[5] * 2 - space[1] * 4) / 3;
  if (!request) return null;
  return (
    <LiftModal onClose={() => { const id = picked.current; picked.current = null; onClose(id); }}>
      {(close) => (
      <PopupPanel style={{ flex: 1, marginTop: insets.top, marginBottom: insets.bottom, overflow: 'hidden' }}>
        <TopBar title={request.title} onBack={close} />
        <Text variant="small" tone="ink2" style={{ paddingHorizontal: space[4], paddingVertical: space[2] }}>{t('Choose one of your photos from this event.')}</Text>
        <FlatList
          data={photos} numColumns={3} keyExtractor={(p) => p.id}
          contentContainerStyle={{ gap: space[1], padding: space[1] }} columnWrapperStyle={{ gap: space[1] }}
          ListEmptyComponent={<Empty icon="image" title={t('No photos from you yet')} detail={t('Add photos to the album first.')} />}
          renderItem={({ item: p }) => (
            <Pressable onPress={() => { picked.current = p.id; close(); }} accessibilityRole="imagebutton">
              <Image source={{ uri: imageUri(p.miniUrl || p.thumbnailUrl) }} style={{ width: tile, height: tile, borderRadius: 4, backgroundColor: c.paper2 }} />
            </Pressable>
          )}
        />
      </PopupPanel>
      )}
    </LiftModal>
  );
}

const styles = StyleSheet.create({
  badge: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[4], borderRadius: radius.row },
  chip: { paddingHorizontal: space[3], height: 34, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  typeChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space[3], height: 38, borderRadius: radius.pill, borderWidth: 1 },
});
