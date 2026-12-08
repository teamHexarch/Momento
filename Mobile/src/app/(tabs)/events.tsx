import { useCallback, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api, API_BASE, ApiError, type Group, type NearbyEvent } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { currentLocation, LocationError } from '@/join/location';
import { AlbumCard } from '@/ui/AlbumCard';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Card, Empty, Row, Screen, Section } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';

type Invite = { id: string; group: { id: string; name: string }; by?: string; members?: number };
const RADII = [1000, 5000, 10000];

/**
 * Social (the site's page of that name, at /events): friend groups and their invites, your requests waiting on a host, and public
 * events near you (a list by distance; the website's 3D globe needs a map key the app doesn't have yet).
 */
export default function EventsTab() {
  const { c } = useTheme();
  const { t } = useI18n();
  const { user, config } = useAccount();
  const { toast, fail, ask, confirm, choose } = useFeedback();
  const [groups, setGroups] = useState<Group[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [requests, setRequests] = useState<{ name: string; status: string }[]>([]);
  const [events, setEvents] = useState<NearbyEvent[] | null>(null);
  const [radiusM, setRadiusM] = useState(5000);
  const [looking, setLooking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const groupsOn = config?.features?.groups !== false;
  const signedIn = !!user && user.emailVerified !== false;

  const load = useCallback(async () => {
    if (!signedIn) return;
    await Promise.all([
      groupsOn ? api.groups.list().then((r) => { setGroups(r.groups); setInvites((r.invites ?? []) as Invite[]); }).catch(() => {}) : null,
      api.events.requests().then((r) => setRequests(r.requests.filter((x) => x.status === 'pending'))).catch(() => {}),
    ]);
  }, [signedIn, groupsOn]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const findNearby = async (r = radiusM) => {
    setLooking(true);
    try {
      const at = await currentLocation();
      const res = await api.events.nearby(at.lat, at.lng, r);
      setEvents(res.events);
    } catch (e) {
      if (e instanceof LocationError) toast(e.message, undefined, { danger: true });
      else fail(e);
    } finally { setLooking(false); }
  };

  const joinEvent = async (ev: NearbyEvent) => {
    if (!user) { router.push('/login'); return; }
    if (ev.joined) { router.push({ pathname: '/album/[id]', params: { id: ev.id } }); return; }
    try {
      // A public event found here is joined only from its venue (the server checks the phone's location)
      const r = await api.events.join(ev.id, await currentLocation());
      if (r.pending) toast(t('Asked the host'), t('You’ll get a notification when they let you in.'));
      else router.push({ pathname: '/album/[id]', params: { id: ev.id } });
    } catch (e) {
      if (e instanceof LocationError) toast(e.message, undefined, { danger: true });
      else if (e instanceof ApiError && e.status === 403) toast(t('You need to be at the venue to join'), e.message, { danger: true });
      else fail(e);
    }
  };

  const newGroup = async () => {
    const name = await ask({ title: t('New friend group'), body: t('Albums you share with a group open for everyone in it.'), placeholder: t('Group name'), ok: t('Create') });
    if (!name) return;
    try { await api.groups.create(name); load(); } catch (e) { fail(e); }
  };

  const groupMenu = async (g: Group) => {
    const act = await choose<'invite' | 'rename' | 'leave' | 'delete'>({ title: g.name, body: g.members.map((m) => m.name).join(', '), choices: [
      { value: 'invite', label: t('Invite people') },
      ...(g.role === 'owner' ? [{ value: 'rename' as const, label: t('Rename') }, { value: 'delete' as const, label: t('Delete group'), danger: true }]
        : [{ value: 'leave' as const, label: t('Leave group'), danger: true }]),
    ] });
    try {
      if (act === 'invite') {
        const { url, code } = await api.groups.inviteLink(g.id);
        const link = url || (code ? `${API_BASE}/s/${code}` : '');
        if (link) await Share.share({ message: t('Join $1 on Momento: $2', g.name, link) });
      }
      if (act === 'rename') { const name = await ask({ title: t('Rename group'), initial: g.name, ok: t('Save') }); if (name) { await api.groups.rename(g.id, name); load(); } }
      if (act === 'leave' && await confirm({ title: t('Leave $1?', g.name), ok: t('Leave'), danger: true })) { await api.groups.leave(g.id); load(); }
      if (act === 'delete' && await confirm({ title: t('Delete $1?', g.name), body: t('Its albums stay, but the group is gone for everyone.'), ok: t('Delete'), danger: true })) { await api.groups.remove(g.id); load(); }
    } catch (e) { fail(e); }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }}>
      <Text variant="display">{t('Social')}</Text>

      {(invites.length > 0 || requests.length > 0) && (
        <Section title={t('Needs you')}>
          {invites.map((inv) => (
            <Row key={inv.id} icon="users" title={inv.group.name} detail={inv.by ? t('$1 invited you', inv.by) : undefined} right={
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                <Button small title={t('Join')} onPress={async () => { try { await api.groups.acceptInvite(inv.id); load(); } catch (e) { fail(e); } }} />
                <Button small kind="glass" title={t('No')} onPress={async () => { try { await api.groups.declineInvite(inv.id); load(); } catch (e) { fail(e); } }} />
              </View>
            } />
          ))}
          {requests.map((r) => <Row key={r.name} icon="lock" title={r.name} detail={t('Waiting for the host to let you in')} />)}
        </Section>
      )}

      <View style={{ gap: space[3] }}>
        <View style={styles.head}>
          <Text variant="title">{t('Events near you')}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          {RADII.map((r) => (
            <Pressable key={r} accessibilityRole="radio" accessibilityState={{ selected: radiusM === r }}
              onPress={() => { setRadiusM(r); if (events) findNearby(r); }}
              style={[styles.chip, { backgroundColor: radiusM === r ? c.ink : 'transparent', borderColor: radiusM === r ? c.ink : c.rule }]}>
              <Text variant="small" style={{ color: radiusM === r ? c.paper : c.ink2 }}>{t('%1 km', r / 1000)}</Text>
            </Pressable>
          ))}
        </View>
        {events === null ? (
          <Card style={{ gap: space[3], alignItems: 'center' }}>
            <Text tone="ink2" style={{ textAlign: 'center' }}>{t('See public events happening around you, and join from the venue.')}</Text>
            <Button icon="location" title={t('Use my location')} busy={looking} onPress={() => findNearby()} />
          </Card>
        ) : events.length === 0 ? (
          <Empty icon="location" title={t('No public events nearby')} detail={t('Try a wider distance, or check back later.')} />
        ) : events.map((ev) => (
          <View key={ev.id} style={{ gap: space[1] }}>
            <AlbumCard album={{ ...ev, role: 'public', saved: false, mine: 0 }} onPress={() => joinEvent(ev)} />
            <Text variant="caption" tone="ink3" style={{ marginLeft: space[3] }}>
              {ev.distanceM !== undefined && ev.distanceM < 30 ? t('You’re here') : t('%1 km away', ((ev.distanceM ?? 0) / 1000).toFixed(1))}
              {ev.joined ? ` · ${t('Joined')}` : ''}
            </Text>
          </View>
        ))}
      </View>

      {groupsOn && signedIn && (
        <View style={{ gap: space[3] }}>
          <View style={styles.head}>
            <Text variant="title">{t('Friend groups')}</Text>
            <Button small icon="plus" title={t('New')} onPress={newGroup} />
          </View>
          {groups.length === 0 ? (
            <Text tone="ink3">{t('Make a group for the people you share with often. Albums you share with it open for everyone in it.')}</Text>
          ) : groups.map((g) => (
            <Card key={g.id} onPress={() => groupMenu(g)} style={{ gap: space[2] }}>
              <Text variant="heading">{g.name}</Text>
              <View style={{ flexDirection: 'row', gap: -8 }}>
                {g.members.slice(0, 6).map((m) => <Avatar key={m.id} name={m.name} uri={m.avatarUrl} size={30} />)}
              </View>
              <Text variant="small" tone="ink3">{t('%1 members', g.members.length)}{g.role === 'owner' ? ` · ${t('You started it')}` : ''}</Text>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
});
