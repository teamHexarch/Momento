import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import type { AlbumSummary } from '@/api';
import { useI18n } from '@/i18n';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { formatDate } from '@/ui/format';
import { Card, Pill } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { AlbumCover, COVER_PAD } from './AlbumCover';
import { guestsOf } from './sections';

type Press = (e: GestureResponderEvent) => void;
type Props = { album: AlbumSummary; onPress: Press; onBookmark: () => void };

const where = (a: AlbumSummary) => a.venue?.address || a.place;

/** "41 photos from 8 guests", and whose it is */
function Foot({ album, narrow }: { album: AlbumSummary; narrow?: boolean }) {
  const { t } = useI18n();
  const guests = guestsOf(album);
  return (
    <View style={narrow ? styles.stack : styles.foot}>
      <Text variant={narrow ? 'caption' : 'small'} tone="ink2" style={styles.count}>{guests ? t('%1 photos from %2 guests', album.photos, guests) : t('%1 photos', album.photos)}</Text>
      {album.role === 'host' ? <Pill text={t('You’re hosting')} /> : !!album.hostName && <Pill text={t('Host: $1', album.hostName)} />}
    </View>
  );
}

/** The one album at the top of the page: a large cover, what it is, and a way in */
export function FeaturedAlbum({ album, onPress, onBookmark }: Props) {
  const { t } = useI18n();
  return (
    <Card onPress={onPress} style={styles.card}>
      <AlbumCover album={album} ratio={16 / 10} onBookmark={onBookmark} />
      <View style={styles.featured}>
        <Text variant="title" numberOfLines={2}>{album.name}</Text>
        <Text variant="small" tone="ink3" numberOfLines={1}>{[formatDate(album.startsAt || album.date), where(album)].filter(Boolean).join(' · ')}</Text>
        <Foot album={album} />
        <Button title={t('Open the album')} onPress={onPress} style={styles.open} />
      </View>
    </Card>
  );
}

/** One album in the grid: its cover over its name, date and counts */
export function AlbumTile({ album, onPress, onBookmark }: Props) {
  return (
    <Card onPress={onPress} style={[styles.card, styles.tile]}>
      <AlbumCover album={album} ratio={1} small onBookmark={onBookmark} />
      <View style={styles.body}>
        <Text variant="heading" numberOfLines={2}>{album.name}</Text>
        <Text variant="caption" tone="ink3" numberOfLines={1}>{formatDate(album.startsAt || album.date)}</Text>
        <Foot album={album} narrow />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: COVER_PAD, paddingBottom: 0 },
  featured: { padding: space[3], paddingBottom: space[4], gap: space[1] },
  open: { marginTop: space[3] },
  foot: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space[2], marginTop: space[1] },
  stack: { gap: 6, marginTop: 4 },
  count: { flexGrow: 1 },
  tile: { flex: 1 },
  body: { paddingHorizontal: 6, paddingTop: space[2], paddingBottom: space[3], gap: 2 },
});
