import { useCallback, useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api, ApiError, type AlbumPreview } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { COVER_PAD } from '@/albums/AlbumCover';
import { displayCode, normaliseCode } from '@/join/code';
import { takeFound } from '@/join/lookup';
import { currentLocation, LocationError } from '@/join/location';
import { store } from '@/store';
import { Button } from '@/ui/Button';
import { Card, Empty, Loading, Pill, Screen, TopBar } from '@/ui/Layout';
import { facts } from '@/ui/facts';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { formatDate } from '@/ui/format';
import { imageUri } from '@/ui/imageUri';

type GroupPreview = { name?: string; memberCount?: number; ownerName?: string; [k: string]: unknown };

/**
 * After a scan or a typed code (also momento://join/CODE): what the album is, then Join. Signed out, it shows the
 * preview and asks them to log in first (the code is kept and the join carries on afterwards).
 * Joining follows the server's rules (eventAdmission.js): a venue check asks for the phone's location, and a
 * closed or checked event sends the host a request to approve.
 */
export default function JoinScreen() {
  const params = useLocalSearchParams<{ code: string; kind?: 'album' | 'group' | 'share' }>();
  const code = normaliseCode(params.code ?? '');
  const { c } = useTheme();
  const { t } = useI18n();
  const { user } = useAccount();
  const { toast, fail } = useFeedback();
  const [album, setAlbum] = useState<AlbumPreview | null>(() => takeFound<AlbumPreview>(code));
  const [group, setGroup] = useState<GroupPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);

  const here = !!album;
  useEffect(() => {
    // Home has looked it up already
    if (here) return;
    let off = false;
    (async () => {
      try {
        if (params.kind !== 'group') {
          try { const p = await api.albums.preview(code); if (!off) setAlbum(p); return; }
          catch (e) { if (!(e instanceof ApiError && (e.status === 404 || e.status === 400)) || params.kind === 'album') throw e; }
        }
        const g = await api.groups.preview(code);
        if (!off) setGroup(g.group);
      } catch (e) {
        if (!off) setError(e instanceof Error ? e.message : t('Something went wrong'));
      }
    })();
    return () => { off = true; };
  }, [code, params.kind, t]); // eslint-disable-line react-hooks/exhaustive-deps -- `here` only as the page opens

  const needLogin = () => {
    store.set('pending-join', JSON.stringify({ code, kind: group ? 'group' : 'album' }));
    router.push('/login');
  };

  const joinAlbum = useCallback(async () => {
    if (!user) { needLogin(); return; }
    setBusy(true);
    try {
      let result;
      try {
        result = await api.albums.join(code);
      } catch (e) {
        if (!(e instanceof ApiError && e.code === 'check-location')) throw e;
        toast(t('Checking you’re at the event…'));
        result = await api.albums.join(code, await currentLocation());
      }
      if (result.pending) { setWaiting(true); return; }
      if (result.album) {
        toast(result.already ? t('You’re already in this album') : t('You’re in!'), result.album.name);
        router.replace({ pathname: '/album/[id]', params: { id: result.album.id } });
      }
    } catch (e) {
      if (e instanceof LocationError) toast(t('Location needed'), e.message, { danger: true });
      else fail(e);
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, code]);

  const joinGroup = async () => {
    if (!user) { needLogin(); return; }
    setBusy(true);
    try {
      const { group: g } = await api.groups.join(code);
      toast(t('You joined $1', g.name));
      router.replace('/events');
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (error) {
    return (
      <View style={{ flex: 1 }}>
        <TopBar title={displayCode(code)} onBack={back} />
        <Empty icon="qr" title={t('That code didn’t work')} detail={error}>
          <Button title={t('Try another code')} kind="glass" onPress={back} />
        </Empty>
      </View>
    );
  }
  if (!album && !group) return <View style={{ flex: 1 }}><TopBar onBack={back} /><Loading /></View>;

  if (group) {
    return (
      <View style={{ flex: 1 }}>
        <TopBar title={t('Group invite')} onBack={back} />
        <Screen>
          <Card style={{ gap: space[3] }}>
            <Text variant="label" tone="ink3">{t('Friend group')}</Text>
            <Text variant="title">{group.name}</Text>
            {!!group.ownerName && <Text tone="ink2">{t('Started by $1', group.ownerName)}</Text>}
            {group.memberCount !== undefined && <Text tone="ink3">{t('%1 members', group.memberCount)}</Text>}
          </Card>
          <Button big title={user ? t('Join the group') : t('Log in to join')} busy={busy} onPress={joinGroup} />
        </Screen>
      </View>
    );
  }

  const a = album!.album;
  const j = a.joining;
  return (
    <View style={{ flex: 1 }}>
      <TopBar title={displayCode(a.code || code)} onBack={back} />
      <Screen>
        <Card style={{ padding: COVER_PAD }}>
          {imageUri(a.cover, 'full') ? (
            <Image source={{ uri: imageUri(a.cover, 'full') }} style={styles.cover} accessibilityIgnoresInvertColors />
          ) : (
            <View style={[styles.cover, { backgroundColor: c.paper2 }]} />
          )}
          <View style={{ padding: space[4] - COVER_PAD, paddingTop: space[4], gap: space[2] }}>
            <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
              {a.live && <Pill text={t('Live now')} tone="tide" />}
              {a.status === 'upcoming' && <Pill text={t('Coming up')} />}
              {a.status === 'closed' && <Pill text={t('Closed to new photos')} />}
            </View>
            <Text variant="title">{a.name}</Text>
            <Text tone="ink2">{facts([formatDate(a.startsAt || a.date), a.venue?.address || a.place])}</Text>
            <Text tone="ink3">{t('Hosted by $1', a.hostName)}{'\n'}{facts([t('%1 photos', a.photos), t('%1 guests', a.guests)])}</Text>
          </View>
        </Card>

        {album!.member ? (
          <Button big title={t('Open the album')} busy={busy} onPress={joinAlbum} />
        ) : waiting ? (
          <Card style={{ gap: space[2] }}>
            <Text variant="heading">{t('Waiting for the host')}</Text>
            <Text tone="ink2">{t('We’ve asked $1 to let you in. You’ll get a notification when they do.', a.hostName)}</Text>
          </Card>
        ) : (
          <View style={{ gap: space[3] }}>
            {j.needsLocation && <Text tone="ink2" variant="small">{t('This event checks you’re at the venue: Momento will ask for your location once.')}</Text>}
            {j.approval && <Text tone="ink2" variant="small">{t('Joining is closed. You can ask the host to let you in.')}</Text>}
            <Button big busy={busy}
              title={!user ? t('Log in to join') : j.approval ? t('Ask to join') : t('Join the album')}
              onPress={joinAlbum} />
            {!user && <Button kind="glass" title={t('Create an account')} onPress={() => { store.set('pending-join', JSON.stringify({ code, kind: 'album' })); router.push('/signup'); }} />}
          </View>
        )}
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.card - COVER_PAD },
});
