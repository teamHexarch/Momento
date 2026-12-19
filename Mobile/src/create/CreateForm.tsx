import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { api, type AlbumSummary, type Group } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { store } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { displayCode } from '@/join/code';
import { currentLocation, LocationError } from '@/join/location';
import { type Place } from '@/join/places';
import { Accordion } from '@/ui/Accordion';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Card, Field, required, Row, Star, SwitchRow } from '@/ui/Layout';
import { Menu, type MenuEntry } from '@/ui/Menu';
import { Segmented } from '@/ui/Segmented';
import { Slider } from '@/ui/Slider';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { formatDate, formatDateTime } from '@/ui/format';
import { isoDay, pick, pickDateTime } from '@/ui/pickers';
import { DRAFT_KEY, packDraft, readDraft, type Draft } from './draft';
import { isPreset, leadFor, LEADS, openingRange, opensAt } from './lead';
import { VenueSearch } from './VenueSearch';
import { DEFAULT_ZONE_M, ZONE_KM, zoneMetres } from './zone';
import { go } from '@/ui/bubble';

type Kind = 'album' | 'event';

/**
 * New album or event, kept short: pick which, give it a name, then only what that one needs (a date; or when and
 * where). Everything else waits under More options with the website's defaults. The rules are the server's
 * (albumController.js readEventFields). Once made, it shows the new album with its code.
 *
 * Logged out, the whole form works and an account is only asked for at the last step: what was filled in is kept
 * (draft.ts) and is here again after logging in. `start` opens it on an album or an event.
 */
