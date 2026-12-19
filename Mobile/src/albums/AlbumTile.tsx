import { Image, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import type { AlbumSummary } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { formatDate } from '@/ui/format';
import { Icon } from '@/ui/Icon';
import { imageUri } from '@/ui/imageUri';
import { Card, Pill } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { liveEvent, type Why } from './sections';

type Press = (e: GestureResponderEvent) => void;

/** An album's cover, edge to edge: the host's picture or its best photo */
function Cover({ album, ratio, icon }: { album: AlbumSummary; ratio: number; icon: number }) {
  const { c } = useTheme();
  const cover = imageUri(album.cover) ?? imageUri(album.pics?.[0]);
  return (
    <View style={[styles.cover, { aspectRatio: ratio, backgroundColor: c.paper2 }]}>
      {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <Icon name="image" size={icon} color={c.ink3} />}
    </View>
  );
}

const where = (a: AlbumSummary) => a.venue?.address || a.place;

/** The one album at the top of the page: a large cover, what it is, and a way in */
export function FeaturedAlbum({ album, why, onPress }: { album: AlbumSummary; why: Why; onPress: Press }) {
  const { t } = useI18n();
  return (
    <Card onPress={onPress} style={styles.card}>
      <Cover album={album} ratio={16 / 9} icon={36} />
      <View style={styles.featured}>
        <View style={styles.pills}>
          <Pill text={why === 'live' ? t('Live now') : why === 'next' ? t('Coming up') : t('Latest')} tone={why === 'live' ? 'tide' : 'ink2'} />
          {album.role === 'host' && <Pill text={t('Host')} />}
        </View>
        <Text variant="title" numberOfLines={2}>{album.name}</Text>
        <Text variant="small" tone="ink3" numberOfLines={1}>{[formatDate(album.startsAt || album.date), where(album)].filter(Boolean).join(' · ')}</Text>
        <Text variant="small" tone="ink2">{t('%1 photos', album.photos)} · {t('%1 guests', album.guests)}</Text>
        <Button title={t('Open the album')} onPress={onPress} style={styles.open} />
      </View>
    </Card>
  );
}

/** One album in the grid: its cover over its name, date and counts */
export function AlbumTile({ album, onPress }: { album: AlbumSummary; onPress: Press }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <Card onPress={onPress} style={[styles.card, styles.tile]}>
      <Cover album={album} ratio={4 / 3} icon={26} />
      <View style={styles.body}>
        <View style={styles.nameRow}>
          <Text variant="heading" numberOfLines={2} style={styles.name}>{album.name}</Text>
          {album.saved && <Icon name="bookmark" size={16} color={c.link} />}
        </View>
        <Text variant="caption" tone="ink3" numberOfLines={1}>{formatDate(album.startsAt || album.date)}</Text>
        <Text variant="caption" tone="ink2" numberOfLines={1}>{t('%1 photos', album.photos)}</Text>
        {(liveEvent(album) || album.role === 'host') && (
          <View style={styles.pills}>
            {liveEvent(album) && <Pill text={t('Live now')} tone="tide" />}
            {album.role === 'host' && <Pill text={t('Host')} />}
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 0 },
  // the card's rim is drawn under what's in it, so the cover keeps its own round corners
  cover: { width: '100%', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  featured: { padding: space[4], gap: space[1] },
  open: { marginTop: space[2] },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  tile: { flex: 1 },
  body: { padding: space[3], gap: 2 },
  nameRow: { flexDirection: 'row', gap: 4, alignItems: 'flex-start' },
  name: { flex: 1 },
});
