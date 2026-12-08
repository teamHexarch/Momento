import { useCallback, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api, API_BASE, ApiError, type Group, type NearbyEvent } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { space } from '@/theme/tokens';
import { currentLocation, LocationError } from '@/join/location';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Card, Row, Screen, Section } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { NearbySection } from '@/events/NearbySection';

type Invite = { id: string; group: { id: string; name: string }; by?: string; members?: number };

/**
 * Social (the site's page of that name, at /events): friend groups and their invites, your requests waiting on a host, and public
 * events near you (the website's globe scan, as a native map: src/events/).
 */
export default function EventsTab() {
  const { t } = useI18n();
  const { user, config } = useAccount();
  const { toast, fail, ask, confirm, choose } = useFeedback();
  const [groups, setGroups] = useState<Group[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [requests, setRequests] = useState<{ name: string; status: string }[]>([]);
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

      <NearbySection onJoin={joinEvent} />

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
});
