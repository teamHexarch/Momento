import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api, type AlbumList } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { space } from '@/theme/tokens';
import { AlbumCard } from '@/ui/AlbumCard';
import { Button } from '@/ui/Button';
import { Card, Empty, Loading, Screen } from '@/ui/Layout';
import { RequireLogin } from '@/ui/RequireLogin';
import { Text } from '@/ui/Text';
import { Segmented } from '@/ui/Segmented';
import { useFeedback } from '@/ui/Feedback';
import { displayCode } from '@/join/code';
import { go } from '@/ui/bubble';

type Filter = 'all' | 'hosting' | 'saved';

/** My albums (the site's /albums): what's waiting on you, then every album by year, with filters */
export default function AlbumsTab() {
  return <RequireLogin><Albums /></RequireLogin>;
}

function Albums() {
  const { t } = useI18n();
  const { fail } = useFeedback();
  const [data, setData] = useState<AlbumList | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');

  const load = useCallback(async () => {
    try { setData(await api.albums.list()); } catch (e) { fail(e); }
  }, [fail]);
  // and again after switching account, when this page may already be the one in front
  const { user } = useAccount();
  useFocusEffect(useCallback(() => { load(); }, [load, user?.id])); // eslint-disable-line react-hooks/exhaustive-deps

  const years = useMemo(() => {
    const list = (data?.albums ?? []).filter((a) => filter === 'all' || (filter === 'hosting' ? a.role === 'host' : a.saved));
    const by = new Map<string, typeof list>();
    for (const a of list) {
      const y = String(new Date(a.startsAt || a.date).getFullYear() || '');
      by.set(y, [...(by.get(y) ?? []), a]);
    }
    return [...by.entries()].sort((x, y) => Number(y[0]) - Number(x[0]));
  }, [data, filter]);

  if (!data) return <Loading />;
  return (
    <Screen refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }}>
      <View style={styles.head}>
        <Text variant="display">{t('My albums')}</Text>
        <Button small icon="plus" title={t('New')} onPress={(e) => go('/create', e)} />
      </View>

      {!!data.invites?.length && (
        <View style={{ gap: space[2] }}>
          <Text variant="label" tone="ink3">{t('Waiting on you')}</Text>
          {data.invites.map((inv) => (
            <Card key={inv.id} onPress={(e) => go({ pathname: '/join/[code]', params: { code: inv.code, kind: 'album' } }, e)} style={{ gap: 4 }}>
              <Text variant="heading">{inv.name}</Text>
              <Text tone="ink3" variant="small">{t('$1 invited you', inv.by)} · {displayCode(inv.code)}</Text>
            </Card>
          ))}
        </View>
      )}

      <Segmented<Filter>
        label={t('My albums')} value={filter} onChange={setFilter}
        options={[{ value: 'all', label: t('All') }, { value: 'hosting', label: t('Hosting') }, { value: 'saved', label: t('Bookmarked') }]}
      />
      {/* three places of their own, each a tap away (Audit #2 Issue 9): the photos you bookmarked, then the bin's two lists */}
      <View style={styles.links}>
        <Button small kind="glass" icon="bookmark" title={t('Saved')} onPress={(e) => go('/bookmarks', e)} />
        <Button small kind="glass" icon="trash" title={t('Deleted')} onPress={(e) => go({ pathname: '/bin', params: { tab: 'deleted' } }, e)} />
        <Button small kind="glass" icon="eyeOff" title={t('Hidden')} onPress={(e) => go({ pathname: '/bin', params: { tab: 'hidden' } }, e)} />
      </View>

      {years.length === 0 ? (
        <Empty icon="albums" title={filter === 'all' ? t('No albums yet') : t('Nothing here yet')}
          detail={filter === 'all' ? t('Scan a host’s QR code to join their album, or start your own.') : undefined}>
          {filter === 'all' && <Button title={t('Scan and join')} icon="scan" onPress={() => router.navigate('/scan')} />}
        </Empty>
      ) : years.map(([year, albums]) => (
        <View key={year} style={{ gap: space[3] }}>
          <Text variant="title" tone="ink2">{year}</Text>
          {albums.map((a) => <AlbumCard key={a.id} album={a} onPress={(e) => go({ pathname: '/album/[id]', params: { id: a.id } }, e)} />)}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
