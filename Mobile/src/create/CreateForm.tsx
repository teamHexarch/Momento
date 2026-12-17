import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { api, type AlbumSummary, type Group } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { displayCode } from '@/join/code';
import { currentLocation, LocationError } from '@/join/location';
import { PlaceSearchError, searchPlaces, type Place } from '@/join/places';
import { Accordion } from '@/ui/Accordion';
import { Button } from '@/ui/Button';
import { GlassSurface } from '@/ui/glass';
import { glassInk } from '@/ui/glass/material';
import { Icon } from '@/ui/Icon';
import { Card, Field, Row, SwitchRow } from '@/ui/Layout';
import { Slider } from '@/ui/Slider';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { tick } from '@/ui/haptics';
import { formatDate, formatDateTime } from '@/ui/format';
import { isoDay, pick, pickDateTime } from '@/ui/pickers';

type Kind = 'album' | 'event';
const LEADS = [0, 30, 60, 120, 1440];
/** Uploads can open up to a day before the event starts (the server's limit, readEventFields) */
const MAX_LEAD = 1440;
/**
 * The event's zone: how far from the venue people can find it on Events (with the distance they search, both must
 * reach: Server eventController.js isDiscoverable, Audit #2, Issue 4) and, with the venue check on, join it. The
 * server takes 1 to 10 km; the slider moves in half kilometres, as the website's does (Audit #2, FE#8).
 */
const ZONE_KM = { min: 1, max: 10, step: 0.5 };

/**
 * New album or event, kept short: pick which, give it a name, then only what that one needs (a date; or when and
 * where). Everything else waits under More options with the website's defaults. The rules are the server's
 * (albumController.js readEventFields). Once made, it shows the new album with its code.
 */
