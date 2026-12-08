import { useEffect, useRef, useState } from 'react';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, motion, radius, space } from '@/theme/tokens';
import { useI18n } from '@/i18n';
import { GlassSurface } from './glass';
import { tick } from './haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

const ITEM = 50;
const PAD = 5;
/** the Scan button's size, and how far it stands above the dock */
const SCAN = 52;
const RAISE = 20;
const FADE = 20;

/**
 * The website's floating dock (GlassNav.tsx) with Scan raised in its middle. The chosen page lies on a pill that slides
 * to the next with a spring. The bar takes its own room under the screens, so nothing hides behind it; what scrolls
 * down to it fades into the page.
 */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { c, still } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const night = c.scheme === 'dark';
  const tabs: { name: string; icon: IconName; label: string }[] = [
    { name: 'index', icon: 'home', label: t('Home') },
    { name: 'albums', icon: 'stack', label: t('Albums') },
    { name: 'scan', icon: 'scan', label: t('Scan') },
    { name: 'events', icon: 'social', label: t('Social') },
    { name: 'settings', icon: 'sliders', label: t('Settings') },
  ];
  const current = state.routes[state.index]?.name;
  const at = tabs.findIndex((x) => x.name === current);

  const [width, setWidth] = useState(0);
  const slot = width / tabs.length;
  const x = useSharedValue(0);
  const shown = useSharedValue(0);
  const lens = useSharedValue(0);
  const placed = useRef({ at: -1, slot: 0 });

  useEffect(() => {
    if (!slot) return;
    // the middle has its own button, so the pill goes under it and out of sight
    const visible = at >= 0 && current !== 'scan' ? 1 : 0;
    shown.value = still ? visible : withTiming(visible, { duration: motion.navFade });
    if (at < 0) return;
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
    opacity: shown.value,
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

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom + space[2], space[4]) }]}>
      <View pointerEvents="none" style={[styles.fade, { backgroundImage: `linear-gradient(to bottom, ${c.ground}00 0%, ${c.ground}D9 18%, ${c.ground}99 100%)` }]} />
      <View style={styles.wrap}>
        <GlassSurface variant="bar" surface={c.lg.dock} style={[styles.dock, { boxShadow: c.css.dockShadow }]}>
          <View style={styles.row} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {slot > 0 && (
              <Animated.View
                pointerEvents="none"
                style={[styles.pill, { width: slot, backgroundColor: night ? c.lg.highlight : '#FFFFFF', boxShadow: `0px 1px 5px rgba(14,42,40,0.18), inset 0px 0px 0px 1px rgba(255,255,255,${night ? 0.14 : 0.8})` }, pill]}
              />
            )}
            {tabs.map((tab) => {
              const focused = tab.name === current;
              const ink = focused ? c.ink : c.ink3;
              // Scan's button is the one above; its word down here only widens what can be touched
              const scan = tab.name === 'scan';
              return (
                <Pressable
                  key={tab.name} onPress={() => go(tab.name)}
                  accessible={!scan} importantForAccessibility={scan ? 'no-hide-descendants' : 'auto'}
                  accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={tab.label}
                  style={({ pressed }) => [styles.item, pressed && !focused && styles.pressed]}
                >
                  {scan ? <View style={styles.hole} /> : <Icon name={tab.icon} size={20} color={ink} strokeWidth={2} />}
                  <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.label, { color: ink }]}>{tab.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </GlassSurface>
        <View pointerEvents="box-none" style={styles.middle}>
          <GlassSurface
            variant="primary" surface={c.lg.dock} onPress={() => go('scan')} style={styles.scan}
            accessibilityRole="tab" accessibilityState={{ selected: current === 'scan' }} accessibilityLabel={t('Scan')}
          >
            <Icon name="scan" size={26} color={c.lg.accentInk} strokeWidth={2.2} />
          </GlassSurface>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: space[4] },
  fade: { position: 'absolute', left: 0, right: 0, top: -FADE, bottom: 0 },
  wrap: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingTop: RAISE },
  dock: { padding: PAD, borderRadius: radius.pill },
  row: { flexDirection: 'row' },
  pill: { position: 'absolute', top: 0, bottom: 0, start: 0, borderRadius: radius.pill },
  item: { flex: 1, height: ITEM, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radius.pill },
  pressed: { opacity: 0.6 },
  hole: { height: 20 },
  label: { fontFamily: fonts.bodySemibold, fontSize: 11, lineHeight: 14 },
  middle: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  scan: { width: SCAN, height: SCAN, borderRadius: SCAN / 2, alignItems: 'center', justifyContent: 'center' },
});
