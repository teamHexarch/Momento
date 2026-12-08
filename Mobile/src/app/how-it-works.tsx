import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { router, type Href } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useI18n } from '@/i18n';
import { steps } from '@/home/Steps';
import { store } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, motion, space } from '@/theme/tokens';
import { Button, IconButton } from '@/ui/Button';
import { GlassSurface } from '@/ui/glass';
import { AlbumGlyph } from '@/ui/Icon';
import { Text } from '@/ui/Text';

const BLACK = 'rgba(0,0,0,0.78)';

/**
 * How it works: the screen behind goes nearly black and the three steps float on an island of glass, one page at a
 * time, then a last page to decide (create, join, or not now). It opens by itself once, on a signed-out first launch
 * (HomeScreen), and any time from the ☰ menu. Only ×, Not now, or Back close it: a stray tap on the dark does not.
 */
export default function HowItWorksIsland() {
  const { c, still } = useTheme();
  const { t, rtl } = useI18n();
  const { width: screen } = useWindowDimensions();
  const W = Math.min(screen - 32, 420);
  const list = steps();
  const pages = list.length + 1;
  const last = pages - 1;
  const [page, setPage] = useState(0);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);

  // seen once (however it's closed), it never opens by itself again
  useEffect(() => { store.set('howSeen', '1'); }, []);

  const shown = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) shown.value = withTiming(1, { duration: 460, easing: Easing.bezier(...motion.ease.out) });
  }, [still, shown]);
  const rise = useAnimatedStyle(() => ({
    opacity: shown.value, transform: [{ translateY: 24 * (1 - shown.value) }, { scale: 0.96 + 0.04 * shown.value }],
  }));

  // The pager always runs left to right on screen; in Arabic and Urdu its pages are laid out in reverse, so the next
  // step is still the way you read. `at` turns a step number into its place on screen and back.
  const at = (i: number) => (rtl ? last - i : i);
  const go = (i: number) => { pager.current?.scrollTo({ x: at(i) * W, animated: !still }); setPage(i); };
  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(at(Math.round(e.nativeEvent.contentOffset.x / W)));
  // right to left, the first step sits at the far end: jump there once the pages are laid out (a contentOffset prop
  // would pull the pager back to it on Android whenever the island redraws)
  const placed = useRef(false);
  const place = () => {
    if (placed.current || !rtl) return;
    placed.current = true;
    pager.current?.scrollTo({ x: last * W, animated: false });
  };

  const close = () => router.back();
  // leave the island first, then open the place they picked
  const leaveFor = (href: Href) => { router.back(); requestAnimationFrame(() => router.navigate(href)); };

  const views = [
    ...list.map((s, i) => (
      <View key={i} style={[styles.page, { width: W }]} accessible accessibilityLabel={`${t('Step %1 of %2', i + 1, list.length)}. ${s.title}. ${s.text}`}>
        <s.Art live={page === i} />
        <View style={styles.titleRow}>
          <View style={[styles.no, { backgroundColor: c.ink }]}><Text style={[styles.noText, { color: c.paper }]}>{`0${i + 1}`}</Text></View>
          <Text style={styles.title}>{s.title}</Text>
        </View>
        <Text tone="ink2">{s.text}</Text>
      </View>
    )),
    <View key="decide" style={[styles.page, styles.decide, { width: W }]}>
      <View style={[styles.mark, { backgroundColor: c.paper2 }]}><AlbumGlyph size={30} /></View>
      <Text variant="title" accessibilityRole="header" style={styles.center}>{t('Ready when you are')}</Text>
      <Text tone="ink2" style={styles.center}>{t('Every photo from your event,{0}in one shared album.').replace('{0}', ' ')}</Text>
      <View style={styles.choices}>
        <Button big icon="plus" title={t('Create an album')} onPress={() => leaveFor('/create')} />
        <Button big kind="glass" icon="scan" title={t('Join with a code')} onPress={() => leaveFor('/scan')} />
        <Button kind="plain" title={t('Not now')} onPress={close} />
      </View>
    </View>,
  ];

  return (
    <View style={[styles.fill, { backgroundColor: BLACK }]}>
      <Animated.View style={rise}>
        <GlassSurface variant="menu" radius={32} swell={false} style={[styles.island, { width: W }]} accessibilityViewIsModal>
          <View style={styles.top}>
            <Text variant="label" tone="ink3" accessibilityRole="header">{t('How it works')}</Text>
            <IconButton name="close" label={t('Close')} onPress={close} />
          </View>

          <ScrollView
            ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
            style={{ direction: 'ltr' }} onMomentumScrollEnd={settle}
            onContentSizeChange={place}
          >
            {(rtl ? [...views].reverse() : views).map((v, i) => <View key={i} style={{ direction: rtl ? 'rtl' : 'ltr' }}>{v}</View>)}
          </ScrollView>

          <View style={styles.foot}>
            <View style={styles.side}>
              {page < last && <Button small kind="plain" title={t('Skip')} onPress={() => go(last)} />}
            </View>
            <View style={styles.dots}>
              {Array.from({ length: pages }, (_, i) => (
                <Pressable
                  key={i} onPress={() => go(i)} hitSlop={8}
                  accessibilityRole="button" accessibilityState={{ selected: i === page }}
                  accessibilityLabel={i < last ? t('Step %1 of %2', i + 1, list.length) : t('Ready when you are')}
                  style={[styles.dot, { backgroundColor: c.ink }, i === page ? styles.dotOn : styles.dotOff]}
                />
              ))}
            </View>
            <View style={[styles.side, styles.end]}>
              {page < last && <Button small icon={rtl ? 'back' : 'forward'} title={t('Next')} onPress={() => go(page + 1)} />}
            </View>
          </View>
        </GlassSurface>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  island: { paddingTop: space[3], paddingBottom: space[4], overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space[5], paddingRight: space[3], marginBottom: space[2] },
  page: { paddingHorizontal: space[5], gap: space[3] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginTop: space[1] },
  no: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  noText: { fontFamily: fonts.bodySemibold, fontSize: 12.5, lineHeight: 16, fontVariant: ['tabular-nums'] },
  title: { flex: 1, fontFamily: fonts.bodySemibold, fontSize: 19, lineHeight: 24, letterSpacing: -0.38 },
  decide: { alignItems: 'center', justifyContent: 'center', paddingTop: space[2] },
  mark: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  choices: { alignSelf: 'stretch', gap: space[3], marginTop: space[2] },
  foot: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3], marginTop: space[4], minHeight: 44 },
  side: { flex: 1, alignItems: 'flex-start' },
  end: { alignItems: 'flex-end' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { height: 8, borderRadius: 4 },
  dotOn: { width: 22 },
  dotOff: { width: 8, opacity: 0.3 },
});
