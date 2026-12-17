import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle, I18nManager } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space, spring } from '@/theme/tokens';
import { t } from '@/i18n';
import { GlassSurface } from './glass';
import { tick } from './haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/**
 * Right to left (Arabic, Urdu) React Native reads `left` as `right`. The menu's place is measured on the screen, from
 * its left edge, so there it is given as `right` to land in the same spot (Audit #1, Issue 5).
 */
const SWAPPED = I18nManager.isRTL && I18nManager.getConstants().doLeftAndRightSwapInRTL;

export type MenuItem = {
  label: string; onPress: () => void; icon?: IconName; detail?: string; danger?: boolean; badge?: number;
  /** one of a set of choices: the chosen one gets a tick */
  selected?: boolean;
  /** stays open when pressed (a theme choice, so the change can be seen) */
  keepOpen?: boolean;
};
/** `heading` names the choices under it */
export type MenuEntry = MenuItem | { heading: string } | 'separator' | false | null | undefined;

type Rect = { x: number; y: number; w: number; h: number };
const GAP = 8;
const EDGE = 12;

/**
 * The website's menu: thick glass that grows out of the control that opens it. Give it `items`, or your own `children`
 * (a function gets `close`), or both. Actions run once the menu has gone, so they may open a dialog.
 */
export function Menu({ trigger, items, header, children, width = 240, align, label, style }: {
  /** the control: call `open` from its onPress */
  trigger: (open: () => void, isOpen: boolean) => ReactNode;
  items?: MenuEntry[]; header?: ReactNode; children?: ReactNode | ((close: (then?: () => void) => void) => ReactNode);
  width?: number;
  /** which edge lines up with the control's; by default the one nearer the screen's edge */
  align?: 'start' | 'center' | 'end';
  /** names the menu for screen readers */
  label?: string;
  /** the style of the view around the trigger */
  style?: StyleProp<ViewStyle>;
}) {
  const { c, still } = useTheme();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [from, setFrom] = useState<Rect | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const p = useSharedValue(0);
  const then = useRef<(() => void) | undefined>(undefined);

  const open = () => anchor.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
    p.value = 0;
    setSize(null);
    setFrom({ x, y, w, h });
  });
  const gone = () => {
    setFrom(null);
    setSize(null);
    const run = then.current;
    then.current = undefined;
    if (run) setTimeout(run, 0);
  };
  const close = (next?: () => void) => {
    then.current = next;
    if (still || !size) { gone(); return; }
    p.value = withTiming(0, { duration: 180, easing: Easing.in(Easing.cubic) }, (done) => { 'worklet'; if (done) scheduleOnRN(gone); });
  };

  // where the menu lies: under a control in the top half of the screen, over one in the bottom half
  let place = { left: 0, top: 0 };
  let max = window.height - insets.top - insets.bottom - EDGE * 2;
  const wide = Math.min(width, window.width - EDGE * 2);
  if (from) {
    // start and end are the reading direction's (the right is the start in Arabic and Urdu); measured on the screen
    // here, so they become its left or right
    const side = align ? (I18nManager.isRTL && align !== 'center' ? (align === 'start' ? 'end' : 'start') : align)
      : (from.x + from.w / 2 > window.width / 2 ? 'end' : 'start');
    const left = side === 'end' ? from.x + from.w - wide : side === 'start' ? from.x : from.x + (from.w - wide) / 2;
    const below = window.height - insets.bottom - EDGE - (from.y + from.h + GAP);
    const above = from.y - GAP - insets.top - EDGE;
    const up = from.y + from.h / 2 > window.height / 2;
    max = Math.max(up ? above : below, 120);
    place = {
      left: Math.min(Math.max(left, EDGE), window.width - EDGE - wide),
      top: up ? from.y - GAP - (size?.h ?? 0) : from.y + from.h + GAP,
    };
  }

  const measured = (w: number, h: number) => {
    if (!size) p.value = still ? 1 : withSpring(1, spring(18, 0.78));
    setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
  };

  // from the control's own outline to the menu's
  const dx = from && size ? from.x + from.w / 2 - (place.left + size.w / 2) : 0;
  const dy = from && size ? from.y + from.h / 2 - (place.top + size.h / 2) : 0;
  const sx = from && size ? from.w / size.w : 1;
  const sy = from && size ? from.h / size.h : 1;
  const grow = useAnimatedStyle(() => ({
    opacity: Math.min(Math.max(p.value * 3, 0), 1),
    transform: [
      { translateX: dx * (1 - p.value) }, { translateY: dy * (1 - p.value) },
      { scaleX: sx + (1 - sx) * p.value }, { scaleY: sy + (1 - sy) * p.value },
    ],
  }), [dx, dy, sx, sy]);
  const content = useAnimatedStyle(() => ({ opacity: Math.min(Math.max((p.value - 0.35) / 0.55, 0), 1) }));

  return (
    <>
      <View ref={anchor} collapsable={false} style={style}>{trigger(open, !!from)}</View>
      {from && (
        <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => close()}>
          <GestureHandlerRootView style={styles.fill}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel={t('Close')} />
            <Animated.View
              accessibilityViewIsModal accessibilityRole="menu" accessibilityLabel={label}
              onLayout={(e) => measured(e.nativeEvent.layout.width, e.nativeEvent.layout.height)}
              style={[styles.panel, { top: place.top, [SWAPPED ? 'right' : 'left']: place.left }, { width: wide }, grow]}
            >
              <GlassSurface variant="menu" radius={radius.menu} style={{ maxHeight: max }}>
                <Animated.View style={[styles.shrink, content]}>
                  <ScrollView style={styles.shrink} contentContainerStyle={styles.list} bounces={false} keyboardShouldPersistTaps="handled">
                    {header}
                    {items?.map((item, i) => {
                      if (!item) return null;
                      if (item === 'separator') return <View key={i} style={[styles.sep, { backgroundColor: c.rule }]} />;
                      if ('heading' in item) return <Text key={i} variant="caption" tone="ink3" accessibilityRole="header" style={styles.heading}>{item.heading}</Text>;
                      const ink = item.danger ? c.danger : c.ink;
                      return (
                        <Pressable
                          key={i} accessibilityRole="menuitem" accessibilityState={{ selected: item.selected }}
                          accessibilityLabel={item.badge ? `${item.label}, ${item.badge}` : item.label}
                          onPress={() => { tick(); if (item.keepOpen) item.onPress(); else close(item.onPress); }}
                          style={({ pressed }) => [styles.item, pressed && { backgroundColor: c.track }]}
                        >
                          {item.icon && <Icon name={item.icon} size={18} color={ink} strokeWidth={2} />}
                          <View style={styles.words}>
                            <Text style={[styles.label, { color: ink }]}>{item.label}</Text>
                            {!!item.detail && <Text variant="caption" tone="ink2">{item.detail}</Text>}
                          </View>
                          {!!item.badge && (
                            <View style={[styles.badge, { backgroundColor: c.cherry }]}>
                              <Text variant="caption" style={styles.badgeText}>{item.badge > 99 ? '99+' : item.badge}</Text>
                            </View>
                          )}
                          {item.selected && <Icon name="check" size={18} color={c.link} strokeWidth={2.4} />}
                        </Pressable>
                      );
                    })}
                    {typeof children === 'function' ? children(close) : children}
                  </ScrollView>
                </Animated.View>
              </GlassSurface>
            </Animated.View>
          </GestureHandlerRootView>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  panel: { position: 'absolute' },
  shrink: { flexShrink: 1 },
  list: { padding: space[2] },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 46, paddingHorizontal: space[3], paddingVertical: 6, borderRadius: radius.group },
  words: { flex: 1 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20 },
  sep: { height: 1, marginHorizontal: space[3], marginVertical: space[1] },
  heading: { fontFamily: fonts.bodySemibold, paddingHorizontal: space[3], paddingVertical: 6 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 11, lineHeight: 14 },
});