export function CreateForm({ start }: { start?: Kind }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const { fail, toast, ask, choose } = useFeedback();
  const { config, user } = useAccount();
  const signedOut = !user;
  const [draft] = useState(() => readDraft(store.get(DRAFT_KEY), Date.now()));
  const [kind, setKind] = useState<Kind>(start ?? draft?.kind ?? 'event');
  const [name, setName] = useState(draft?.name ?? '');
  const [date, setDate] = useState(() => (draft ? new Date(draft.date) : new Date()));
  const [place, setPlace] = useState(draft?.place ?? '');
  const start0 = new Date(Date.now() + 3600000); start0.setMinutes(0, 0, 0);
  const [startsAt, setStartsAt] = useState(() => (draft ? new Date(draft.startsAt) : start0));
  const [endsAt, setEndsAt] = useState(() => (draft ? new Date(draft.endsAt) : new Date(start0.getTime() + 4 * 3600000)));
  const [lead, setLead] = useState(draft?.lead ?? 60);
  const [venue, setVenue] = useState<Place | null>(draft?.venue ?? null);
  const [query, setQuery] = useState(draft?.query ?? '');
  const [radiusM, setRadiusM] = useState(draft?.radiusM ?? DEFAULT_ZONE_M);
  const [checkLocation, setCheckLocation] = useState(draft?.checkLocation ?? false);
  const [publicEvent, setPublicEvent] = useState(draft?.publicEvent ?? false);
  const [games, setGames] = useState(draft?.games ?? true);
  // your friend groups: null while they load; asked for again each time the list opens (a group may be new or gone)
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [groupsFailed, setGroupsFailed] = useState(false);
  const [chosenGroup, setGroupId] = useState<string | null>(null);
  // a group you've left since choosing it isn't one to share with
  const groupId = groups && chosenGroup && !groups.some((g) => g.id === chosenGroup) ? null : chosenGroup;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<AlbumSummary | null>(null);

  // friend groups belong to an account
  const groupsOn = !signedOut && config?.features?.groups !== false;
  const loadGroups = () => {
    api.groups.list().then((r) => { setGroups(r.groups); setGroupsFailed(false); }).catch(() => setGroupsFailed(true));
  };
  useEffect(() => { if (groupsOn) loadGroups(); }, [groupsOn]);

  const here = async () => {
    try {
      const loc = await currentLocation();
      setVenue({ name: '', address: t('Where you are now'), lat: loc.lat, lng: loc.lng, placeId: '' });
      setQuery('');
    } catch (e) { toast(e instanceof LocationError ? e.message : t('Couldn’t find where you are.'), undefined, { danger: true }); }
  };

  const again = () => {
    setMade(null); setName(''); setVenue(null); setQuery(''); setPlace(''); setGroupId(null); setError(null);
  };

  /** Logged out: keeps what's filled in, then offers the two ways to an account */
  const keepAndAskToLogIn = async () => {
    const filled: Draft = {
      kind, name, date: date.toISOString(), place, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), lead,
      venue, query, radiusM, checkLocation, publicEvent, games,
    };
    store.set(DRAFT_KEY, packDraft(filled, Date.now()));
    const way = await choose({
      title: t('One last step'), body: t('Log in or sign up to create it. What you’ve filled in is kept.'),
      choices: [{ value: 'signup', label: t('Sign up'), primary: true }, { value: 'login', label: t('Log in') }],
    });
    if (way) router.push(`/${way}`);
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
    if (signedOut) { await keepAndAskToLogIn(); return; }
    if (grouped) body.groupId = groupId;
    setBusy(true);
    try {
      const { album } = await api.albums.create(body);
      // The server checks location by default; the host's choice is saved straight away (as the website does)
      if (kind === 'event' && !checkLocation) await api.events.policy(album.id, { locationRequired: false }).catch(() => {});
      store.remove(DRAFT_KEY);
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
        <Button big icon="qr" title={t('Open the album')} onPress={(e) => go({ pathname: '/album/[id]', params: { id: made.id } }, e)} />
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

  // How close to the venue people must be to join: from Social for a public event, with the code for a venue check
  const km = radiusM / 1000;
  const zone = (
    <View style={[styles.inset, styles.zone]}>
      <View style={styles.zoneHead}>
        <Text variant="bodyStrong" style={styles.grow}>{t('Sharing zone')}</Text>
        <Text variant="bodyStrong" tone="link">{t('%1 km', km)}</Text>
      </View>
      <Slider label={t('Sharing zone')} value={km} min={ZONE_KM.min} max={ZONE_KM.max} step={ZONE_KM.step}
        valueText={km === 1 ? t('%1 kilometre', km) : t('%1 kilometres', km)} onChange={(k) => setRadiusM(zoneMetres(k))} />
      <Text variant="small" tone="ink2">
        {publicEvent
          ? t('It shows on Social to people up to 10 km away. They can join from there once they’re this close to the venue.')
          : t('Guests must be this close to the venue to join. Anyone further away waits for you to let them in.')}
      </Text>
    </View>
  );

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
          {/* the zone sits under the switch it belongs to, only while that's on (Audit #2, Issue 8). A public event lets
              anyone with the code in from anywhere, so then it's only about Social; otherwise only the venue check uses it */}
          <SwitchRow title={t('Public event')} detail={t('People nearby can find it on Social')} value={publicEvent} onChange={setPublicEvent} />
          {publicEvent && zone}
          <SwitchRow title={t('Venue check')} detail={t('Guests can join only while they’re at the venue')} value={checkLocation} onChange={setCheckLocation} />
          {!publicEvent && checkLocation && zone}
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
                <VenueSearch query={query} onQuery={setQuery} onChoose={(r) => { setVenue(r); setQuery(r.name); }} />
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
      <Button big icon={signedOut ? 'forward' : 'plus'} title={signedOut ? t('Continue') : kind === 'event' ? t('Create event') : t('Create album')} busy={busy} onPress={submit} />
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
  zone: { gap: space[1], paddingTop: space[1], paddingBottom: space[3] },
  zoneHead: { flexDirection: 'row', alignItems: 'baseline', gap: space[2] },
  grow: { flex: 1 },
  menuNote: { paddingHorizontal: space[3], paddingTop: space[1], paddingBottom: space[2] },
  made: { alignItems: 'stretch', gap: space[3], paddingVertical: space[6] },
  madeIcon: { alignSelf: 'center', width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
