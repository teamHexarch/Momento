import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  api, type BattleRound, type BingoRound, type ContestRound, type GameLinks, type GameRound, type PollRound, type QuizRound,
} from '@/api';
import { uploadForm } from '@/files/upload';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Text } from '@/ui/Text';
import { GAME_INK, gameColor, MEDALS, timeLeft } from './common';
import { imageUri } from '@/ui/imageUri';

export type RoundProps<R extends GameRound> = {
  albumId: string; round: R; host: boolean; now: number;
  /** Ask the server again (after an action) */
  reload: () => void;
  /** The player's own photos in this event (bingo and battle entries) */
  pickMine: (title: string) => Promise<string | null>;
};

/** One choice button: a poll option or a quiz answer */
function Choice({ text, onPress, chosen, right, wrong, percent, disabled, color }: {
  text: string; onPress?: () => void; chosen?: boolean; right?: boolean; wrong?: boolean; percent?: number; disabled?: boolean; color: string;
}) {
  const { c } = useTheme();
  const border = right ? '#2FCB8E' : wrong ? c.danger : chosen ? color : c.rule;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!chosen, disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={[styles.choice, { borderColor: border, backgroundColor: c.print, borderWidth: chosen || right || wrong ? 2 : 1 }]}>
      {percent !== undefined && <View style={[StyleSheet.absoluteFill, { width: `${percent}%`, backgroundColor: color, opacity: 0.22, borderRadius: radius.row }]} />}
      <Text variant="bodyStrong" style={{ flex: 1 }}>{text}</Text>
      {percent !== undefined && <Text variant="small" tone="ink2">{percent}%</Text>}
      {right && <Text>✓</Text>}
    </Pressable>
  );
}

const useAct = (albumId: string, roundId: string, reload: () => void) => {
  const { fail } = useFeedback();
  const [busy, setBusy] = useState(false);
  const act = useCallback(async (action: string, body: Record<string, unknown> = {}) => {
    setBusy(true);
    try { const r = await api.games.act(albumId, roundId, action, body); reload(); return r; } catch (e) { fail(e); return null; } finally { setBusy(false); }
  }, [albumId, roundId, reload, fail]);
  return { busy, act };
};

export function PollView({ albumId, round: r, reload }: RoundProps<PollRound>) {
  const { c } = useTheme();
  const { t } = useI18n();
  const { busy, act } = useAct(albumId, r.id, reload);
  const color = gameColor('poll', c);
  const show = r.myChoice !== null || r.status === 'ended';
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="heading">{r.question}</Text>
      {r.options.map((o) => (
        <Choice key={o.id} text={o.text} color={color} chosen={r.myChoice === o.id} percent={show ? o.percent : undefined}
          disabled={busy || r.status !== 'live'} onPress={() => act('vote', { option: o.id })} />
      ))}
      <Text variant="small" tone="ink2">
        {r.total === 1 ? t('1 vote') : t('%1 votes', r.total)}{r.status === 'live' && r.myChoice !== null ? ' · ' + t('Tap another option to change your vote') : ''}
      </Text>
    </View>
  );
}

export function QuizView({ albumId, round: r, host, now, reload }: RoundProps<QuizRound>) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const { busy, act } = useAct(albumId, r.id, reload);
  const q = r.question;
  const crop = r.type === 'crop';
  const color = gameColor(r.type, c);
  if (r.status === 'draft') return <Text tone="ink2">{crop ? t('%1 photos to guess. Starts when the host starts it.', r.questionCount) : t('%1 questions. Starts when the host starts it.', r.questionCount)}</Text>;
  if (r.status === 'ended' || !q) return <Text tone="ink2">{t('Your score: %1', r.myScore)}</Text>;
  const left = new Date(q.endsAt).getTime() - now;
  const revealed = q.answer !== undefined;
  const mine = r.myAnswer;
  return (
    <View style={{ gap: space[3] }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="label" tone="ink2">{t('%1 of %2', q.index + 1, r.questionCount)}</Text>
        <Text variant="label" tone={left < 5000 && !revealed ? 'danger' : 'ink2'}>{revealed ? t('Time’s up') : timeLeft(left)}</Text>
      </View>
      {crop && (q.url && revealed ? q.url : q.image) ? (
        <View style={{ alignItems: 'center', gap: space[1] }}>
          <Image source={{ uri: imageUri(revealed && q.url ? q.url : q.image) }} style={{ width: width - space[5] * 2, height: width - space[5] * 2, borderRadius: radius.row, backgroundColor: c.paper2 }} resizeMode="cover" />
          {!revealed && q.points !== undefined && <Text variant="small" tone="ink2">{t('Guess now for %1 points', q.points)}</Text>}
        </View>
      ) : null}
      <Text variant="heading">{q.text}</Text>
      {q.options.map((o, i) => (
        <Choice key={i} text={o} color={color} chosen={mine?.option === i} right={revealed && q.answer === i} wrong={revealed && mine?.option === i && q.answer !== i}
          disabled={busy || !!mine || revealed} onPress={() => act(crop ? 'guess' : 'answer', { question: q.index, option: i })} />
      ))}
      <Text variant="small" tone="ink2">
        {revealed && mine ? (mine.correct ? t('Right! +%1 points', mine.points ?? 0) : t('Not this time')) : mine ? t('Answer in. Wait for the reveal.') : t('%1 answered', q.answers)}
        {'  ·  '}{t('Your score: %1', r.myScore)}
      </Text>
      {host && <Text variant="caption" tone="ink3">{t('When everyone has answered, tap Next.')}</Text>}
    </View>
  );
}

