import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { useI18n } from '@/i18n';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/**
 * The bottom bar from the sketch: Profile · Events · Scan and Join · Albums · Settings. Each tab is a framed
 * tile; Scan and Join, in the middle, is the app's home and stands out.
 */
const TABS: Record<string, { icon: IconName; label: string }> = {
  profile: { icon: 'profile', label: 'Profile' },
  events: { icon: 'events', label: 'Events' },
  index: { icon: 'scan', label: 'Scan and join' },
  albums: { icon: 'albums', label: 'Albums' },
  settings: { icon: 'settings', label: 'Settings' },
};

export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { c } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space[2]), backgroundColor: c.paper, borderTopColor: c.ink }]}>
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === i;
        const home = route.name === 'index';
        const label = t(tab.label);
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) {
                Haptics.selectionAsync().catch(() => {});
                navigateToTab(route.key);
              }
            }}
            style={styles.slot}
          >
            {({ pressed }) => (
              <View style={[
                styles.tile,
                home && styles.home,
                {
                  borderColor: focused ? c.ink : c.rule,
                  backgroundColor: home ? (focused ? c.bead[1] : c.print) : focused ? c.print : 'transparent',
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                },
              ]}>
                <Icon name={tab.icon} size={home ? 26 : 22} color={home && focused ? c.beadInk : focused ? c.ink : c.ink2} />
                <Text numberOfLines={2} variant="caption"
                  style={{ textAlign: 'center', fontSize: 10.5, lineHeight: 12.5, color: home && focused ? c.beadInk : focused ? c.ink : c.ink3 }}>
                  {label}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-end', paddingTop: space[2], paddingHorizontal: space[2], borderTopWidth: 1.5 },
  slot: { flex: 1, alignItems: 'center' },
  tile: {
    width: '88%', minHeight: 56, borderWidth: 1.5, borderRadius: radius.chip + 2, alignItems: 'center', justifyContent: 'center',
    gap: 2, paddingVertical: 6, paddingHorizontal: 2,
  },
  home: { minHeight: 66, borderRadius: radius.chip + 6 },
});
