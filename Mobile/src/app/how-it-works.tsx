import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { router, usePreventRemove, type Href } from 'expo-router';
import Animated from 'react-native-reanimated';
import { useI18n } from '@/i18n';
import { steps } from '@/home/Steps';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, gutter, space, type } from '@/theme/tokens';
import { Button, IconButton } from '@/ui/Button';
import { AlbumGlyph } from '@/ui/Icon';
import { PopupPanel } from '@/ui/PopupPanel';
import { Text } from '@/ui/Text';
import { dropped } from '@/ui/titleDrop';
import { useLift } from '@/ui/useLift';

/**
 * How it works: the screen behind goes nearly black and the three steps float on an island of glass, one page at a
 * time, then a last page to decide (create, join, or not now). It opens from Home and from the ☰ menu. Only ×, Not now, or Back close it: a stray tap on the dark does not.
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

  const { enter, leave, panel, shade } = useLift();
  useEffect(() => { enter(); }, [enter]);
  // every way out (×, Not now, Back) is held while the island lifts away, then let go
  const [after, setAfter] = useState<(() => void) | null>(null);
  usePreventRemove(!after, ({ repeat }) => leave(() => setAfter(() => repeat)));
  useEffect(() => { after?.(); }, [after]);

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
  const leaveFor = (href: Href) => leave(() => setAfter(() => () => { router.back(); requestAnimationFrame(() => router.navigate(href)); }));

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
        <Button big icon="plus" title={t('Create an album')} onPress={() => leaveFor({ pathname: '/create', params: { kind: 'album' } })} />
        <Button big kind="glass" icon="scan" title={t('Join with a code')} onPress={() => leaveFor('/scan')} />
        <Button kind="plain" title={t('Not now')} onPress={close} />
      </View>
    </View>,
  ];

  return (
    <View style={styles.fill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }, shade]} />
      <Animated.View style={panel}>
        <PopupPanel style={[styles.island, { width: W }]} accessibilityViewIsModal>
          <View style={styles.top}>
            <Text variant="title2" accessibilityRole="header" style={dropped(type.title2.fontSize, t('How it works'))}>{t('How it works')}</Text>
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
              {page < last && <Button small kind="plain" title={t('Skip')} style={styles.skip} onPress={() => go(last)} />}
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
              {page < last && <Button small icon="forward" title={t('Next')} onPress={() => go(page + 1)} />}
            </View>
          </View>
        </PopupPanel>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  island: { paddingTop: gutter, paddingBottom: gutter, overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: gutter, marginBottom: space[3] },
  page: { paddingHorizontal: gutter, gap: space[3] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginTop: space[1] },
  no: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  noText: { fontFamily: fonts.bodySemibold, fontSize: 12.5, lineHeight: 16, fontVariant: ['tabular-nums'] },
  title: { flex: 1, fontFamily: fonts.bodySemibold, fontSize: 19, lineHeight: 24, letterSpacing: -0.38 },
  decide: { alignItems: 'center', justifyContent: 'center', paddingTop: space[2] },
  mark: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  choices: { alignSelf: 'stretch', gap: space[3], marginTop: space[2] },
  foot: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: gutter, marginTop: space[4], minHeight: 44 },
  side: { flex: 1, alignItems: 'flex-start' },
  end: { alignItems: 'flex-end' },
  /** a button with no glass: its word, not its empty edge, sits on the margin */
  skip: { marginStart: -14 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { height: 8, borderRadius: 4 },
  dotOn: { width: 22 },
  dotOff: { width: 8, opacity: 0.3 },
});
