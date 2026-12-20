import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { COVER_PAD } from '@/albums/AlbumCover';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, radius, space } from '@/theme/tokens';
import { lensesOut } from '@/ui/Backdrop';
import { go } from '@/ui/bubble';
import { PhotoTag } from '@/ui/Chip';
import { Icon } from '@/ui/Icon';
import { Card } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { CAMERAS, SAMPLE } from './sample';
import { largePhotos } from './samplePhotos';

/** how long each picture stays, and how long one takes to fade into the next */
const STAY = 5200;
const FADE = 1200;

/**
 * Home's one picture: what an album on Momento looks like, slowly changing from photo to photo. It takes the height the
 * page has to spare, and opens the sample album.
 */
export function SampleCard() {
  const { t } = useI18n();
  const { c, still } = useTheme();
  const focused = useIsFocused();
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!focused || still) return;
    const timer = setInterval(() => {
      // not out of sight, nor while the glass slides: the frames are the glass's
      if (AppState.currentState === 'active' && lensesOut.value === 0) setAt((n) => (n + 1) % largePhotos.length);
    }, STAY);
    return () => clearInterval(timer);
  }, [focused, still]);
  const count = t('%1 photos from %2 cameras', SAMPLE.length, CAMERAS.length);
  return (
    <Card onPress={(e) => go('/sample', e)} accessibilityLabel={`${t('Open the sample album')}. ${t('Rooftop Birthday')}, ${count}`} style={styles.card}>
      <View style={[styles.photo, { backgroundColor: c.paper2 }]}>
        {largePhotos.map((source, i) => <Photo key={i} source={source} on={i === at} still={still} />)}
        <PhotoTag text={t('Sample')} style={styles.tag} />
      </View>
      <View style={styles.caption}>
        <View style={styles.words}>
          <Text variant="title2">{t('Rooftop Birthday')}</Text>
          <Text variant="small" tone="ink2">{count}</Text>
        </View>
        <Text variant="bodyStrong" tone="link">{t('See album')}</Text>
        <Icon name="forward" size={18} color={c.link} strokeWidth={2.2} />
      </View>
    </Card>
  );
}

/** One of the pictures, laid over the others: the one on show fades in over the last, which goes once it is covered */
function Photo({ source, on, still }: { source: number; on: boolean; still: boolean }) {
  const shown = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    shown.value = still ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: FADE, easing: Easing.bezier(...motion.ease.reveal) });
  }, [on, still, shown]);
  const fade = useAnimatedStyle(() => ({ opacity: shown.value }));
  return <Animated.Image source={source} resizeMode="cover" accessible={false} style={[styles.fill, fade]} />;
}

const styles = StyleSheet.create({
  card: { flexGrow: 1, padding: COVER_PAD },
  photo: { flexGrow: 1, minHeight: 160, maxHeight: 520, borderRadius: radius.card - COVER_PAD, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, width: '100%', height: '100%' },
  tag: { position: 'absolute', top: space[3], start: space[3] },
  caption: { flexDirection: 'row', alignItems: 'center', gap: space[1], paddingHorizontal: space[4] - COVER_PAD, paddingTop: space[3], paddingBottom: space[2] },
  words: { flex: 1 },
});
