import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api, type AlbumList, type AlbumSummary } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { displayCode } from '@/join/code';
import { space } from '@/theme/tokens';
import { go } from '@/ui/bubble';
import { Button, IconButton } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Card, Divider, ICON_ROW, Empty, Field, Loading, Row, Screen } from '@/ui/Layout';
import { Menu } from '@/ui/Menu';
import { Segmented } from '@/ui/Segmented';
import { facts } from '@/ui/facts';
import { Text } from '@/ui/Text';
import { AlbumTile, FeaturedAlbum } from './AlbumTile';
import { asking } from './waiting';
import { byYear, featured, matches, type Filter } from './sections';

/** two tiles side by side on a phone, more on a wide screen */
const TILE = 170;

/**
 * My albums, in the website's order (Client/src/components/albums/AlbumsPage.tsx): the title and what you can start,
 * the album that matters now, what's waiting on you, then every album by year under its filters and search.
 */
export function AlbumsScreen() {
  const { t } = useI18n();
  const { fail } = useFeedback();
  const { width } = useWindowDimensions();
  const [data, setData] = useState<AlbumList | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try { setData(await api.albums.list()); } catch (e) { fail(e); }
  }, [fail]);
  // and again after switching account, when this page may already be the one in front
  const { user } = useAccount();
  useFocusEffect(useCallback(() => { load(); }, [load, user?.id])); // eslint-disable-line react-hooks/exhaustive-deps

  const all = useMemo(() => data?.albums ?? [], [data]);
  const lead = useMemo(() => featured(all, Date.now()), [all]);
  const years = useMemo(() => byYear(all.filter((a) => matches(a, filter, query))), [all, filter, query]);

  // shown at once, and put back if the server says no
  const bookmark = (album: AlbumSummary) => async () => {
    const put = (saved: boolean) => setData((d) => d && { ...d, albums: d.albums.map((a) => (a.id === album.id ? { ...a, saved } : a)) });
    put(!album.saved);
    try { put((await api.albums.save(album.id, !album.saved)).saved); } catch (e) { put(album.saved); fail(e); }
  };

  if (!data) return <Loading />;
  const open = (id: string) => (e: Parameters<typeof go>[1]) => go({ pathname: '/album/[id]', params: { id } }, e);
  const invites = data.invites ?? [];
  const asked = all.filter((a) => asking(a) > 0);
  const live = all.filter((a) => a.live).length;
  const columns = Math.max(2, Math.floor(width / TILE));
  // while searching, what's above the search steps aside, so what's found is in sight over the keyboard
  const searching = !!query.trim();

  return (
    <Screen refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }}>
      <View style={styles.head}>
        <Text variant="display" accessibilityRole="header">{t('My albums')}</Text>
        {!!all.length && (
          <Text tone="ink2">{facts([t('%1 albums', all.length), live ? t('%1 live', live) : ''])}</Text>
        )}
        <View style={styles.actions}>
          <Button icon="plus" title={t('New album')} onPress={(e) => go({ pathname: '/create', params: { kind: 'album' } }, e)} style={styles.action} />
          <Button kind="glass" icon="scan" title={t('Join an album')} onPress={() => router.navigate('/scan')} style={styles.action} />
        </View>
      </View>

      {lead && !searching && <FeaturedAlbum album={lead.album} onPress={open(lead.album.id)} onBookmark={bookmark(lead.album)} />}

      {!searching && (!!invites.length || !!asked.length) && (
        <View style={styles.part}>
          <Text variant="label" tone="ink3" accessibilityRole="header">{t('Waiting on you')}</Text>
          <Card style={styles.rows}>
            {invites.map((inv, i) => (
              <View key={inv.id}>
                {i > 0 && <Divider after={ICON_ROW} />}
                <Row icon="mail" title={inv.name} detail={`${t('$1 invited you', inv.by)} · ${displayCode(inv.code)}`}
                  onPress={(e) => go({ pathname: '/join/[code]', params: { code: inv.code, kind: 'album' } }, e)} />
              </View>
            ))}
            {asked.map((a, i) => (
              <View key={a.id}>
                {(i > 0 || !!invites.length) && <Divider after={ICON_ROW} />}
                <Row icon="userPlus" title={a.name} detail={t('%1 waiting', asking(a))}
                  // where they are answered
                  onPress={(e) => go({ pathname: '/album-settings/[id]', params: { id: a.id } }, e)} />
              </View>
            ))}
          </Card>
        </View>
      )}

      <View style={styles.part}>
        <Segmented<Filter>
          label={t('My albums')} value={filter} onChange={setFilter} hug style={styles.filters}
          options={[{ value: 'all', label: t('All') }, { value: 'hosting', label: t('Hosting') }, { value: 'joined', label: t('Joined') }, { value: 'saved', label: t('Bookmarked') }]}
        />
        <View style={styles.tools}>
          <View style={styles.search}>
            <Field accessibilityLabel={t('Find an album or place')} placeholder={t('Find an album or place')} value={query} onChangeText={setQuery}
              autoCorrect={false} returnKeyType="search"
              right={query ? <IconButton name="close" label={t('Clear search')} size={18} onPress={() => setQuery('')} /> : undefined} />
          </View>
          {/* the places of their own (Audit #2 Issue 9): the photos you bookmarked, then the bin's two lists */}
          <IconButton name="bookmark" label={t('Saved')} bare={false} onPress={(e) => go('/bookmarks', e)} />
          <Menu
            label={t('Bin')}
            items={[
              { icon: 'trash', label: t('Deleted'), onPress: () => go({ pathname: '/bin', params: { tab: 'deleted' } }) },
              { icon: 'eyeOff', label: t('Hidden'), onPress: () => go({ pathname: '/bin', params: { tab: 'hidden' } }) },
            ]}
            trigger={(show) => <IconButton name="trash" label={t('Bin')} bare={false} onPress={show} />}
          />
        </View>
      </View>

      {!years.length ? (
        all.length ? (
          <Empty icon="search" title={searching ? t('No albums match') : t('Nothing here yet')} detail={searching ? t('Try another name or place, or clear the search.') : undefined} />
        ) : (
          <Empty icon="albums" title={t('No albums yet')} detail={t('Scan a host’s QR code to join their album, or start your own.')}>
            <Button title={t('Scan and join')} icon="scan" onPress={() => router.navigate('/scan')} />
          </Empty>
        )
      ) : years.map(([year, albums]) => (
        <View key={year} style={styles.part}>
          <Text variant="title" tone="ink2" accessibilityRole="header">{year} <Text variant="small" tone="ink3">{albums.length}</Text></Text>
          {Array.from({ length: Math.ceil(albums.length / columns) }, (_, row) => (
            <View key={row} style={styles.gridRow}>
              {Array.from({ length: columns }, (_, i) => {
                const a = albums[row * columns + i];
                // an empty place keeps the last row's tiles the width of the others
                return a ? <AlbumTile key={a.id} album={a} onPress={open(a.id)} onBookmark={bookmark(a)} /> : <View key={i} style={styles.blank} />;
              })}
            </View>
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space[1] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3], marginTop: space[2] },
  action: { flexGrow: 1 },
  part: { gap: space[3] },
  filters: { alignSelf: 'stretch' },
  rows: { paddingHorizontal: 0, paddingVertical: space[1] },
  tools: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  search: { flex: 1 },
  gridRow: { flexDirection: 'row', gap: space[3], alignItems: 'stretch' },
  blank: { flex: 1 },
});
