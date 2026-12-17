import { Image, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import type { AlbumSummary } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Card, Pill } from './Layout';
import { Icon } from './Icon';
import { Text } from './Text';
import { formatDate } from './format';
import { imageUri } from './imageUri';
import { Polaroid } from './Polaroid';

/** One album in a list: its cover (the host's picture or its best photo), name, date and counts */
export function AlbumCard({ album, onPress }: { album: AlbumSummary; onPress: (e: GestureResponderEvent) => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const cover = imageUri(album.cover) ?? imageUri(album.pics?.[0]);
  return (
    <Card onPress={onPress} style={styles.card}>
      {/* the cover as a print laid on the glass, as the website's home page shows photos */}
      <View style={styles.cover}>
        <Polaroid size={80} seed={album.id}>
          {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <Icon name="image" size={28} color={c.ink3} />}
        </Polaroid>
      </View>
      <View style={styles.body}>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {album.live && <Pill text={t('Live now')} tone="tide" />}
          {album.role === 'host' && <Pill text={t('Host')} />}
          {!!album.waiting && <Pill text={t('%1 waiting', album.waiting)} tone="link" />}
          {album.saved && <Icon name="bookmark" size={16} color={c.link} />}
        </View>
        <Text variant="heading" numberOfLines={2}>{album.name}</Text>
        <Text variant="small" tone="ink3" numberOfLines={1}>
          {[formatDate(album.startsAt || album.date), album.venue?.address || album.place].filter(Boolean).join(' · ')}
        </Text>
        <Text variant="small" tone="ink2">{t('%1 photos', album.photos)} · {t('%1 guests', album.guests)}</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 0, flexDirection: 'row' },
  cover: { paddingStart: space[4], paddingVertical: space[4], alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, padding: space[4], gap: 3, justifyContent: 'center' },
});
