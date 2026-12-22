import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { router } from 'expo-router';
import { api, type Photo } from '@/api';
import { albumPhotos } from '@/poll/useAlbum';
import { useI18n } from '@/i18n';
import { useBackdropScroll } from '@/ui/Backdrop';
import { useTheme } from '@/theme/ThemeProvider';
import { softEdge } from '@/theme/tokens';
import { Empty, Loading, TopBar } from '@/ui/Layout';
import { useFeedback } from '@/ui/Feedback';
import { GRID, gridTile } from '@/ui/photoGrid';
import { SoftEdges } from '@/ui/SoftEdges';
import { imageUri } from '@/ui/imageUri';
import { zoomTile } from '@/ui/zoom';
import { go, usePageWidth } from '@/ui/bubble';

/** Saved: the photos you bookmarked, from every album (GET /api/photos/bookmarked). Called Saved since Audit #2 Issue 9 */
export default function Bookmarks() {
  const { c } = useTheme();
  const { t } = useI18n();
  const { fail } = useFeedback();
  const width = usePageWidth();
  const backdrop = useBackdropScroll();
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  useEffect(() => {
    api.photos.bookmarked().then((r) => { setPhotos(r.photos); albumPhotos.set('bookmarks', r.photos); }).catch((e) => { fail(e); setPhotos([]); });
  }, [fail]);
  const tile = gridTile(width, 3);
  return (
    <View style={{ flex: 1 }}>
      <TopBar title={t('Saved')} onBack={() => router.back()} />
      {photos === null ? <Loading /> : (
        <SoftEdges {...softEdge}>
        <Animated.FlatList
          {...backdrop}
          data={photos} numColumns={3} keyExtractor={(p) => p.id}
          contentContainerStyle={{ gap: GRID.gap, paddingHorizontal: GRID.pad, paddingTop: softEdge.start, paddingBottom: softEdge.end }} fadingEdgeLength={softEdge} columnWrapperStyle={{ gap: GRID.gap }}
          ListEmptyComponent={<Empty flush icon="bookmark" title={t('No saved photos yet')} detail={t('Tap the bookmark on a photo to keep it here.')} />}
          renderItem={({ item: p, index }) => {
            // the photo opens out of its tile (see src/ui/zoom.ts)
            const zoom = zoomTile(p.id);
            return (
              <Pressable ref={zoom.ref} onPress={() => go({ pathname: '/photo/[id]', params: { id: p.id, list: 'bookmarks', index: String(index) } })} accessibilityRole="imagebutton">
                <Image source={{ uri: imageUri(p.miniUrl || p.thumbnailUrl) }} onLoad={zoom.onLoad} style={{ width: tile, height: tile, borderRadius: GRID.corner, backgroundColor: c.paper2 }} />
              </Pressable>
            );
          }}
        />
        </SoftEdges>
      )}
    </View>
  );
}