export function CreateForm() {
  const { c } = useTheme();
  const { t, lang } = useI18n();
  const { fail, toast, choose } = useFeedback();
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
  // what the venue search last said, when it has nothing to list: still searching, nothing found, or why it failed
  const [searchNote, setSearchNote] = useState<string | null>(null);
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
    if (q.length < 3 || (venue && q === venue.name)) { setResults([]); setSearchNote(null); return; }
    let live = true;
    setSearchNote(t('Searching…'));
    const timer = setTimeout(() => {
      searchPlaces(q, venue ?? undefined, lang)
        .then((r) => { if (!live) return; setResults(r); setSearchNote(r.length ? null : t('No places found. Try the full name, or add the suburb or city.')); })
        .catch((e) => {
          if (!live) return;
          setResults([]);
          setSearchNote(e instanceof PlaceSearchError && e.offline ? t('Can’t reach the place search. Check your internet connection and try again.')
            : t('Place search is unavailable right now. Try again in a minute, or use where you are now.'));
        });
    }, 350);
    return () => { live = false; clearTimeout(timer); };
  }, [query, venue, lang]); // eslint-disable-line react-hooks/exhaustive-deps -- t follows lang

  const here = async () => {
    try {
      const loc = await currentLocation();
      setVenue({ name: '', address: t('Where you are now'), lat: loc.lat, lng: loc.lng, placeId: '' });
      setQuery('');
      setResults([]);
    } catch (e) { toast(e instanceof LocationError ? e.message : t('Couldn’t find where you are.'), undefined, { danger: true }); }
  };

  const again = () => {
    setMade(null); setName(''); setVenue(null); setQuery(''); setSearchNote(null); setPlace(''); setGroupId(null); setError(null);
  };

  const submit = async () => {
    setError(null);
    const n = name.trim();
    if (!n) { setError(kind === 'event' ? t('Give the event a name.') : t('Give the album a name.')); return; }
    const grouped = !!groupId;
    let body: Record<string, unknown>;
    // Shared with a friend group, it stays what was chosen: an album, or an event with its times and venue (the
    // server lets group events keep their upload window). Its members are in already, and it's never public.
    if (kind === 'album') {
      body = { name: n, date: isoDay(date), place: place.trim(), ...(grouped && { groupId }) };
    } else {
      if (endsAt <= startsAt) { setError(t('The event has to end after it starts.')); return; }
      if (endsAt.getTime() - startsAt.getTime() > 7 * 86400000) { setError(t('Keep the event under a week long.')); return; }
      if (endsAt.getTime() < Date.now()) { setError(t('That event has already happened, so it can’t be a live event.')); return; }
      if (!venue) { setError(t('Select a venue or use your location.')); return; }
      if (!(lead >= 0 && lead <= MAX_LEAD)) { setError(t('Uploads can open up to 24 hours before the event.')); return; }
      const v = venue;
      body = {
        name: n, kind: 'event', date: isoDay(startsAt), place: (query.trim() || v.name).slice(0, 60),
        startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), uploadLeadMin: lead,
        eventUploadWindow: true, zone: { lat: v.lat, lng: v.lng, radiusM },
        locationRequired: checkLocation, venue: { address: v.address, placeId: v.placeId },
        visibility: publicEvent && !grouped ? 'public' : 'invite', games, ...(grouped && { groupId }),
      };
    }
    setBusy(true);
    try {
      const { album } = await api.albums.create(body);
      // The server checks location by default; the host's choice is saved straight away (as the website does)
      if (kind === 'event' && !checkLocation) await api.events.policy(album.id, { locationRequired: false }).catch(() => {});
      setMade(album);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  if (made) {
    return (
      <Card style={styles.made}>
        <View style={[styles.madeIcon, { backgroundColor: `${c.tide}22` }]}><Icon name="check" size={28} color={c.tide} /></View>
        <Text variant="title" style={styles.center}>{made.name}</Text>
        <Text tone="ink2" style={styles.center}>{t('Share the code so guests can join and add their photos.')}</Text>
        {!!made.code && <Text variant="title2" style={[styles.center, { color: c.link }]}>{displayCode(made.code)}</Text>}
        <Button big icon="qr" title={t('Open the album')} onPress={() => router.push({ pathname: '/album/[id]', params: { id: made.id } })} />
        <Button kind="plain" icon="plus" title={t('Make another')} onPress={again} />
      </Card>
    );
  }

  const leadLabel = (m: number) => m === 0 ? t('When it starts') : m < 60 ? t('%1 minutes before', m) : m === 1440 ? t('A day before')
    : m === 60 ? t('An hour before') : m % 60 === 0 ? t('%1 hours before', m / 60) : t('%1 h %2 min before', Math.floor(m / 60), m % 60);
  const opensAt = new Date(startsAt.getTime() - lead * 60000);
  const leadText = LEADS.includes(lead) ? leadLabel(lead) : `${leadLabel(lead)} (${formatDateTime(opensAt.toISOString())})`;
  const group = groups.find((g) => g.id === groupId);

  // Audit #2, Issue 2: the group is chosen from a list (or none), never picked by a tap that steps through them
  const chooseGroup = async () => {
    const v = await choose({
      title: t('Share with a friend group'),
      body: t('Everyone in the group can see it and add photos. Anyone with the code can still join.'),
      choices: [
        ...groups.map((g) => ({ value: g.id, label: g.name, primary: g.id === groupId })),
        { value: '', label: t('No, just people with the code'), primary: !groupId },
      ],
    });
    if (v !== null) setGroupId(v || null);
  };

  // Audit #2, Issue 3: the usual choices, or any time from a day before the start up to the start
  const chooseLead = async () => {
    const v = await choose({
      title: t('Uploads open'),
      body: t('When guests can start adding photos'),
      choices: [
        ...LEADS.map((m) => ({ value: String(m), label: leadLabel(m), primary: m === lead })),
        { value: 'custom', label: t('Pick a time…'), primary: !LEADS.includes(lead) },
      ],
    });
    if (v === null) return;
    if (v !== 'custom') { setLead(Number(v)); return; }
    const earliest = new Date(startsAt.getTime() - MAX_LEAD * 60000);
    const d = await pickDateTime(opensAt, earliest, startsAt);
    if (!d) return;
    const m = Math.round((startsAt.getTime() - d.getTime()) / 60000);
    if (m < 0 || m > MAX_LEAD) { toast(t('Pick a time up to 24 hours before the event starts.'), undefined, { danger: true }); return; }
    setLead(m);
  };

  // What waits under More options
  const more = (
    <View style={styles.more}>
      {groups.length > 0 && (
        <Row icon="users" title={t('Share with a friend group')} detail={group ? group.name : t('No, just people with the code')} onPress={chooseGroup} />
      )}
      {kind === 'album' ? (
        <View style={styles.inset}><Field label={t('Place (optional)')} value={place} onChangeText={setPlace} maxLength={120} /></View>
      ) : (
        <>
          <Row icon="upload" title={t('Uploads open')} detail={leadText} onPress={chooseLead} />
          <SwitchRow title={t('Venue check')} detail={t('Guests can join only while they’re at the venue')} value={checkLocation} onChange={setCheckLocation} />
          {!groupId && <SwitchRow title={t('Public event')} detail={t('People nearby can find it on Events')} value={publicEvent} onChange={setPublicEvent} />}
          {/* the zone sits under Public event, which it mostly governs (Audit #2, FE#8) */}
          <View style={[styles.inset, styles.zone]}>
            <View style={styles.zoneHead}>
              <Text variant="bodyStrong">{t('Sharing zone')}</Text>
              <Text tone="ink2">{t('%1 km', radiusM / 1000)}</Text>
            </View>
            <Slider
              label={t('Sharing zone')} valueText={t('%1 km', radiusM / 1000)} value={radiusM / 1000}
              min={ZONE_KM.min} max={ZONE_KM.max} step={ZONE_KM.step} onChange={(km) => setRadiusM(Math.round(km * 1000))}
            />
            <Text tone="ink2" variant="small">
              {t('Only people within %1 km of the venue can find it on Events, or join when the venue check is on.', radiusM / 1000)}
            </Text>
          </View>
          <SwitchRow title={t('Games')} detail={t('Polls, trivia and photo battles during the event')} value={games} onChange={setGames} />
        </>
      )}
    </View>
  );

  return (
    <View style={styles.form}>
      <View style={styles.kinds} accessibilityRole="radiogroup">
        <Choice icon="events" title={t('Event')} detail={t('Live, with a venue and times')} chosen={kind === 'event'} onPress={() => setKind('event')} />
        <Choice icon="stack" title={t('Album')} detail={t('Photos from any day')} chosen={kind === 'album'} onPress={() => setKind('album')} />
      </View>

      <Field label={t('Name')} value={name} onChangeText={setName} maxLength={60}
        placeholder={kind === 'event' ? t('Rooftop Birthday') : t('Summer in Lisbon')} />

      {kind === 'album' ? (
        <Card style={styles.rows}>
          <Row icon="events" title={t('Date')} detail={formatDate(date.toISOString())} onPress={async () => { const d = await pick(date, 'date'); if (d) setDate(d); }} />
        </Card>
      ) : (
        <>
          <Card style={styles.rows}>
            <Row icon="events" title={t('Starts')} detail={formatDateTime(startsAt.toISOString())} onPress={async () => {
              const d = await pickDateTime(startsAt, new Date(Date.now() - 12 * 3600000));
              if (d) { const len = endsAt.getTime() - startsAt.getTime(); setStartsAt(d); setEndsAt(new Date(d.getTime() + Math.max(len, 3600000))); }
            }} />
            <Row icon="events" title={t('Ends')} detail={formatDateTime(endsAt.toISOString())} onPress={async () => { const d = await pickDateTime(endsAt, startsAt); if (d) setEndsAt(d); }} />
          </Card>
          <View style={styles.venue}>
            <Text variant="label" tone="ink3">{t('Venue')}</Text>
            {venue ? (
              <Card style={styles.rows}>
                <Row icon="location" title={venue.name || venue.address} detail={venue.name ? venue.address : undefined}
                  right={<Button small kind="plain" title={t('Change')} onPress={() => { setVenue(null); setQuery(''); }} />} />
              </Card>
            ) : (
              <>
                <Button kind="glass" icon="location" title={t('Use where I am now')} onPress={here} />
                <Field label={t('Or search for the venue')} value={query} onChangeText={setQuery} placeholder={t('Name or address')} />
                {!!searchNote && !results.length && <Text tone="ink2" variant="small" accessibilityLiveRegion="polite">{searchNote}</Text>}
                {results.length > 0 && (
                  <Card style={styles.rows}>
                    {results.map((r) => (
                      <Row key={`${r.lat},${r.lng}`} icon="location" title={r.name} detail={r.address}
                        onPress={() => { setVenue(r); setQuery(r.name); setResults([]); }} />
                    ))}
                  </Card>
                )}
              </>
            )}
          </View>
        </>
      )}

      <Card style={styles.rows}>
        <Accordion variant="rows" items={[{ key: 'more', title: t('More options'), content: more }]} />
      </Card>

      {!!error && <Text tone="danger">{error}</Text>}
      <Button big icon="plus" title={kind === 'event' ? t('Create event') : t('Create album')} busy={busy} onPress={submit} />
    </View>
  );
}

