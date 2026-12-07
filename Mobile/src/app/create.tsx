import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { api, type AlbumSummary, type Group } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { currentLocation, LocationError } from '@/join/location';
import { searchPlaces, type Place } from '@/join/places';
import { Button } from '@/ui/Button';
import { Card, Field, Row, Screen, SwitchRow, TopBar } from '@/ui/Layout';
import { RequireLogin } from '@/ui/RequireLogin';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { formatDateTime, formatDate } from '@/ui/format';
import { isoDay, pick, pickDateTime } from '@/ui/pickers';

type Kind = 'album' | 'event';
const LEADS = [0, 30, 60, 120, 1440];
const ZONES = [1000, 2000];

export default function CreateRoute() {
  return <RequireLogin><Create /></RequireLogin>;
}

/**
 * New album or event (the site's Create dialog). An album is a name and a date. An event adds start and end
 * times, when uploads open, the venue (search or "where I am"), its zone (1 or 2 km), whether guests' location
 * is checked, who can find it, and games. The rules are the server's (albumController.js readEventFields).
 */
function Create() {
  const { c } = useTheme();
  const { t, lang } = useI18n();
  const { fail, toast } = useFeedback();
  const [kind, setKind] = useState<Kind>('event');
  const [name, setName] = useState('');
  const [date, setDate] = useState(new Date());
  const [place, setPlace] = useState('');
  const start0 = new Date(Date.now() + 3600000); start0.setMinutes(0, 0, 0);
  const [startsAt, setStartsAt] = useState(start0);
  const [endsAt, setEndsAt] = useState(new Date(start0.getTime() + 4 * 3600000));
  const [lead, setLead] = useState(60);
  const [venue, setVenue] = useState<Place | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [radiusM, setRadiusM] = useState(1000);
  const [checkLocation, setCheckLocation] = useState(false);
  const [publicEvent, setPublicEvent] = useState(false);
  const [games, setGames] = useState(true);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<AlbumSummary | null>(null);

  useEffect(() => { api.groups.list().then((r) => setGroups(r.groups)).catch(() => {}); }, []);
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3 || (venue && q === venue.name)) { setResults([]); return; }
    const timer = setTimeout(() => { searchPlaces(q, venue ?? undefined, lang).then(setResults).catch(() => setResults([])); }, 350);
    return () => clearTimeout(timer);
  }, [query, venue, lang]);

  const here = async () => {
    try {
      const loc = await currentLocation();
      setVenue({ name: '', address: t('Where you are now'), lat: loc.lat, lng: loc.lng, placeId: '' });
      setQuery('');
      setResults([]);
    } catch (e) { toast(e instanceof LocationError ? e.message : t('Couldn’t find where you are.'), undefined, { danger: true }); }
  };

  const submit = async () => {
    setError(null);
    const n = name.trim();
    if (!n) { setError(t('Give the album a name.')); return; }
    const grouped = !!groupId;
    let body: Record<string, unknown>;
    // A friend group's album is a plain album (the website does the same): its members are in already
    if (grouped) {
      body = { name: n, date: isoDay(date), place: '', groupId, eventUploadWindow: false, visibility: 'invite' };
    } else if (kind === 'album') {
      body = { name: n, date: isoDay(date), place: place.trim() };
    } else {
      if (endsAt <= startsAt) { setError(t('The event has to end after it starts.')); return; }
      if (endsAt.getTime() - startsAt.getTime() > 7 * 86400000) { setError(t('Keep the event under a week long.')); return; }
      if (endsAt.getTime() < Date.now()) { setError(t('That event has already happened, so it can’t be a live event.')); return; }
      if (!venue) { setError(t('Select a venue or use your location.')); return; }
      const v = venue;
      body = {
        name: n, kind: 'event', date: isoDay(startsAt), place: (query.trim() || v.name).slice(0, 60),
        startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), uploadLeadMin: lead,
        eventUploadWindow: true, zone: { lat: v.lat, lng: v.lng, radiusM },
        locationRequired: checkLocation, venue: { address: v.address, placeId: v.placeId },
        visibility: publicEvent ? 'public' : 'invite', games,
      };
    }
    setBusy(true);
    try {
      const { album } = await api.albums.create(body);
      // The server checks location by default; the host's choice is saved straight away (as the website does)
      if (kind === 'event' && !grouped && !checkLocation) await api.events.policy(album.id, { locationRequired: false }).catch(() => {});
      setMade(album);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  if (made) {
    return (
      <View style={{ flex: 1, backgroundColor: c.paper }}>
        <TopBar title={t('Ready')} onBack={() => router.back()} />
        <Screen>
          <Text variant="display">{made.name}</Text>
          <Text tone="ink2">{t('Share the code so guests can join and add their photos.')}</Text>
          <Button big icon="qr" title={t('Open the album')} onPress={() => router.replace({ pathname: '/album/[id]', params: { id: made.id } })} />
        </Screen>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title={t('Create an album')} onBack={() => router.back()} />
      <Screen>
        <View style={styles.seg}>
          {(['event', 'album'] as Kind[]).map((k) => (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: kind === k }} onPress={() => setKind(k)}
              style={[styles.segItem, { backgroundColor: kind === k ? c.ink : c.print, borderColor: kind === k ? c.ink : c.rule }]}>
              <Text variant="bodyStrong" style={{ color: kind === k ? c.paper : c.ink }}>{k === 'event' ? t('Event') : t('Album')}</Text>
              <Text variant="caption" style={{ color: kind === k ? c.paper2 : c.ink3, textAlign: 'center' }}>
                {k === 'event' ? t('Live, with a venue and times') : t('Photos from any day')}
              </Text>
            </Pressable>
          ))}
        </View>

        <Field label={t('Name')} value={name} onChangeText={setName} maxLength={60} placeholder={t('Rooftop Birthday')} />

        {groups.length > 0 && (
          <Card style={{ paddingHorizontal: 0, paddingVertical: space[1] }}>
            <Row title={t('Share with a friend group')} detail={groupId ? groups.find((g) => g.id === groupId)?.name : t('No, just people with the code')}
              onPress={() => setGroupId((cur) => { const i = groups.findIndex((g) => g.id === cur); return i + 1 < groups.length ? groups[i + 1].id : null; })} />
          </Card>
        )}

        {kind === 'album' || groupId ? (
          <>
            <Card style={{ paddingHorizontal: 0, paddingVertical: space[1] }}>
              <Row icon="events" title={t('Date')} detail={formatDate(date.toISOString())} onPress={async () => { const d = await pick(date, 'date'); if (d) setDate(d); }} />
            </Card>
            {!groupId && <Field label={t('Place (optional)')} value={place} onChangeText={setPlace} maxLength={120} />}
          </>
        ) : (
          <>
            <Card style={{ paddingHorizontal: 0, paddingVertical: space[1] }}>
              <Row icon="events" title={t('Starts')} detail={formatDateTime(startsAt.toISOString())} onPress={async () => {
                const d = await pickDateTime(startsAt, new Date(Date.now() - 12 * 3600000));
                if (d) { const len = endsAt.getTime() - startsAt.getTime(); setStartsAt(d); setEndsAt(new Date(d.getTime() + Math.max(len, 3600000))); }
              }} />
              <Row icon="events" title={t('Ends')} detail={formatDateTime(endsAt.toISOString())} onPress={async () => { const d = await pickDateTime(endsAt, startsAt); if (d) setEndsAt(d); }} />
              <Row icon="upload" title={t('Uploads open')}
                detail={lead === 0 ? t('When it starts') : lead < 60 ? t('%1 minutes before', lead) : lead === 1440 ? t('A day before') : t('%1 hours before', lead / 60)}
                onPress={() => setLead((l) => LEADS[(LEADS.indexOf(l) + 1) % LEADS.length])} />
            </Card>

            {!groupId && (
              <View style={{ gap: space[2] }}>
                <Text variant="label" tone="ink3">{t('Venue')}</Text>
                <Field label={t('Search for the venue')} value={query} onChangeText={(v) => { setQuery(v); }} placeholder={t('Name or address')} />
                {results.length > 0 && (
                  <Card style={{ paddingHorizontal: 0, paddingVertical: space[1] }}>
                    {results.map((r) => (
                      <Row key={`${r.lat},${r.lng}`} icon="location" title={r.name} detail={r.address}
                        onPress={() => { setVenue(r); setQuery(r.name); setResults([]); }} />
                    ))}
                  </Card>
                )}
                <Button small kind="glass" icon="location" title={t('Use where I am now')} onPress={here} />
                {venue && <Text variant="small" tone="tide">{t('Venue: $1', [venue.name, venue.address].filter(Boolean).join(', '))}</Text>}
                <View style={{ flexDirection: 'row', gap: space[2] }}>
                  {ZONES.map((z) => (
                    <Pressable key={z} accessibilityRole="radio" accessibilityState={{ selected: radiusM === z }} onPress={() => setRadiusM(z)}
                      style={[styles.chip, { backgroundColor: radiusM === z ? c.ink : 'transparent', borderColor: radiusM === z ? c.ink : c.rule }]}>
                      <Text variant="small" style={{ color: radiusM === z ? c.paper : c.ink2 }}>{t('%1 km zone', z / 1000)}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            <Card style={{ paddingHorizontal: 0, paddingVertical: space[1] }}>
              {!groupId && <SwitchRow title={t('Venue check')} detail={t('Guests can join only while they’re at the venue')} value={checkLocation} onChange={setCheckLocation} />}
              {!groupId && <SwitchRow title={t('Public event')} detail={t('People nearby can find it on Events')} value={publicEvent} onChange={setPublicEvent} />}
              <SwitchRow title={t('Games')} detail={t('Polls, trivia and photo battles during the event')} value={games} onChange={setGames} />
            </Card>
          </>
        )}

        {!!error && <Text tone="danger">{error}</Text>}
        <Button big title={kind === 'event' ? t('Create event') : t('Create album')} busy={busy} onPress={submit} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', gap: space[2] },
  segItem: { flex: 1, borderWidth: 1.5, borderRadius: radius.row, padding: space[3], alignItems: 'center', gap: 2 },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
});
