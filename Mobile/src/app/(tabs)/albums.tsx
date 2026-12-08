import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api, type AlbumList } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { AlbumCard } from '@/ui/AlbumCard';
import { Button } from '@/ui/Button';
import { Card, Empty, Loading, Screen } from '@/ui/Layout';
import { RequireLogin } from '@/ui/RequireLogin';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { displayCode } from '@/join/code';

type Filter = 'all' | 'hosting' | 'saved';

/** My albums (the site's /albums): what's waiting on you, then every album by year, with filters */
export default function AlbumsTab() {
  return <RequireLogin><Albums /></RequireLogin>;
}

function Albums() {
  const { c } = useTheme();
  const { t } = useI18n();
  const { fail } = useFeedback();
  const [data, setData] = useState<AlbumList | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');

  const load = useCallback(async () => {
    try { setData(await api.albums.list()); } catch (e) { fail(e); }
  }, [fail]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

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
        <Button small icon="plus" title={t('New')} onPress={() => router.push('/create')} />
      </View>

      {!!data.invites?.length && (
        <View style={{ gap: space[2] }}>
          <Text variant="label" tone="ink3">{t('Waiting on you')}</Text>
          {data.invites.map((inv) => (
            <Card key={inv.id} onPress={() => router.push({ pathname: '/join/[code]', params: { code: inv.code, kind: 'album' } })} style={{ gap: 4 }}>
              <Text variant="heading">{inv.name}</Text>
              <Text tone="ink3" variant="small">{t('$1 invited you', inv.by)} · {displayCode(inv.code)}</Text>
            </Card>
          ))}
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space[2] }}>
        {([['all', t('All')], ['hosting', t('Hosting')], ['saved', t('Bookmarked')]] as [Filter, string][]).map(([k, label]) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: filter === k }} onPress={() => setFilter(k)}
            style={[styles.chip, { backgroundColor: filter === k ? c.ink : 'transparent', borderColor: filter === k ? c.ink : c.rule }]}>
            <Text variant="small" style={{ color: filter === k ? c.paper : c.ink2 }}>{label}</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" onPress={() => router.push('/bookmarks')} style={[styles.chip, { borderColor: c.rule }]}>
          <Text variant="small" tone="ink2">{t('Bookmarked photos')}</Text>
        </Pressable>
        {(data.trashCount > 0 || data.hiddenCount > 0) && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/bin')} style={[styles.chip, { borderColor: c.rule }]}>
            <Text variant="small" tone="ink2">{t('Deleted and hidden')}</Text>
          </Pressable>
        )}
      </ScrollView>

      {years.length === 0 ? (
        <Empty icon="albums" title={filter === 'all' ? t('No albums yet') : t('Nothing here yet')}
          detail={filter === 'all' ? t('Scan a host’s QR code to join their album, or start your own.') : undefined}>
          {filter === 'all' && <Button title={t('Scan and join')} icon="scan" onPress={() => router.navigate('/scan')} />}
        </Empty>
      ) : years.map(([year, albums]) => (
        <View key={year} style={{ gap: space[3] }}>
          <Text variant="title" tone="ink2">{year}</Text>
          {albums.map((a) => <AlbumCard key={a.id} album={a} onPress={() => router.push({ pathname: '/album/[id]', params: { id: a.id } })} />)}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
});
