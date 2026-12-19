import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Keyboard, StyleSheet, View, Pressable } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { KeyboardState, useAnimatedKeyboard, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space, spring, type } from '@/theme/tokens';
import { glassMoved } from './Backdrop';
import { IconButton } from './Button';
import { PopupPanel } from './PopupPanel';
import { Text } from './Text';
import { dropped } from './titleDrop';

/** up from the bottom and away, neither with a bounce */
const RISE = { ...spring(18, 1), overshootClamping: true };
const FALL = { ...spring(16, 1), overshootClamping: true };
/** a swipe down this far (of the sheet's height), or this quick (points a second), puts it away */
const AWAY = 0.25;
const FLICK = 900;
/** it runs on under the bottom of the screen by its corner, so only its top corners are ever seen */
const UNDER = radius.popup;

/**
 * A sheet of glass up from the bottom of the screen, over the screen it's in (not a window of its own, so the keyboard
 * moves it, alone, frame by frame with the keyboard's own animation). The screen behind dims. It's a fixed height,
 * `fraction` of the screen, so what's in it loading or growing never changes its size; with the keyboard up it rises
 * with it, as far as keeps its top on the screen, and the `footer` (a text box) the rest of the way.
 *
 * Its ✕, a tap on the dimmed screen, Android's back and a swipe down on its top all put it away: it slides down, then
 * `onClose` is called (unmount it then). Draw it last in a screen that fills the window.
 */
export function Sheet({ title, onClose, footer, fraction = 0.65, onKeyboard, children }: {
  title: string; onClose: () => void;
  /** stays above the keyboard */
  footer?: ReactNode;
  fraction?: number;
  /** the keyboard is up (with how much of the bottom of the body the footer covers, when it had to rise past the sheet) or down */
  onKeyboard?: (up: boolean, covered: number) => void;
  children: ReactNode;
}) {
  const { c, still } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  // the screen's full height, measured once: the sheet is placed from the top, so it stays put if the window shrinks
  // for the keyboard on a phone that still does that, and only the keyboard's own height moves it
  const [full, setFull] = useState(0);
  const height = Math.round(full * fraction);
  const top = full - height;
  /** how far the sheet can rise before its top goes under the status bar */
  const room = Math.max(0, top - insets.top - space[2]);

  /** how far down from where it rests: all the way (`height` and its corner) before it rises, 0 up */
  const y = useSharedValue(10000);
  // its glass looks at the water where it stands, so it looks again as the sheet moves (the water may be standing still)
  useAnimatedReaction(() => y.value, () => { glassMoved.value += 1; });
  const kb = useAnimatedKeyboard({ isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true });
  const leaving = useRef(false);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    if (!full) return;
    if (still) { y.set(0); return; }
    y.set(height + UNDER);
    y.set(withSpring(0, RISE));
    // once, when it can first be placed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full > 0]);

  const gone = useCallback(() => close.current(), []);
  const away = useCallback((velocity = 0) => {
    if (leaving.current) return;
    leaving.current = true;
    Keyboard.dismiss();
    if (still) { gone(); return; }
    y.set(withSpring(height + UNDER, { ...FALL, velocity }, (done) => { 'worklet'; if (done) scheduleOnRN(gone); }));
  }, [still, height, y, gone]);

  // Android's back puts it away (this listener, the newest, is asked first)
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { away(); return true; });
    return () => sub.remove();
  }, [away]);

  // the keyboard: its height takes in the navigation bar the sheet already stands above
  const told = useRef<(up: boolean, covered: number) => void>(() => {});
  useEffect(() => { told.current = (up, covered) => onKeyboard?.(up, covered); });
  const tell = useCallback((up: boolean, covered: number) => told.current(up, covered), []);
  const bottom = insets.bottom;
  useAnimatedReaction(() => kb.state.value, (now, before) => {
    if (now === before) return;
    const lift = Math.max(0, kb.height.value - bottom);
    if (now === KeyboardState.OPEN) scheduleOnRN(tell, true, Math.max(0, lift - room));
    if (now === KeyboardState.CLOSED) scheduleOnRN(tell, false, 0);
  }, [bottom, room]);

  const sheet = useAnimatedStyle(() => {
    const lift = Math.max(0, kb.height.value - bottom);
    return { transform: [{ translateY: y.value - Math.min(lift, room) }] };
  }, [bottom, room]);
  const rest = useAnimatedStyle(() => {
    const lift = Math.max(0, kb.height.value - bottom);
    return { transform: [{ translateY: -Math.max(0, lift - room) }] };
  }, [bottom, room]);
  const restGround = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, kb.height.value - bottom - room) / 12) }), [bottom, room]);
  const shade = useAnimatedStyle(() => ({ opacity: height ? Math.min(1, Math.max(0, 1 - y.value / height)) : 0 }), [height]);

  // a swipe down on its top: it follows the finger (a little way up, with give), then goes, or springs back
  const drag = usePanGesture({
    activeOffsetY: [-10, 10], failOffsetX: [-24, 24],
    onActivate: () => { 'worklet'; scheduleOnRN(Keyboard.dismiss); },
    onUpdate: (e) => {
      'worklet';
      const d = e.translationY;
      y.set(d > 0 ? d : -Math.sqrt(-d) * 2);
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.translationY > height * AWAY || e.velocityY > FLICK) scheduleOnRN(away, e.velocityY);
      else y.set(withSpring(0, RISE));
    },
  });

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill} onLayout={(e) => { const h = e.nativeEvent.layout.height; setFull((f) => Math.max(f, h)); }}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }, shade]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => away()} accessibilityLabel={t('Close')} />
      </Animated.View>
      {full > 0 && (
        <Animated.View accessibilityViewIsModal style={[styles.sheet, { top, height: height + UNDER }, sheet]}>
          <PopupPanel style={styles.fill}>
              <View style={[styles.fill, { paddingBottom: UNDER + insets.bottom }]}>
                <GestureDetector gesture={drag}>
                  <View collapsable={false} style={styles.head}>
                    <View style={[styles.grip, { backgroundColor: c.ink3 }]} />
                    <View style={styles.titleRow}>
                      <Text variant="title2" accessibilityRole="header" style={[styles.fill, dropped(type.title2.fontSize, title)]}>{title}</Text>
                      <IconButton name="close" label={t('Close')} onPress={() => away()} />
                    </View>
                  </View>
                </GestureDetector>
                <View style={styles.fill}>{children}</View>
                {footer && (
                  <Animated.View style={[styles.footer, rest]}>
                    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.lg.menu }, restGround]} />
                    {footer}
                  </Animated.View>
                )}
              </View>
          </PopupPanel>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { position: 'absolute', left: 0, right: 0 },
  head: { paddingTop: space[2], paddingHorizontal: space[5] },
  grip: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, opacity: 0.35, marginBottom: space[2] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingBottom: space[2] },
  footer: { paddingHorizontal: space[5], paddingTop: space[2] },
});
