import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import type { NearbyEvent } from '@/api';
import { useI18n } from '@/i18n';
import { searchPlaces, type Place } from '@/join/places';
import { useTheme } from '@/theme/ThemeProvider';
import { radius as R, space } from '@/theme/tokens';
import { AlbumCard } from '@/ui/AlbumCard';
import { Button } from '@/ui/Button';
import { Card, Field, Row } from '@/ui/Layout';
import { type From } from '@/ui/bubble';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { imageUri } from '@/ui/imageUri';
import { EventsGlobe } from './EventsGlobe';
import { fmtRange, RANGES } from './geo';
import { useScan } from './useScan';

const SHOWN = 3;

/**
 * Events near you: the website's scan bar (a place search and how far to look), the globe and map, what the scan found,
 * and the list by distance. Joining stays with the Social tab (onJoin), which checks you're at the venue.
 * `hidden` (the Social page showing Friend Groups) keeps the scan, its results and following you, but lets the globe
 * and map go, so nothing turns or draws out of sight. They come back as the globe, its button back to the scan there.
 */
export function NearbySection({ onJoin, hidden }: { onJoin: (ev: NearbyEvent, from?: From) => void; hidden?: boolean }) {
  const { t, lang } = useI18n();
  const { still } = useTheme();
  const scan = useScan();
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const scanning = scan.state.kind === 'scanning';
  const pickedEv = picked ? scan.events.find((e) => e.id === picked) ?? null : null;

  useEffect(() => { setPicked(null); setAll(false); }, [scan.at]);

  const dist = (m?: number) => (m !== undefined && m < 30 ? t('You’re here') : t('%1 km away', ((m ?? 0) / 1000).toFixed(1)));

  return (
    <View style={[{ gap: space[3] }, hidden && styles.hidden]}>
      <Text variant="title" accessibilityRole="header">{t('Events Near You')}</Text>

      <PlaceSearch near={scan.at ?? undefined} lang={lang} onChoose={(p) => scan.lookAt({ lat: p.lat, lng: p.lng }, p.name)} />

      <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}>
        <Segmented label={t('How far to look')} hug value={String(scan.rangeM)} style={{ flex: 1 }}
          options={RANGES.map((m) => ({ value: String(m), label: fmtRange(m) }))}
          onChange={(v) => scan.changeRange(Number(v))} />
      </View>

      <View style={{ flexDirection: 'row', gap: space[2] }}>
        <Button icon="radar" title={scanning ? t('Scanning…') : t('Scan')} busy={scanning} onPress={() => scan.useMyLocation()} style={{ flex: 1 }} />
        <Button kind="glass" icon="location" title={scan.following ? t('Live') : t('Follow me')} onPress={scan.follow} />
      </View>

      {hidden ? null : (
        <EventsGlobe
          at={scan.at} me={scan.me} radiusM={scan.rangeM} scanning={scanning}
          events={scan.events} selected={picked} onPick={(e) => setPicked(e.id)} reduceMotion={still}
          onLeaveMap={() => setPicked(null)}
          footer={pickedEv ? <PickedCard ev={pickedEv} detail={dist(pickedEv.distanceM)} onJoin={(e) => onJoin(pickedEv, e)} onClose={() => setPicked(null)} /> : null}
        />
      )}

      <Status state={scan.state} summary={scan.summary} rangeM={scan.rangeM}
        onRetry={() => scan.useMyLocation()} onApprox={scan.useApproxArea} />

      {scan.events.slice(0, all ? undefined : SHOWN).map((ev) => (
        <View key={ev.id} style={{ gap: space[1] }}>
          <AlbumCard album={{ ...ev, role: 'public', saved: false, mine: 0 }} onPress={(e) => onJoin(ev, e)} />
          <View style={styles.caption}>
            <Text variant="caption" tone="ink3">{dist(ev.distanceM)}{ev.joined ? ` · ${t('Joined')}` : ''}</Text>
            {ev.zone ? <Pressable accessibilityRole="button" onPress={() => setPicked(ev.id)} hitSlop={8}>
              <Text variant="caption" tone="link">{t('Show on map')}</Text>
            </Pressable> : null}
          </View>
        </View>
      ))}
      {scan.events.length > SHOWN ? (
        <Button kind="plain" title={all ? t('Show fewer') : t('Show all %1 events', scan.events.length)} onPress={() => setAll(!all)} />
      ) : null}
    </View>
  );
}