export function BingoView({ albumId, round: r, reload, pickMine }: RoundProps<BingoRound>) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const { fail, confirm } = useFeedback();
  const { busy, act } = useAct(albumId, r.id, reload);
  const cell = (width - space[5] * 2 - space[1] * (r.size - 1)) / r.size;
  const tap = async (i: number) => {
    const tile = r.tiles[i];
    if (r.status !== 'live') return;
    if (tile.mine) {
      if (!(await confirm({ title: t('Take this photo off the tile?'), ok: t('Take it off'), danger: true }))) return;
      try { await api.games.undo(albumId, r.id, `claims/${i}`); reload(); } catch (e) { fail(e); }
      return;
    }
    const photo = await pickMine(tile.prompt);
    if (photo) await act('claims', { tile: i, photo });
  };
  return (
    <View style={{ gap: space[3] }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[1] }}>
        {r.tiles.map((tile) => (
          <Pressable key={tile.index} disabled={busy} onPress={() => tap(tile.index)} accessibilityRole="button" accessibilityLabel={tile.prompt}
            style={{ width: cell, height: cell, borderRadius: 10, overflow: 'hidden', backgroundColor: tile.mine ? gameColor('bingo', c) : c.paper2, borderWidth: 1, borderColor: c.rule }}>
            {tile.mine && <Image source={{ uri: imageUri(tile.mine.miniUrl || tile.mine.thumbnailUrl) }} style={StyleSheet.absoluteFill} />}
            <View style={{ flex: 1, padding: 6, justifyContent: 'flex-end', backgroundColor: tile.mine ? 'rgba(0,0,0,0.35)' : 'transparent' }}>
              <Text variant="caption" numberOfLines={3} style={{ color: tile.mine ? '#fff' : c.ink }}>{tile.prompt}</Text>
              {tile.claims > 0 && <Text variant="caption" style={{ color: tile.mine ? '#fff' : c.ink3 }}>{tile.claims === 1 ? t('1 found it') : t('%1 found it', tile.claims)}</Text>}
            </View>
          </Pressable>
        ))}
      </View>
      <Text variant="small" tone="ink2">
        {t('%1 tiles · %2 lines · %3 points', r.myTiles, r.myLines, r.myScore)}{r.fullCard ? ' · ' + t('Full card!') : ''}
      </Text>
      {r.status === 'live' && <Text variant="caption" tone="ink3">{t('Tap a tile and choose one of your photos from this event.')}</Text>}
      <Board rows={r.leaders.map((l) => ({ key: String(l.rank) + l.name, rank: l.rank, name: l.name, mine: l.mine, value: t('%1 points', l.points) }))} />
    </View>
  );
}

