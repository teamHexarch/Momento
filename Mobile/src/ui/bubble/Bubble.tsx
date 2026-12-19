import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { usePreventRemove } from 'expo-router';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { uncovering, WindowPage } from '../Backdrop';
import { useLift } from '../useLift';
import { handOver, opened, takeNext, type Origin } from './go';
import { isBubbleRoute, type Rect } from './rules';

/** The card: this far in from the safe area at the sides, a little more at the top and bottom; at most this wide */
const SIDE = 10;
const END = 14;
const WIDEST = 640;

type Nav = { goBack: () => void; isFocused: () => boolean };
type Action = { type: string; payload?: { name?: string } };

type BubbleApi = {
  /** the TopBar that holds the page while it shrinks away (one at a time: the first) */
  claim: (id: string) => () => void;
  holder: string | null;
  gone: boolean;
  /** the card's width, which the page on it has to fit */
  width: number;
  leave: (action: Action, repeat: () => void) => void;
};
const Ctx = createContext<BubbleApi | null>(null);

/** Whether this is on a bubble's card (TopBar shows a close button there, without the status bar's space) */
export const useInBubble = () => !!useContext(Ctx);

/** The width a page has: its card's on a bubble, else the window's. Grids size their tiles by it */
export function usePageWidth(): number {
  const { width } = useWindowDimensions();
  return useContext(Ctx)?.width ?? width;
}

/**
 * A page as a bubble (see rules.ts): the root layout wraps the screens that are bubbles in one, in place of the
 * page's water. The screen itself is see-through and has no animation of its own; this brings the card in with the
 * pop-ups' soft lift (ui/motion.ts), from the side of what was tapped (go.ts says what): a window of clear glass with
 * the screen's water moving in it (WindowPage), so cards and buttons on it are the same live glass as on the tabs. Every way out (the close button, Android's back, a tap on the dim, a page
 * going back after an action) lifts it away first: the page's TopBar holds it (BubbleGuard), as only something inside
 * the page can. Less motion: it fades.
 */
export function Bubble({ navigation, children }: { navigation: Nav; children: ReactNode }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [handed] = useState(takeNext);
  const origin = useRef<Origin | null>(handed?.origin ?? null);

  // where the card stands: the root's place in the window (it fills it), and the card's within it
  const root = useRef<ComponentRef<typeof View>>(null);
  const [rootAt, setRootAt] = useState<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState<Rect | null>(null);
  const place = useMemo(() => (rootAt && box ? { x: rootAt.x + box.x, y: rootAt.y + box.y, w: box.w, h: box.h } : null), [rootAt, box]);

  const { enter, show, leave: liftAway, panel, shade } = useLift();
  const started = useRef(false);
  const closing = useRef(false);
  const [gone, setGone] = useState(false);
  const [holders, setHolders] = useState<string[]>([]);

  useEffect(() => () => { opened(); uncovering.value = 0; }, []);

  const [screen, setScreen] = useState({ width: window.width, height: 0 });
  const onRoot = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    // only ever taller: the keyboard must not squash the water
    setScreen((s) => (width !== s.width || height > s.height ? { width, height } : s));
    root.current?.measureInWindow((x, y) => setRootAt((r) => (r && r.x === x && r.y === y ? r : { x, y })));
  };
  const onBox = (e: LayoutChangeEvent) => {
    const { x, y, width: w, height: h } = e.nativeEvent.layout;
    setBox((b) => (b && b.x === x && b.y === y && b.w === w && b.h === h ? b : { x, y, w, h }));
  };

  // opens once it knows where it goes
  const settled = useCallback(() => opened(), []);
  useEffect(() => {
    if (started.current || !place) return;
    started.current = true;
    if (handed?.open) { show(); opened(); return; }
    enter(origin.current?.rect, place, settled);
  }, [place, handed, enter, show, settled]);

  const leave = (action: Action, repeat: () => void) => {
    if (closing.current) return;
    closing.current = true;
    opened();
    const out = () => { setGone(true); repeat(); };
    // replaced (Join opening its album): the new page stands where this one stood, at once
    if (action.type === 'REPLACE' && isBubbleRoute(action.payload?.name ?? '')) {
      handOver(origin.current);
      out();
      return;
    }
    // only the page in front, going back, is seen to go; anything else (back to the start, signing in) goes at once
    if ((action.type !== 'GO_BACK' && action.type !== 'POP') || !navigation.isFocused() || !started.current) { out(); return; }
    uncovering.value = 1;
    liftAway(out);
  };

  // a tap on the dim closes it, as Back does; a page without a TopBar to hold it shrinks away first
  const dismiss = () => {
    if (holders.length) { navigation.goBack(); return; }
    if (closing.current) return;
    closing.current = true;
    uncovering.value = 1;
    liftAway(() => { setGone(true); navigation.goBack(); });
  };

  const wide = Math.min(WIDEST, window.width - insets.left - insets.right - SIDE * 2);

  const claim = useCallback((id: string) => {
    setHolders((h) => [...h, id]);
    return () => setHolders((h) => h.filter((x) => x !== id));
  }, []);
  const leaveRef = useRef(leave);
  useEffect(() => { leaveRef.current = leave; });
  const api = useMemo<BubbleApi>(() => ({
    claim, holder: holders[0] ?? null, gone, width: wide, leave: (a, r) => leaveRef.current(a, r),
  }), [claim, holders, gone, wide]);


  return (
    <Ctx.Provider value={api}>
      <View ref={root} collapsable={false} style={styles.fill} onLayout={onRoot}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }, shade]}>
          <Pressable style={styles.fill} onPress={dismiss} accessibilityLabel={t('Close')} importantForAccessibility="no" />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal onLayout={onBox}
          style={[styles.card, { top: insets.top + END, bottom: insets.bottom + END, start: (window.width - wide) / 2, width: wide }, panel]}
        >
          <View style={[styles.window, { boxShadow: c.css.cardShadow }]}>
            <View style={styles.page}>
              <WindowPage box={{ x: (window.width - wide) / 2, y: insets.top + END, ...screen }}>
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: c.lg.windowFace }]} />
                {children}
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rim, { boxShadow: c.lg.windowRim }]} />
              </WindowPage>
            </View>
          </View>
        </Animated.View>
      </View>
    </Ctx.Provider>
  );
}

/**
 * Holds a bubble's page while it shrinks away, then lets it go. Removing a screen can only be held from inside it, so
 * the page's TopBar renders this; with two (one going as the next comes) the first holds.
 */
export function BubbleGuard() {
  const bubble = useContext(Ctx);
  const id = useId();
  const claim = bubble?.claim;
  useEffect(() => claim?.(id), [claim, id]);
  usePreventRemove(!!bubble && bubble.holder === id && !bubble.gone, ({ data, repeat }) => bubble?.leave(data.action, repeat));
  return null;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { position: 'absolute' },
  window: { flex: 1, borderRadius: radius.popup },
  page: { flex: 1, borderRadius: radius.popup, overflow: 'hidden' },
  rim: { borderRadius: radius.popup },
});