/** What the scan is doing, what it found, or why nothing could be shown (with a way on) */
function Status({ state, summary, rangeM, onRetry, onApprox }: {
  state: ReturnType<typeof useScan>['state']; summary: string; rangeM: number; onRetry: () => void; onApprox: () => void;
}) {
  const { t } = useI18n();
  if (state.kind === 'idle') {
    return <Text tone="ink2">{t('Pick how far to look, then scan to see public events within $1. Momento asks for your location first, and only uses it when you scan.', fmtRange(rangeM))}</Text>;
  }
  if (state.kind === 'scanning') return <Text tone="ink2">{t('Scanning $1 around $2…', fmtRange(rangeM), state.label)}</Text>;
  if (state.kind === 'done') return <Text tone="ink2">{summary}</Text>;
  const location = state.reason === 'denied' || state.reason === 'off' || state.reason === 'failed';
  return (
    <Card style={{ gap: space[2] }}>
      <Text variant="heading">{state.title}</Text>
      <Text tone="ink2">{state.text}</Text>
      <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
        <Button small title={t('Scan again')} onPress={onRetry} />
        {location ? <Button small kind="glass" title={t('Use my rough area')} onPress={onApprox} /> : null}
      </View>
    </Card>
  );
}

/** Or look around somewhere else (OpenStreetMap place search, no key needed) */
function PlaceSearch({ near, lang, onChoose }: { near?: { lat: number; lng: number }; lang: string; onChoose: (p: Place) => void }) {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const n = useRef(0);
  useEffect(() => {
    const query = q.trim();
    if (query.length < 3) { setFound([]); return; }
    const mine = ++n.current;
    const timer = setTimeout(async () => {
      setBusy(true);
      try { const r = await searchPlaces(query, near, lang); if (mine === n.current) setFound(r.slice(0, 5)); }
      catch { if (mine === n.current) setFound([]); }
      finally { if (mine === n.current) setBusy(false); }
    }, 300);
    return () => clearTimeout(timer);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps -- search as you type only
  return (
    <View style={{ gap: space[1] }}>
      <Field placeholder={t('Search a town or place')} accessibilityLabel={t('Search a town or place')} value={q} onChangeText={setQ}
        returnKeyType="search" autoCorrect={false}
        onSubmitEditing={() => { if (found[0]) { onChoose(found[0]); setFound([]); } }}
        right={busy ? <ActivityIndicator size="small" /> : undefined} />
      {found.length ? (
        <Card style={{ paddingHorizontal: 0, paddingVertical: space[1] }}>
          {found.map((p) => (
            <Row key={`${p.placeId}${p.lat}${p.lng}`} icon="location" title={p.name} detail={p.address}
              onPress={() => { setQ(p.name); setFound([]); onChoose(p); }} />
          ))}
        </Card>
      ) : null}
    </View>
  );
}

/** The event you picked on the map: what it is, and the way in */
function PickedCard({ ev, detail, onJoin, onClose }: { ev: NearbyEvent; detail: string; onJoin: (e: GestureResponderEvent) => void; onClose: () => void }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const cover = imageUri(ev.cover) ?? imageUri(ev.pics?.[0]);
  return (
    <View style={[styles.picked, { backgroundColor: c.paper }]}>
      <View style={[styles.thumb, { backgroundColor: c.paper2 }]}>{cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} /> : null}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" numberOfLines={1}>{ev.name}</Text>
        <Text variant="caption" tone="ink3" numberOfLines={1}>{detail}{ev.live ? ` · ${t('Live now')}` : ''}</Text>
      </View>
      <Button small title={ev.joined ? t('Open') : t('Join')} onPress={onJoin} />
      <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={onClose} hitSlop={10} style={{ paddingHorizontal: 4 }}>
        <Text tone="ink3" style={{ fontSize: 18 }}>×</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { display: 'none' },
  caption: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: space[3] },
  picked: {
    flexDirection: 'row', alignItems: 'center', gap: space[2], padding: space[2], borderRadius: R.row,
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },
  thumb: { width: 44, height: 44, borderRadius: 8, overflow: 'hidden' },
});