export function BattleView({ albumId, round: r, reload, pickMine }: RoundProps<BattleRound>) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const { fail, confirm } = useFeedback();
  const { busy, act } = useAct(albumId, r.id, reload);
  const [pair, setPair] = useState<(GameLinks & { photo: string })[] | null>(null);
  const [note, setNote] = useState('');
  const nextPair = useCallback(async () => {
    try {
      const p = await api.games.pair(albumId, r.id);
      setPair(p.pair);
      setNote(p.reason === 'all-voted' ? t('You’ve voted on every pair. Check back when more photos are in.') : p.reason ? t('Waiting for at least 2 photos from other people.') : '');
    } catch (e) { fail(e); }
  }, [albumId, r.id, fail, t]);
  useEffect(() => { if (r.canVote) nextPair(); else setPair(null); }, [r.canVote, nextPair]);
  const enter = async () => { const photo = await pickMine(t('Enter a photo')); if (photo) await act('entries', { photo }); };
  const withdraw = async (photo: string) => {
    if (!(await confirm({ title: t('Take this photo out of the battle?'), ok: t('Take it out'), danger: true }))) return;
    try { await api.games.undo(albumId, r.id, `entries/${photo}`); reload(); } catch (e) { fail(e); }
  };
  const pick = async (winner: string, loser: string) => { if (await act('pick', { winner, loser })) nextPair(); };
  const half = (width - space[5] * 2 - space[2]) / 2;
  return (
    <View style={{ gap: space[3] }}>
      {r.status === 'live' && (
        <>
          <Text variant="small" tone="ink2">{t('You’ve entered %1 of %2 · %3 votes', r.myEntries.length, r.maxEntries, r.myVotes)}</Text>
          {r.canEnter && <Button kind="glass" icon="plus" title={t('Enter a photo')} onPress={enter} busy={busy} />}
          {pair && pair.length === 2 ? (
            <View style={{ gap: space[2] }}>
              <Text variant="heading">{t('Which is better?')}</Text>
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                {pair.map((p, i) => (
                  <Pressable key={p.photo} disabled={busy} onPress={() => pick(p.photo, pair[1 - i].photo)} accessibilityRole="button" accessibilityLabel={i ? t('Right photo') : t('Left photo')}>
                    <Image source={{ uri: imageUri(p.thumbnailUrl) }} style={{ width: half, height: half * 1.25, borderRadius: radius.row, backgroundColor: c.paper2 }} />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : note ? <Text tone="ink2">{note}</Text> : null}
        </>
      )}
      <Text variant="label" tone="ink2">{t('Standings')}</Text>
      {r.standings.length === 0 ? <Text tone="ink2">{t('No photos entered yet.')}</Text> : r.standings.map((s) => (
        <Pressable key={s.photo} disabled={!s.mine || r.status !== 'live'} onLongPress={() => withdraw(s.photo)} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Text variant="bodyStrong" style={{ width: 28 }}>{MEDALS[s.place ?? s.rank] ?? s.rank}</Text>
          <Image source={{ uri: imageUri(s.miniUrl || s.thumbnailUrl) }} style={{ width: 48, height: 48, borderRadius: 8, backgroundColor: c.paper2 }} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{s.mine ? t('You') : s.by}</Text>
            <Text variant="caption" tone="ink2">{t('%1 wins · %2 losses', s.wins, s.losses)}</Text>
          </View>
        </Pressable>
      ))}
      {r.myEntries.length > 0 && r.status === 'live' && <Text variant="caption" tone="ink3">{t('Press and hold your photo to take it out.')}</Text>}
    </View>
  );
}

export function ContestView({ albumId, round: r, host, reload }: RoundProps<ContestRound>) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { fail, confirm, choose, toast } = useFeedback();
  const { busy, act } = useAct(albumId, r.id, reload);
  const [sending, setSending] = useState(false);
  const enter = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { toast(t('Allow access to your photos'), t('Turn it on in your phone’s settings.'), { danger: true }); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, exif: false });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    setSending(true);
    try {
      await uploadForm(`/api/albums/${encodeURIComponent(albumId)}/games/${encodeURIComponent(r.id)}/submissions`, a.uri, 'photo', a.mimeType || 'image/jpeg');
      toast(t('Entered'));
      reload();
    } catch (e) { fail(e); } finally { setSending(false); }
  };
  const withdraw = async (id: string) => {
    if (!(await confirm({ title: t('Take this entry back?'), ok: t('Take it back'), danger: true }))) return;
    try { await api.games.undo(albumId, r.id, `submissions/${id}`); reload(); } catch (e) { fail(e); }
  };
  // The host picks 1st, 2nd and 3rd from the finalists (or every entry)
  const judge = async () => {
    const pool = r.finalists.length ? r.finalists.map((f) => ({ id: f.entry, by: f.by })) : (r.all ?? []).map((e) => ({ id: e.id, by: e.by }));
    const picks: string[] = [];
    for (const place of [1, 2, 3]) {
      const left = pool.filter((p) => !picks.includes(p.id));
      if (!left.length) break;
      const v = await choose({
        title: t('Who comes $1?', place === 1 ? t('first') : place === 2 ? t('second') : t('third')),
        choices: [...left.map((p, i) => ({ value: p.id, label: `${i + 1}. ${p.by}` })), ...(place > 1 ? [{ value: '-', label: t('No one else') }] : [])],
      });
      if (!v) return;
      if (v === '-') break;
      picks.push(v);
    }
    await act('podium', { first: picks[0], second: picks[1], third: picks[2] });
  };
  const tile = (key: string, l: GameLinks, label: string, onLong?: () => void) => (
    <Pressable key={key} onLongPress={onLong} style={{ width: 96, gap: 4 }}>
      <Image source={{ uri: imageUri(l.thumbnailUrl) }} style={{ width: 96, height: 96, borderRadius: 10, backgroundColor: c.paper2 }} />
      <Text variant="caption" numberOfLines={1}>{label}</Text>
    </Pressable>
  );
  const phase = r.phase === 'entries' ? t('Open for entries') : r.phase === 'judging' ? t('Judging') : t('Finished');
  return (
    <View style={{ gap: space[3] }}>
      <Text variant="small" tone="ink2">{phase} · {r.entries === 1 ? t('1 entry') : t('%1 entries', r.entries)}</Text>
      {r.canEnter && <Button kind="glass" icon="upload" title={t('Enter a photo')} busy={sending} onPress={enter} />}
      {r.myEntries.length > 0 && (
        <>
          <Text variant="label" tone="ink2">{t('Your entries')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {r.myEntries.map((e) => tile(e.id, e, t('You'), r.phase === 'entries' && r.status === 'live' ? () => withdraw(e.id) : undefined))}
          </View>
          {r.phase === 'entries' && r.status === 'live' && <Text variant="caption" tone="ink3">{t('Press and hold an entry to take it back.')}</Text>}
        </>
      )}
      {r.podium.length > 0 && (
        <>
          <Text variant="label" tone="ink2">{t('Winners')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {r.podium.map((p) => tile(p.entry, p, `${MEDALS[p.place] ?? p.place} ${p.mine ? t('You') : p.by}`))}
          </View>
        </>
      )}
      {r.finalists.length > 0 && (
        <>
          <Text variant="label" tone="ink2">{t('Shortlist')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {r.finalists.map((f) => tile(f.entry, f, f.mine ? t('You') : f.by))}
          </View>
        </>
      )}
      {host && r.all && r.all.length > 0 && (
        <>
          <Text variant="label" tone="ink2">{t('Every entry (only you see these)')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {r.all.map((e) => tile(e.id, e, e.by))}
          </View>
        </>
      )}
      {host && r.status === 'live' && (
        <View style={{ gap: space[2] }}>
          {r.phase === 'entries' && <Button kind="glass" title={t('Close entries and shortlist')} busy={busy} disabled={!r.entries} onPress={() => act('shortlist')} />}
          <Button kind="glass" title={r.podium.length ? t('Change the winners') : t('Pick the winners')} busy={busy} disabled={!r.entries} onPress={judge} />
        </View>
      )}
      {r.top && r.top.length > 0 && (
        <>
          <Text variant="label" tone="ink2">{t('Top 10')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {r.top.map((e) => tile(e.entry, e, `${e.rank}. ${e.mine ? t('You') : e.by}`))}
          </View>
        </>
      )}
    </View>
  );
}

/** A leaderboard: rank, name, value; your own row stands out */
export function Board({ rows }: { rows: { key: string; rank: number; name: string; mine: boolean; value: string }[] }) {
  const { c } = useTheme();
  const { t } = useI18n();
  if (!rows.length) return null;
  return (
    <View style={{ gap: 2 }}>
      {rows.map((r) => (
        <View key={r.key} style={[styles.boardRow, r.mine && { backgroundColor: c.paper2 }]}>
          <Text variant="bodyStrong" style={{ width: 32 }}>{MEDALS[r.rank] ?? r.rank}</Text>
          <Text style={{ flex: 1 }} numberOfLines={1}>{r.mine ? t('You') : r.name}</Text>
          <Text variant="small" tone="ink2">{r.value}</Text>
        </View>
      ))}
    </View>
  );
}

/** The finished game's podium */
export function Results({ round }: { round: GameRound }) {
  const { c } = useTheme();
  const { t } = useI18n();
  if (round.status !== 'ended' || !round.results?.length) return null;
  return (
    <View style={{ gap: space[2], padding: space[4], borderRadius: radius.row, backgroundColor: gameColor(round.type, c) }}>
      <Text variant="heading" style={{ color: GAME_INK }}>{round.iWon ? t('You won! 🎉') : t('Winners')}</Text>
      {round.results.map((p, i) => (
        <Text key={i} style={{ color: GAME_INK }}>{MEDALS[p.place] ?? p.place} {p.mine ? t('You') : p.name} · {t('%1 points', p.points)}</Text>
      ))}
    </View>
  );
}

export function RoundBody(props: RoundProps<GameRound>) {
  const r = props.round;
  switch (r.type) {
    case 'poll': return <PollView {...props} round={r} />;
    case 'trivia': case 'crop': return <QuizView {...props} round={r} />;
    case 'bingo': return <BingoView {...props} round={r} />;
    case 'battle': return <BattleView {...props} round={r} />;
    case 'contest': return <ContestView {...props} round={r} />;
  }
}

const styles = StyleSheet.create({
  choice: { minHeight: 52, borderRadius: radius.row, paddingHorizontal: space[4], paddingVertical: space[3], flexDirection: 'row', alignItems: 'center', gap: space[2], overflow: 'hidden' },
  boardRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: space[2], paddingHorizontal: space[2], borderRadius: 10 },
});
