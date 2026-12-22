import { useEffect } from 'react';
import { I18nManager, Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { Photo } from '@/api';
import { dateLocale, useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { softBar, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { formatDate } from '@/ui/format';
import { imageUri } from '@/ui/imageUri';
import { PhotoFoot } from '@/ui/PhotoFoot';
import { GRID } from '@/ui/photoGrid';
import { Text } from '@/ui/Text';
import { dated, type Group, type Look, type Move, type Place } from './arrange';

/** Your reaction in a photo's corner */
export const REACTED = { position: 'absolute', bottom: 4, start: 6, fontSize: 16 } as const;

/** How tall a heading is, whatever its words: the photos' places are worked out from it */
export const HEADING = 34;

const dayName = (value: string, t: (s: string) => string) => {
  const d = new Date(value);
  const from = (n: number) => { const x = new Date(); x.setDate(x.getDate() - n); return x.toDateString() === d.toDateString(); };
  return from(0) ? t('Today') : from(1) ? t('Yesterday') : formatDate(value);
};

/** What a photo says at its foot, under each sort: the time under a day's heading, the date under a person's */
export function footOf(p: Photo, look: Look): string {
  const value = look === 'uploaded' ? null : dated(p, look);
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  if (look !== 'uploader') return d.toLocaleTimeString(dateLocale(), { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
}

/** A group's heading: the day, or the person with their letter, and how many photos */
export function Heading({ group, seen }: { group: Group<Photo>; seen: SharedValue<number> }) {
  const { t } = useI18n();
  const fade = useAnimatedStyle(() => ({ opacity: seen.value }));
  const name = group.who ? (group.who.mine ? t('You') : group.who.name) : group.day ? dayName(group.day, t) : t('No date');
  return (
    <Animated.View accessible accessibilityRole="header" accessibilityLabel={`${name}, ${t('%1 photos', group.photos.length)}`} style={[styles.heading, fade]}>
      {group.who && <Avatar name={group.who.name} size={26} />}
      <Text variant="bodyStrong" numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.name}>{name}</Text>
      <Text variant="small" tone="ink3" maxFontSizeMultiplier={1.3}>{group.photos.length}</Text>
    </Animated.View>
  );
}

export type Gliding = {
  key: number; moves: Move[]; photos: Map<string, Photo>;
  /** how they were sorted, for the labels they had, which fade as they leave */
  was: Look;
  /** the headings there were, which fade out where they stood */
  headings: { group: Group<Photo>; at: Place }[];
  tile: number;
  /** where the first row starts in the list's own box, and how tall that is */
  y: number;
  tall: number;
};

/** An Android list fades its own photos towards its foot, but not what lies over it: these fade by where they are. An iPhone's box fades both */
const FOOT = process.env.EXPO_OS === 'ios' ? 0 : softBar.end;

const MOVE = { duration: 460, easing: Easing.bezier(0.4, 0, 0.1, 1) };

/**
 * Sorting an album: for half a second its photos are drawn here, over the list, and glide from where they were to
 * where they go, while the list under them has already changed. The list shows its own photos again as this ends, in the very same places.
 */
export function Glide({ glide, onDone }: { glide: Gliding; onDone: () => void }) {
  const { y } = glide;
  const k = useSharedValue(0);
  useEffect(() => {
    k.set(0);
    k.set(withTiming(1, MOVE, () => { 'worklet'; scheduleOnRN(onDone); }));
  }, [glide.key, k, onDone]);
  const leaving = useSharedValue(1);
  useEffect(() => { leaving.set(1); leaving.set(withTiming(0, { duration: 160 })); }, [glide.key, leaving]);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.clip]}>
      {glide.headings.map(({ group, at }) => (
        <View key={group.key} style={[styles.over, { top: y + at.y }]}><Heading group={group} seen={leaving} /></View>
      ))}
      {glide.moves.map((m) => {
        const photo = glide.photos.get(m.id);
        return photo && <Moving key={m.id} move={m} photo={photo} foot={footOf(photo, glide.was)} leaving={leaving} tile={glide.tile} y={y} tall={glide.tall} k={k} />;
      })}
    </View>
  );
}

function Moving({ move: { from, to }, photo: p, foot, leaving, tile, y, tall, k }: {
  move: Move; photo: Photo; foot: string; leaving: SharedValue<number>; tile: number; y: number; tall: number; k: SharedValue<number>;
}) {
  const { c } = useTheme();
  const end = (to ?? from)!;
  const start = (from ?? to)!;
  const way = I18nManager.isRTL ? -1 : 1;
  const style = useAnimatedStyle(() => ({
    // leaving goes first and arriving last, so two photos are never seen through one another in one place
    opacity: (from && to ? 1 : from ? interpolate(k.value, [0, 0.4], [1, 0], 'clamp') : interpolate(k.value, [0.45, 1], [0, 1], 'clamp'))
      * (FOOT ? interpolate(y + start.y + (end.y - start.y) * k.value + tile / 2, [tall - FOOT, tall], [1, 0], 'clamp') : 1),
    transform: [
      { translateX: (start.x - end.x) * way * (1 - k.value) }, { translateY: (start.y - end.y) * (1 - k.value) },
      { scale: from && to ? 1 : interpolate(k.value, from ? [0, 0.4] : [0.45, 1], from ? [1, 0.94] : [0.94, 1], 'clamp') },
    ],
  }));
  return (
    <Animated.View style={[styles.pic, { start: end.x, top: y + end.y, width: tile, height: tile }, style]}>
      <Image source={{ uri: imageUri(p.miniUrl || p.thumbnailUrl) }} fadeDuration={0} style={[styles.picture, { backgroundColor: c.paper2 }]} />
      {!!foot && <PhotoFoot text={foot} seen={leaving} />}
      {!!p.reaction && <Text style={REACTED}>{p.reaction}</Text>}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  heading: { height: HEADING, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: GRID.pad },
  name: { flexShrink: 1, flexGrow: 1 },
  clip: { overflow: 'hidden' },
  over: { position: 'absolute', start: 0, end: 0 },
  pic: { position: 'absolute' },
  picture: { width: '100%', height: '100%', borderRadius: GRID.corner },
});
