import { useEffect, useRef, useState } from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useAccount } from '@/auth/AccountProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, motion, radius, space } from '@/theme/tokens';
import { useI18n } from '@/i18n';
import { DOCK, dockBottom } from './bars';
import { GlassSurface } from './glass';
import { GlassLens, usePicture } from './glass/GlassLens';
import { tick } from './haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

const { item: ITEM, pad: PAD, raise: RAISE } = DOCK;
const SCAN = 52;
/** Scan's icon */
const MARK = 26;
/** how far the lens may reach past the tab row as it swells, and its shadow */
const OUT = 22;
/** the held lens: wider and taller than a tab (the website's +12 % and +35 %, a little more on a phone) */
const SWELL = { w: 0.22, h: 0.24 };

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
  const night = c.scheme === 'dark';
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
  const x = useSharedValue(0);
  const shown = useSharedValue(0);
  const lens = useSharedValue(0);
  const placed = useRef({ at: -1, slot: 0 });

  // the lens: its middle on the row, and how open it is (0 = only the resting pill shows)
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
    if (open.value < 0.01) lensX.value = center(at);
    const to = (I18nManager.isRTL ? -1 : 1) * at * slot;
    // slide only when the choice changed; a new width just places it
    if (still || placed.current.at < 0 || placed.current.slot !== slot) x.value = to;
    else if (placed.current.at !== at) {
      x.value = withSpring(to, motion.spring.slide);
      lens.value = withSequence(withTiming(1, { duration: 120 }), withDelay(100, withSpring(0, motion.spring.press)));
    }
    placed.current = { at, slot };
  }, [at, slot, still]);

  const pill = useAnimatedStyle(() => ({
    // the lens takes the pill's place while it's out
    opacity: shown.value * (1 - Math.min(Math.max(open.value * 3, 0), 1)),
    transform: [{ translateX: x.value }, { scaleX: 1 + 0.06 * lens.value }, { scaleY: 1 + 0.14 * lens.value }],
  }));

  const go = (name: string) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (name !== current && !event.defaultPrevented) {
      tick();
      navigateToTab(route.key);
    }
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
    lensX.value = withSpring(Math.min(Math.max(x, lo), hi), { damping: 26, stiffness: 520, mass: 0.6 });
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
      open.value = withSpring(1, motion.spring.press);
      follow(e.x);
    },
    onUpdate: (e) => {
      'worklet';
      const i = slotAt(e.x);
      if (i !== finger.value.slot) scheduleOnRN(tick);
      finger.value = { x: e.x, slot: i };
      if (!still) follow(e.x);
    },
    onFinalize: (e) => {
      'worklet';
      const i = e.canceled && finger.value.slot < 0 ? -1 : finger.value.slot;
      finger.value = { x: 0, slot: -1 };
      if (i >= 0) {
        lensX.value = withSpring(center(i), motion.spring.slide);
        scheduleOnRN(choose, i);
      }
      // it rests a moment on the tab, then sinks back into the pill
      open.value = withDelay(140, withSpring(0, motion.spring.press));
    },
  });

  // a picture of the tabs' icons and words, for the lens to magnify; taken again when they change
  const { ref: inkRef, picture } = usePicture(width, [current, c, t, signedOut]);
  const { ref: markRef, picture: mark } = usePicture(slot > 0 ? MARK : 0, [c]);
  const place = useDerivedValue(() => {
    const grow = Math.max(open.value, 0);
    return { x: lensX.value, y: ITEM / 2, w: (slot / 2) * (1 + SWELL.w * grow), h: (ITEM / 2) * (1 + SWELL.h * grow) };
  });

  return (
    <View pointerEvents="box-none" style={[styles.bar, { paddingBottom: dockBottom(insets) }]}>
      <View pointerEvents="box-none" style={styles.wrap}>
        {/* clear liquid glass: it bends the water behind it, as the rest of the app's glass does */}
        <GlassSurface variant="bar" style={styles.dock}>
          <GestureDetector gesture={pan}>
          <View style={styles.row} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {slot > 0 && (
              <Animated.View
                pointerEvents="none"
                style={[styles.pill, {
                  width: slot,
                  // a lighter drop of glass on the dock for the page you're on, still showing through
                  backgroundColor: night ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.42)',
                  boxShadow: `0px 1px 4px rgba(14,42,40,0.12), inset 0px 1px 0px rgba(255,255,255,${night ? 0.3 : 0.95}), inset 0px 0px 0px 1px rgba(255,255,255,${night ? 0.16 : 0.7})`,
                }, pill]}
              />
            )}
            <View ref={inkRef} collapsable={false} style={styles.ink}>
            {tabs.map((tab) => {
              const focused = tab.name === current || tab.also === current;
              const ink = focused ? c.ink : c.ink3;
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
  row: { flexDirection: 'row' },
  pill: { position: 'absolute', top: 0, bottom: 0, start: 0, borderRadius: radius.pill },
  ink: { flex: 1, flexDirection: 'row' },
  item: { flex: 1, height: ITEM, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radius.pill },
  lens: { start: PAD - OUT, top: RAISE + PAD - OUT },
  hole: { height: 20 },
  label: { fontFamily: fonts.bodySemibold, fontSize: 11, lineHeight: 14 },
  middle: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  scan: { width: SCAN, height: SCAN, borderRadius: SCAN / 2, alignItems: 'center', justifyContent: 'center' },
});
