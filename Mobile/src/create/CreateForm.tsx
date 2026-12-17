import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { api, type AlbumSummary, type Group } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { displayCode } from '@/join/code';
import { currentLocation, LocationError } from '@/join/location';
import { searchPlaces, type Place } from '@/join/places';
import { Accordion } from '@/ui/Accordion';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Card, Field, required, Row, Star, SwitchRow } from '@/ui/Layout';
import { Menu, type MenuEntry } from '@/ui/Menu';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { formatDate, formatDateTime } from '@/ui/format';
import { isoDay, pick, pickDateTime } from '@/ui/pickers';
import { isPreset, leadFor, LEADS, openingRange, opensAt } from './lead';

type Kind = 'album' | 'event';
const ZONES = [1000, 2000];

/**
 * New album or event, kept short: pick which, give it a name, then only what that one needs (a date; or when and
 * where). Everything else waits under More options with the website's defaults. The rules are the server's
 * (albumController.js readEventFields). Once made, it shows the new album with its code.
 */
export function CreateForm() {
  const { c } = useTheme();
  const { t, lang } = useI18n();
  const { fail, toast, ask } = useFeedback();
  const { config } = useAccount();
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
  // your friend groups: null while they load; asked for again each time the list opens (a group may be new or gone)
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [groupsFailed, setGroupsFailed] = useState(false);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<AlbumSummary | null>(null);

  const groupsOn = config?.features?.groups !== false;
  const loadGroups = () => {
    setGroupsFailed(false);
    api.groups.list().then((r) => setGroups(r.groups)).catch(() => setGroupsFailed(true));
  };
  useEffect(() => { if (groupsOn) loadGroups(); }, [groupsOn]);
  // a group you've left since choosing it isn't one to share with
  useEffect(() => { if (groups && groupId && !groups.some((g) => g.id === groupId)) setGroupId(null); }, [groups, groupId]);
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

  const again = () => {
    setMade(null); setName(''); setVenue(null); setQuery(''); setPlace(''); setGroupId(null); setError(null);
  };

  const submit = async () => {
    setError(null);
    const n = name.trim();
    if (!n) { setError(kind === 'event' ? t('Give the event a name.') : t('Give the album a name.')); return; }
    const grouped = !!groupId;
    let body: Record<string, unknown>;
    // Shared with a friend group, an album or an event stays what it is (its members are in already); the server
    // keeps a group's albums off Events, so a group's event can't be public (Audit #2 Issue 6)
    if (grouped && kind === 'event' && publicEvent) { setError(t('An event shared with a friend group can’t be public. Turn off Public event, or share it with no group.')); return; }
    if (kind === 'album') {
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
    if (grouped) body.groupId = groupId;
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

  const leadLabel = (l: number) => l === 0 ? t('When it starts') : l < 60 ? t('%1 minutes before', l) : l === 1440 ? t('A day before') : l === 60 ? t('An hour before') : t('%1 hours before', l / 60);
  // a time of the host's own shows as that time; it moves with the start, as the server keeps minutes before it
  const leadText = isPreset(lead) ? leadLabel(lead) : formatDateTime(opensAt(startsAt, lead).toISOString());
  const pickOpening = async () => {
    const { min, max } = openingRange(startsAt);
    const d = await pickDateTime(opensAt(startsAt, lead), min, max);
    if (d) setLead(leadFor(startsAt, d));
  };
  const group = groups?.find((g) => g.id === groupId);
  const kinds = [
    { value: 'event' as const, label: t('Event'), icon: 'events' as const, detail: t('Live, with a venue and times') },
    { value: 'album' as const, label: t('Album'), icon: 'stack' as const, detail: t('Photos from any day') },
  ];
  // Sharing with a group changes only that: what's filled in stays, and More options stays open (Audit #2 Issue 6)
  const shareWith = (g: Group | null) => {
    setGroupId(g?.id ?? null);
    if (g && kind === 'event' && publicEvent) {
      setPublicEvent(false);
      toast(t('Public event is off'), t('Events shared with a friend group aren’t listed on Events.'));
    }
  };
  const newGroup = async () => {
    const n = await ask({ title: t('New friend group'), body: t('Albums you share with a group open for everyone in it.'), placeholder: t('Group name'), ok: t('Create') });
    if (!n) return;
    try {
      const { group: g } = await api.groups.create(n);
      setGroups((gs) => [...(gs ?? []), g]);
      shareWith(g);
    } catch (e) { fail(e); }
  };
  const groupItems: MenuEntry[] = [
    { label: t('No, just people with the code'), selected: !groupId, onPress: () => shareWith(null) },
    ...(groups?.length ? ['separator' as const, { heading: t('Your friend groups') }] : []),
    ...(groups ?? []).map((g) => ({ label: g.name, icon: 'users' as const, detail: t('%1 members', g.members.length), selected: g.id === groupId, onPress: () => shareWith(g) })),
    'separator',
    groupsFailed && !groups?.length ? { label: t('Try again'), icon: 'refresh', keepOpen: true, onPress: loadGroups } : null,
    { label: t('New friend group'), icon: 'plus', onPress: newGroup },
  ];
  const groupNote = groupsFailed && !groups?.length ? t('Couldn’t load your friend groups.')
    : !groups ? t('Loading your friend groups…')
    : !groups.length ? t('You’re not in a friend group yet. Make one, and albums you share with it open for everyone in it.')
    : null;

  // What waits under More options
  const more = (
    <View style={styles.more}>
      {/* a list of your groups to choose from, not a tap that steps through them (Audit #2 Issue 6) */}
      {groupsOn && (
        <Menu
          label={t('Share with a friend group')} align="start" width={280} items={groupItems}
          header={!!groupNote && <Text variant="small" tone="ink2" style={styles.menuNote} accessibilityLiveRegion="polite">{groupNote}</Text>}
          trigger={(open) => (
            <Row icon="users" title={t('Share with a friend group')} detail={group ? group.name : t('No, just people with the code')}
              onPress={() => { loadGroups(); open(); }} right={<Icon name="down" size={18} color={c.ink3} />} />
          )}
        />
      )}
      {kind === 'album' ? (
        <View style={styles.inset}><Field label={t('Place (optional)')} value={place} onChangeText={setPlace} maxLength={120} /></View>
      ) : (
        <>
          {/* a list of the choices, not a tap that steps through them, and a time of your own (Audit #2, Issue 7) */}
          <Menu
            label={t('Uploads open')} align="start"
            header={<Text variant="small" tone="ink2" style={styles.menuNote}>{t('Choose when uploads open, up to 24 hours before the event.')}</Text>}
            items={[
              ...LEADS.map((l) => ({ label: leadLabel(l), selected: lead === l, onPress: () => setLead(l) })),
              'separator',
              { label: t('Custom time'), icon: 'events', detail: isPreset(lead) ? undefined : leadText, selected: !isPreset(lead), onPress: pickOpening },
            ]}
            trigger={(open) => <Row icon="upload" title={t('Uploads open')} detail={leadText} onPress={open} right={<Icon name="down" size={18} color={c.ink3} />} />}
          />
          <View style={[styles.inset, styles.zones]}>
            {ZONES.map((z) => (
              <Pressable key={z} accessibilityRole="radio" accessibilityState={{ selected: radiusM === z }} onPress={() => setRadiusM(z)}
                style={[styles.chip, { backgroundColor: radiusM === z ? c.ink : 'transparent', borderColor: radiusM === z ? c.ink : c.rule }]}>
                <Text variant="small" style={{ color: radiusM === z ? c.paper : c.ink2 }}>{t('%1 km zone', z / 1000)}</Text>
              </Pressable>
            ))}
          </View>
          <SwitchRow title={t('Venue check')} detail={t('Guests can join only while they’re at the venue')} value={checkLocation} onChange={setCheckLocation} />
          <SwitchRow title={t('Public event')} detail={t('People nearby can find it on Events')} value={publicEvent} onChange={setPublicEvent} />
          <SwitchRow title={t('Games')} detail={t('Polls, trivia and photo battles during the event')} value={games} onChange={setGames} />
        </>
      )}
    </View>
  );

  return (
    <View style={styles.form}>
      {/* one or the other, so the app's own slider rather than two cards (Audit #2, Issue 2) */}
      <View style={styles.kinds}>
        <Segmented<Kind>
          label={t('Event or album')} value={kind} onChange={setKind}
          options={kinds.map((k) => ({ value: k.value, label: k.label, icon: k.icon, accessibilityLabel: `${k.label}. ${k.detail}` }))}
        />
        <Text variant="small" tone="ink2" style={styles.center} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {kinds.find((k) => k.value === kind)!.detail}
        </Text>
      </View>

      <Field required label={t('Name')} value={name} onChangeText={setName} maxLength={60}
        placeholder={kind === 'event' ? t('e.g. Rooftop Birthday') : t('e.g. Summer in Lisbon')} />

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
            <Text variant="label" tone="ink3" accessibilityLabel={required(t('Venue'))}>{t('Venue')}<Star /></Text>
            {venue ? (
              <Card style={styles.rows}>
                <Row icon="location" title={venue.name || venue.address} detail={venue.name ? venue.address : undefined}
                  right={<Button small kind="plain" title={t('Change')} onPress={() => { setVenue(null); setQuery(''); }} />} />
              </Card>
            ) : (
              <>
                <Button kind="glass" icon="location" title={t('Use where I am now')} onPress={here} />
                <Field label={t('Or search for the venue')} value={query} onChangeText={setQuery} placeholder={t('Name or address')} />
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

      {/* each starred name says "required" to screen readers itself */}
      <Text variant="small" tone="ink3" importantForAccessibility="no" accessibilityElementsHidden>{t('* Required')}</Text>
      {!!error && <Text tone="danger">{error}</Text>}
      <Button big icon="plus" title={kind === 'event' ? t('Create event') : t('Create album')} busy={busy} onPress={submit} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[4] },
  kinds: { gap: space[2] },
  rows: { paddingHorizontal: 0, paddingVertical: space[1] },
  venue: { gap: space[2] },
  more: { gap: space[1], paddingBottom: space[2] },
  inset: { paddingHorizontal: space[4] },
  zones: { flexDirection: 'row', gap: space[2], paddingVertical: space[2] },
  menuNote: { paddingHorizontal: space[3], paddingTop: space[1], paddingBottom: space[2] },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  made: { alignItems: 'stretch', gap: space[3], paddingVertical: space[6] },
  madeIcon: { alignSelf: 'center', width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
