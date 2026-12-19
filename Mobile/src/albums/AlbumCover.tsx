import { Image, Pressable, StyleSheet, View } from 'react-native';
import type { AlbumSummary } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { ON_PHOTO, PhotoTag } from '@/ui/Chip';
import { tick } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { imageUri } from '@/ui/imageUri';
import { isEvent } from './sections';

/** the glass left round the cover, and the cover's corners inside the card's 28 (the website's) */
export const COVER_PAD = space[2];
const CORNER = 21;

/**
 * An album's cover set into its card's glass, as on the website: rounded, with a lit edge over the photo, where the album
 * is in its life and what it is on it, and its bookmark. `bare` leaves only the photo (a small cover in a row).
 */
export function AlbumCover({ album, ratio, bare, small, onBookmark }: {
  album: AlbumSummary; ratio: number; bare?: boolean; small?: boolean; onBookmark?: () => void;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  const cover = imageUri(album.cover) ?? imageUri(album.pics?.[0]);
  const night = c.scheme === 'dark';
  const inset = small ? 8 : 12;
  const corner = bare ? 16 : CORNER;
  return (
    <View style={[styles.cover, { aspectRatio: ratio, backgroundColor: c.paper2, borderRadius: corner }]}>
      {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <Icon name="image" size={small ? 26 : 36} color={c.ink3} />}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: corner, boxShadow: `inset 0px 1.2px 0px rgba(255,255,255,${night ? 0.36 : 0.6}), inset 0px 0px 0px 1px rgba(255,255,255,${night ? 0.16 : 0.26})` }]} />
      {!bare && (
        <>
          {(album.live || album.status === 'upcoming') && (
            <PhotoTag text={album.live ? t('Live now') : t('Coming up')} dot={album.live ? '#E07A2B' : '#8ED3CB'}
              style={[styles.tag, { top: inset, start: inset, maxWidth: small ? '66%' : '75%' }]} />
          )}
          <PhotoTag text={isEvent(album) ? t('Event') : t('Album')} style={[styles.tag, { bottom: inset, start: inset }]}>
            <Icon name={isEvent(album) ? 'events' : 'image'} size={13} color="#FFFFFF" strokeWidth={2.2} />
          </PhotoTag>
        </>
      )}
      {!!onBookmark && (
        <Pressable
          accessibilityRole="button" accessibilityState={{ selected: album.saved }} accessibilityLabel={album.saved ? t('Remove bookmark') : t('Bookmark album')}
          hitSlop={8} onPress={() => { tick(); onBookmark(); }}
          style={({ pressed }) => [styles.mark, ON_PHOTO, { top: inset - 2, end: inset - 2, width: small ? 34 : 42, height: small ? 34 : 42 }, album.saved && { backgroundColor: c.lg.control, backgroundImage: undefined }, pressed && styles.pressed]}
        >
          <Icon name="bookmark" size={small ? 16 : 19} color="#FFFFFF" strokeWidth={2} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { width: '100%', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tag: { position: 'absolute' },
  mark: { position: 'absolute', borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
