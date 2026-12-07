import { useCallback, useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { api, enc, type AlbumDetail, type AlbumSummary } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { uploadForm } from '@/files/upload';
import { Button } from '@/ui/Button';
import { Loading, Row, Screen, Section, SwitchRow, TopBar } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { formatDate, formatDateTime, timeAgo } from '@/ui/format';
import { isoDay, pick, pickDateTime } from '@/ui/pickers';

/** Album settings, for the host (the site's settings sheet): details, cover, who gets in, waiting guests, games */
export default function AlbumSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const { t } = useI18n();
  const { toast, fail, ask, confirm } = useFeedback();
  const [album, setAlbum] = useState<AlbumDetail | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.albums.page(id, { limit: 1 }).then((p) => setAlbum(p.album)).catch(fail), [id, fail]);
  useEffect(() => { load(); }, [load]);
  if (!album) return <View style={{ flex: 1, backgroundColor: c.paper }}><TopBar onBack={() => router.back()} /><Loading /></View>;

  const event = !!album.startsAt;
  const patch = async (b: Record<string, unknown>) => {
    try { const r = await api.albums.update(id, b); setAlbum((cur) => ({ ...(cur as AlbumDetail), ...r.album })); } catch (e) { fail(e); load(); }
  };
  const policy = async (b: { joiningOpen?: boolean; locationRequired?: boolean; joinDeadline?: string | null }) => {
    setAlbum({ ...album, ...b });
    try { await api.events.policy(id, b); } catch (e) { fail(e); load(); }
  };

  const cover = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [16, 9], quality: 0.9 });
    if (res.canceled) return;
    setBusy(true);
    try {
      const r = await uploadForm<{ album: AlbumSummary }>(`/api/albums/${enc(id)}/cover`, res.assets[0].uri, 'cover', res.assets[0].mimeType || 'image/jpeg', 'PUT');
      setAlbum({ ...album, ...r.album });
      toast(t('Cover saved'));
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const waiting = (album.requests ?? []).filter((r) => r.status === 'pending');

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <TopBar title={t('Album settings')} onBack={() => router.back()} />
      <Screen>
        {waiting.length > 0 && (
          <Section title={t('Waiting to join')}>
            {waiting.map((r) => (
              <Row key={r.user} icon="profile" title={r.name} detail={timeAgo(r.at)} right={
                <View style={{ flexDirection: 'row', gap: space[2] }}>
                  <Button small title={t('Let in')} onPress={async () => { try { await api.events.answerRequest(id, r.user, true); load(); } catch (e) { fail(e); } }} />
                  <Button small kind="glass" title={t('Decline')} onPress={async () => { try { await api.events.answerRequest(id, r.user, false); load(); } catch (e) { fail(e); } }} />
                </View>
              } />
            ))}
          </Section>
        )}

        <Section title={t('Details')}>
          <Row title={t('Name')} detail={album.name} onPress={async () => {
            const name = await ask({ title: t('Album name'), initial: album.name, ok: t('Save') });
            if (name) patch({ name, date: album.date, place: album.place ?? '' });
          }} />
          {!event && <Row title={t('Date')} detail={formatDate(album.date)} onPress={async () => {
            const d = await pick(new Date(album.date), 'date');
            if (d) patch({ name: album.name, date: isoDay(d), place: album.place ?? '' });
          }} />}
          <Row title={t('Place')} detail={album.place || t('Not set')} onPress={async () => {
            const place = await ask({ title: t('Place'), initial: album.place ?? '', ok: t('Save'), validate: () => null });
            if (place !== null) patch({ name: album.name, date: album.date, place });
          }} />
          {event && <Row title={t('Starts')} detail={formatDateTime(album.startsAt)} />}
          {event && <Row title={t('Ends')} detail={formatDateTime(album.endsAt)} />}
        </Section>

        <Section title={t('Cover')}>
          <View style={{ padding: space[4], gap: space[3] }}>
            {album.cover ? <Image source={{ uri: album.cover }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.row }} /> : <Text tone="ink3">{t('The album’s most loved photo is its cover until you choose one.')}</Text>}
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              <Button small kind="glass" icon="image" title={t('Choose a cover')} busy={busy} onPress={cover} />
              {album.hasHostCover && <Button small kind="plain" title={t('Use the photos instead')} onPress={async () => {
                try { const r = await api.albums.removeCover(id); setAlbum({ ...album, ...r.album }); } catch (e) { fail(e); }
              }} />}
            </View>
          </View>
          {album.hasHostCover && <SwitchRow title={t('Keep my cover')} detail={t('Otherwise the most loved photo takes over once the event starts')} value={!!album.keepHostCover} onChange={(v) => patch({ keepHostCover: v })} />}
        </Section>

        <Section title={t('Who gets in')}>
          <SwitchRow title={t('Joining open')} detail={t('Turn off to stop new guests (they can still ask you)')} value={album.joiningOpen !== false} onChange={(v) => policy({ joiningOpen: v })} />
          {event && <SwitchRow title={t('Venue check')} detail={t('Guests can join only while they’re at the venue')} value={album.locationRequired !== false} onChange={(v) => policy({ locationRequired: v })} />}
          <Row title={t('Join deadline')} detail={album.joinDeadline ? formatDateTime(album.joinDeadline) : t('None')} onPress={async () => {
            const d = await pickDateTime(album.joinDeadline ? new Date(album.joinDeadline) : new Date(Date.now() + 86400000), new Date());
            if (d) policy({ joinDeadline: d.toISOString() });
          }} />
          {!!album.joinDeadline && <Row title={t('Remove the deadline')} onPress={() => policy({ joinDeadline: null })} />}
        </Section>

        <Section title={t('Guests')}>
          {event && <SwitchRow title={t('Games')} value={album.games !== false} onChange={(v) => patch({ games: v })} />}
          <SwitchRow title={t('Comments')} value={album.allowComments !== false} onChange={(v) => patch({ allowComments: v })} />
          <Row icon="bell" title={t('Remind guests to add photos')} onPress={async () => {
            if (!(await confirm({ title: t('Send a reminder?'), body: t('Guests who haven’t added photos get a nudge.'), ok: t('Send') }))) return;
            try { await api.albums.remind(id); toast(t('Reminder sent')); } catch (e) { fail(e); }
          }} />
        </Section>
      </Screen>
    </View>
  );
}