/** One of the two big choices at the top: deep green glass when chosen */
function Choice({ icon, title, detail, chosen, onPress }: {
  icon: 'events' | 'stack'; title: string; detail: string; chosen: boolean; onPress: () => void;
}) {
  const { c } = useTheme();
  // the chosen one is the app's own bead colour: orange by day, white at night, as the main buttons
  const ink = chosen ? glassInk('primary', c) : c.ink;
  return (
    <GlassSurface
      variant={chosen ? 'primary' : 'clear'} radius={radius.card} accessibilityRole="radio" accessibilityState={{ selected: chosen }}
      accessibilityLabel={`${title}. ${detail}`} onPress={() => { tick(); onPress(); }} style={styles.choice}
    >
      <Icon name={icon} size={28} color={ink} />
      <Text variant="heading" style={{ color: ink }}>{title}</Text>
      <Text variant="small" style={{ color: ink, opacity: 0.8 }}>{detail}</Text>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[4] },
  kinds: { flexDirection: 'row', gap: space[3] },
  choice: { flex: 1, padding: space[4], gap: space[1], minHeight: 132 },
  rows: { paddingHorizontal: 0, paddingVertical: space[1] },
  venue: { gap: space[2] },
  more: { gap: space[1], paddingBottom: space[2] },
  inset: { paddingHorizontal: space[4] },
  zone: { gap: space[1], paddingVertical: space[2] },
  zoneHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  made: { alignItems: 'stretch', gap: space[3], paddingVertical: space[6] },
  madeIcon: { alignSelf: 'center', width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
