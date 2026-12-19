import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CAMERAS, fromCamera, SAMPLE, type Camera, type SamplePhoto } from '@/home/sample';
import { samplePhotos } from '@/home/samplePhotos';
import { useI18n } from '@/i18n';
import { space } from '@/theme/tokens';
import { go, usePageWidth } from '@/ui/bubble';
import { Button, IconButton } from '@/ui/Button';
import { Pill, Screen, TopBar } from '@/ui/Layout';
import { LiftModal } from '@/ui/LiftModal';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';

const COLUMNS = 3;
const GAP = space[1];

const camera = (key: Camera) => CAMERAS.find((c) => c.key === key)!.name;

/**
 * The sample album, opened from Home by someone who isn't logged in: what an album looks like once everyone's photos
 * are in it, sorted by camera. Only bundled pictures, so it works with no connection, and it says it's a sample.
 */
export default function SampleAlbum() {
  const { t } = useI18n();
  const width = usePageWidth();
  const [filter, setFilter] = useState<Camera | 'all'>('all');
  const [open, setOpen] = useState<number | null>(null);
  const shown = fromCamera(filter);
  const tile = Math.floor((width - GAP * (COLUMNS + 1)) / COLUMNS);

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={t('Sample album')} onBack={() => router.back()} />
      <Screen padded={false}>
        <View style={styles.head}>
          <Pill text={t('Sample')} />
          <Text variant="display" accessibilityRole="header">{t('Rooftop Birthday')}</Text>
          <Text tone="ink2">{t('%1 photos from %2 cameras', SAMPLE.length, CAMERAS.length)}</Text>
          <Segmented<Camera | 'all'>
            label={t('Camera')} value={filter} onChange={setFilter}
            options={[{ value: 'all', label: t('All') }, ...CAMERAS.map((c) => ({ value: c.key, label: c.short, accessibilityLabel: c.name }))]}
          />
        </View>
        <View style={styles.grid}>
          {shown.map((p, i) => (
            <Pressable key={p.id} accessibilityRole="imagebutton" accessibilityLabel={`${t('Photo %1 of %2', i + 1, shown.length)}. ${camera(p.camera)}`} onPress={() => setOpen(i)}>
              <Image source={samplePhotos[p.id]} style={{ width: tile, height: tile, borderRadius: 4 }} />
            </Pressable>
          ))}
        </View>
        <View style={styles.end}>
          <Button big icon="plus" title={t('Start your own')} onPress={(e) => go('/create', e)} />
        </View>
      </Screen>
      {open !== null && <Viewer photos={shown} at={open} onClose={() => setOpen(null)} />}
    </View>
  );
}

/** One photo at a time, full screen: swipe for the others, × or Back to return */
function Viewer({ photos, at, onClose }: { photos: SamplePhoto[]; at: number; onClose: () => void }) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(at);
  // there from the first frame; kept the same object, so turning a page doesn't pull the pager back to it
  const [start] = useState(() => ({ x: at * width, y: 0 }));
  return (
    <LiftModal full onClose={onClose}>
      {(close) => (<View style={styles.viewer}>
        {/* photos run left to right in every language, so a page's number is its place */}
        <ScrollView
          contentOffset={start} horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ direction: 'ltr' }}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        >
          {photos.map((p) => (
            <View key={p.id} style={{ width, height, justifyContent: 'center' }}>
              <Image source={samplePhotos[p.id]} style={{ width, height: width }} accessibilityLabel={camera(p.camera)} />
            </View>
          ))}
        </ScrollView>
        <View style={[styles.viewerTop, { top: insets.top + space[2] }]}>
          <Text variant="bodyStrong" style={styles.white}>{camera(photos[page].camera)}</Text>
          <Text variant="small" style={[styles.white, styles.count]}>{t('Photo %1 of %2', page + 1, photos.length)}</Text>
          <IconButton name="close" color="#FFFFFF" label={t('Close')} onPress={close} />
        </View>
      </View>)}
    </LiftModal>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: space[5], gap: space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, paddingHorizontal: GAP },
  end: { paddingHorizontal: space[5] },
  viewer: { flex: 1 },
  viewerTop: { position: 'absolute', left: space[4], right: space[4], flexDirection: 'row', alignItems: 'center', gap: space[3] },
  white: { color: '#FFFFFF' },
  count: { flex: 1, opacity: 0.75 },
});
