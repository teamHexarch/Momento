import { useEffect, useRef, useState } from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSpring, withTiming,
} from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useAccount } from '@/auth/AccountProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, motion, pillCorner, radius, space } from '@/theme/tokens';
import { useI18n } from '@/i18n';
import { DOCK, dockBottom } from './bars';
import { GlassSurface } from './glass';
import { LAND } from './glass/drag';
import { GlassLens, usePicture } from './glass/GlassLens';
import { railStyle, TRAVEL } from './glass/lens';
import { tick } from './haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useLanding } from './useLanding';

const { item: ITEM, pad: PAD, raise: RAISE } = DOCK;
const SCAN = 52;
/** Scan's icon */
const MARK = 26;
/** how far the lens may reach past the tab row as it swells, and its shadow */
const OUT = 22;

/**
 * The website's floating dock (GlassNav.tsx) with Scan raised in its middle. The chosen page lies on a pill that slides
 * to the next with a spring. It floats over the screens, which pad themselves by useBarSpace().
 *
 * Press and hold anywhere on it and the website's glass lens (GlassLens) swells out of the pill: drag and it glides
 * under the finger, magnifying and bending the tabs, the bar's edge and Scan as it passes; let go and it settles on that tab, which opens.
 */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { c, still } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { user } = useAccount();
  // Signed in, the app opens on your albums (the first tab, index) and Create has its own tab (Audit #2, Issue 1).
  // Signed out, the first tab is the welcome, and Create is there too. While the account check runs it's the signed-in dock, as most who open
  // the app are.
  const signedOut = user === null || user?.emailVerified === false;
  const tabs: { name: string; also?: string; icon: IconName; label: string }[] = [
    ...(signedOut ? [
      // Albums needs an account, so logged out its place is Create's; `also` covers a link to it
      { name: 'index', also: 'albums', icon: 'home' as const, label: t('Home') },
      { name: 'new', icon: 'plus' as const, label: t('Create') },
    ] : [
      // the albums route shows the same page (after logging in, or from a link), so it lights this tab as well
      { name: 'index', also: 'albums', icon: 'stack' as const, label: t('Albums') },
      { name: 'new', icon: 'plus' as const, label: t('Create') },
    ]),
    { name: 'scan', icon: 'scan', label: t('Scan') },
    { name: 'events', icon: 'social', label: t('Social') },
    { name: 'settings', icon: 'sliders', label: t('Settings') },
  ];
  const current = state.routes[state.index]?.name;
  const at = tabs.findIndex((x) => x.name === current || x.also === current);

  const [width, setWidth] = useState(0);
  const slot = width / tabs.length;
  const shown = useSharedValue(0);
  const placed = useRef({ at: -1, slot: 0 });

  // the lens and the pill are one thing: their middle on the row, from its left in every language, and how open the lens
  // is (0 = only the resting pill shows)
  const lensX = useSharedValue(0);
  const open = useSharedValue(0);
  const finger = useSharedValue({ x: 0, slot: -1 });
  const rtl = I18nManager.isRTL;
  const center = (i: number) => {
    'worklet';
    const mid = (i + 0.5) * slot;
    return rtl ? width - mid : mid;
  };

  useEffect(() => {
    if (!slot) return;
    // the middle has its own button, so the pill goes under it and out of sight
    const visible = at >= 0 && current !== 'scan' ? 1 : 0;
    shown.value = still ? visible : withTiming(visible, { duration: motion.navFade });
    if (at < 0) return;
    // slide only when the choice changed; a new width just places it. After a touch it is there, or on its way, already
    if (still || placed.current.at < 0 || placed.current.slot !== slot) lensX.value = center(at);
    else if (placed.current.at !== at && finger.value.slot < 0) lensX.value = withSpring(center(at), motion.spring.lensSlide);
    placed.current = { at, slot };
  }, [at, slot, still]);

  const pill = useAnimatedStyle(() => ({
    // the lens takes the pill's place while it's out
    opacity: shown.value * (1 - Math.min(Math.max((open.value - 0.2) * 4, 0), 1)),
    transform: [{ translateX: lensX.value - slot / 2 }],
  }));

  const { land, cancel } = useLanding();
  const built = useRef(new Set<string>());
  if (current) built.current.add(current);
  const go = (name: string) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (name === current || event.defaultPrevented) { if (at >= 0) lensX.value = withSpring(center(at), motion.spring.lensSlide); cancel(); return; }
    tick();
    // a page not built yet waits for the glass to land; one that is there already opens at once
    land(() => navigateToTab(route.key), still || built.current.has(name) ? 0 : LAND);
  };

  // which tab lies under a point of the row
  const slotAt = (x: number) => {
    'worklet';
    const i = Math.floor((rtl ? width - x : x) / slot);
    return Math.min(Math.max(i, 0), tabs.length - 1);
  };
  const follow = (x: number) => {
    'worklet';
    const lo = slot / 2;
    const hi = width - slot / 2;
    lensX.value = withSpring(Math.min(Math.max(x, lo), hi), motion.spring.lensFollow);
  };
  const choose = (i: number) => go(tabs[i]!.name);
  const pan = usePanGesture({
    enabled: slot > 0, minDistance: 0, maxPointers: 1,
    onBegin: (e) => {
      'worklet';
      const i = slotAt(e.x);
      finger.value = { x: e.x, slot: i };
      if (still) return;
      // the lens swells out of the pill, then comes to the finger
      if (open.value < 0.01) lensX.value = center(at >= 0 ? at : i);
      open.value = withSpring(1, motion.spring.lensOpen);
      follow(e.x);
    },
    onUpdate: (e) => {
      'worklet';
      const i = slotAt(e.x);
      if (i !== finger.value.slot) scheduleOnRN(tick);
      finger.value = { x: e.x, slot: i };
      if (!still) follow(e.x);
    },
    onTouchesUp: (e) => {
      'worklet';
      // where it lifts counts: a flick's last stretch comes with no move of its own
      const p = e.changedTouches[0];
      if (p && finger.value.slot >= 0) finger.value = { x: p.x, slot: slotAt(p.x) };
    },
    onFinalize: (e) => {
      'worklet';
      const i = e.canceled && finger.value.slot < 0 ? -1 : finger.value.slot;
      finger.value = { x: 0, slot: -1 };
      if (i >= 0) {
        lensX.value = withSpring(center(i), motion.spring.lensSlide);
        scheduleOnRN(choose, i);
      }
      // it rests a moment on the tab, then sinks back into the pill
      open.value = withDelay(LAND, withSpring(0, motion.spring.lensOpen));
    },
  });

  // a picture of the tabs' icons and words, for the lens to magnify; taken again when they change
  const { ref: inkRef, picture } = usePicture(width, [c, t, signedOut]);
  const { ref: markRef, picture: mark } = usePicture(slot > 0 ? MARK : 0, [c]);
  const place = useDerivedValue(() => {
    const grow = Math.max(open.value, 0);
    return { x: lensX.value, y: ITEM / 2, w: (slot / 2) * (1 + TRAVEL.w * grow), h: (ITEM / 2) * (1 + TRAVEL.h * grow) };
  });

  return (
    <View pointerEvents="box-none" style={[styles.bar, { paddingBottom: dockBottom(insets) }]}>
      <View pointerEvents="box-none" style={styles.wrap}>
        {/* clear liquid glass: it bends the water behind it, as the rest of the app's glass does */}
        <GlassSurface variant="bar" style={styles.dock}>
          {/* the same bar glass as every row of options, over the water it bends */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.sheen, railStyle(c)]} />
          <GestureDetector gesture={pan}>
          <View style={styles.row} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {slot > 0 && (
              <Animated.View
                pointerEvents="none"
                style={[styles.pill, I18nManager.isRTL ? { right: 0 } : { left: 0 }, {
                  width: slot,
                  backgroundColor: c.lg.selected.fill,
                  backgroundImage: c.lg.selected.sheen,
                  boxShadow: c.lg.selected.rim,
                }, pill]}
              />
            )}
            <View ref={inkRef} collapsable={false} style={styles.ink}>
            {tabs.map((tab) => {
              const focused = tab.name === current || tab.also === current;
              const ink = c.ink;
              // Scan's button is the one above; its word down here only widens what can be touched
              const scan = tab.name === 'scan';
              return (
                // touches go to the row's gesture; a screen reader still opens each tab on its own
                <View
                  key={tab.name}
                  accessible={!scan} importantForAccessibility={scan ? 'no-hide-descendants' : 'auto'}
                  accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={tab.label}
                  accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => go(tab.name)}
                  style={styles.item}
                >
                  {scan ? <View style={styles.hole} /> : <Icon name={tab.icon} size={20} color={ink} strokeWidth={2} />}
                  <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.label, { color: ink }]}>{tab.label}</Text>
                </View>
              );
            })}
            </View>
          </View>
          </GestureDetector>
        </GlassSurface>
        <View pointerEvents="box-none" style={styles.middle}>
          <GlassSurface
            variant="primary" onPress={() => go('scan')} style={styles.scan}
            accessibilityRole="tab" accessibilityState={{ selected: current === 'scan' }} accessibilityLabel={t('Scan')}
          >
            <View ref={markRef} collapsable={false}><Icon name="scan" size={MARK} color={c.lg.accentInk} strokeWidth={2.2} /></View>
          </GlassSurface>
        </View>
        {/* over the dock and Scan alike: it bends the bar's own edge and the button as well as the tabs */}
        {slot > 0 && (
          <GlassLens
            width={width} height={ITEM} out={OUT} place={place} open={open} picture={picture} style={styles.lens}
            track={{ box: [-PAD, -PAD, width + PAD * 2, ITEM + PAD * 2] }}
            dock={{
              pane: [-PAD, -PAD, width + PAD * 2, ITEM + PAD * 2],
              bead: [width / 2, SCAN / 2 - RAISE - PAD, SCAN / 2], mark, markSize: MARK,
            }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space[4] },
  wrap: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingTop: RAISE },
  dock: { padding: PAD, borderRadius: radius.pill },
  sheen: { borderRadius: pillCorner(ITEM + PAD * 2) },
  row: { flexDirection: 'row' },
  pill: { position: 'absolute', top: 0, bottom: 0, borderRadius: pillCorner(ITEM) },
  ink: { flex: 1, flexDirection: 'row' },
  item: { flex: 1, height: ITEM, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radius.pill },
  lens: { start: PAD - OUT, top: RAISE + PAD - OUT },
  hole: { height: 20 },
  label: { fontFamily: fonts.bodySemibold, fontSize: 11, lineHeight: 14 },
  middle: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  scan: { width: SCAN, height: SCAN, borderRadius: SCAN / 2, alignItems: 'center', justifyContent: 'center' },
});
