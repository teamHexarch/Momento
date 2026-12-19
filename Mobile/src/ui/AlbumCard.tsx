import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import type { AlbumSummary } from '@/api';
import { AlbumCover, COVER_PAD } from '@/albums/AlbumCover';
import { guestsOf } from '@/albums/sections';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Card, Pill } from './Layout';
import { Icon } from './Icon';
import { Text } from './Text';
import { formatDate } from './format';

/** One album in a list: its cover set into the glass, as on the Albums page, beside its name, date and counts */
export function AlbumCard({ album, onPress }: { album: AlbumSummary; onPress: (e: GestureResponderEvent) => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const guests = guestsOf(album);
  return (
    <Card onPress={onPress} style={styles.card}>
      <View style={styles.cover}><AlbumCover album={album} ratio={1} bare /></View>
      <View style={styles.body}>
        <View style={styles.pills}>
          {album.live && <Pill text={t('Live now')} tone="tide" />}
          {album.role === 'host' && <Pill text={t('Host')} />}
          {!!album.waiting && <Pill text={t('%1 waiting', album.waiting)} tone="link" />}
          {album.saved && <Icon name="bookmark" size={16} color={c.link} />}
        </View>
        <Text variant="heading" numberOfLines={2}>{album.name}</Text>
        <Text variant="small" tone="ink3" numberOfLines={1}>
          {[formatDate(album.startsAt || album.date), album.venue?.address || album.place].filter(Boolean).join(' · ')}
        </Text>
        <Text variant="small" tone="ink2">{guests ? t('%1 photos from %2 guests', album.photos, guests) : t('%1 photos', album.photos)}</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: COVER_PAD, flexDirection: 'row', alignItems: 'center' },
  cover: { width: 104 },
  body: { flex: 1, paddingHorizontal: space[3], paddingVertical: space[1], gap: 3, justifyContent: 'center' },
  pills: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
});
